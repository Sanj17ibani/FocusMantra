const User = require("../models/User");
const Task = require("../models/Task");
const Session = require("../models/Session");
const Settings = require("../models/Settings");
const Goal = require("../models/Goal");
const Achievement = require("../models/Achievement");
const FocusPreferences = require("../models/FocusPreferences");
const SoundPreset = require("../models/SoundPreset");
const {
    REFRESH_COOKIE_NAME,
    hashToken,
    generateRandomToken,
    signAccessToken,
    getRefreshExpiryDate,
    setAuthCookies,
    setCsrfCookieOnly,
    clearAuthCookies
} = require("../middleware/authMiddleware");
const { AppError } = require("../middleware/errorMiddleware");

const MAX_ACTIVE_SESSIONS = 10;

function getResetExpiryDate() {
    const mins = Math.max(5, Math.min(60, Number(process.env.RESET_TOKEN_EXPIRES_MINUTES) || 15));
    return new Date(Date.now() + mins * 60 * 1000);
}

/**
 * Issues fresh access + refresh tokens, saves hashed refresh token on User, sets cookies.
 */
async function issueSessionTokens(user, req, res) {
    const accessToken = signAccessToken(user._id);
    const rawRefreshToken = generateRandomToken(40);
    const refreshTokenHash = hashToken(rawRefreshToken);
    const expiresAt = getRefreshExpiryDate();
    const now = new Date();

    // Prune expired tokens and cap active sessions per account
    const validTokens = (user.refreshTokens || []).filter((t) => t.expiresAt > now);
    validTokens.push({
        tokenHash: refreshTokenHash,
        expiresAt,
        userAgent: String(req.headers["user-agent"] || "").slice(0, 200),
        createdAt: now
    });

    user.refreshTokens = validTokens.slice(-MAX_ACTIVE_SESSIONS);
    await user.save({ validateBeforeSave: false });

    const csrfToken = setAuthCookies(res, accessToken, rawRefreshToken, expiresAt);
    return { accessToken, csrfToken };
}

/**
 * GET /api/auth/csrf-token
 */
function getCsrfToken(_req, res) {
    const csrfToken = setCsrfCookieOnly(res);
    return res.status(200).json({
        success: true,
        message: "CSRF token issued.",
        data: { csrfToken }
    });
}

/**
 * POST /api/auth/register
 */
async function register(req, res, next) {
    try {
        const name = String(req.body.name || "").trim();
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            throw new AppError("An account with this email already exists.", 409, "EMAIL_EXISTS");
        }

        const user = await User.create({ name, email, password });

        // Initialize independent user Settings & Goals
        await Promise.all([
            Settings.create({ userId: user._id }),
            Goal.create({ userId: user._id })
        ]);

        const userWithTokens = await User.findById(user._id).select("+refreshTokens");
        const { csrfToken } = await issueSessionTokens(userWithTokens, req, res);

        return res.status(201).json({
            success: true,
            message: "Account created successfully.",
            data: {
                user: user.toSafeObject(),
                csrfToken
            }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/auth/login
 */
async function login(req, res, next) {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        const user = await User.findOne({ email }).select("+password +refreshTokens");
        if (!user) {
            throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
        }

        const { csrfToken } = await issueSessionTokens(user, req, res);

        return res.status(200).json({
            success: true,
            message: "Signed in successfully.",
            data: {
                user: user.toSafeObject(),
                csrfToken
            }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/auth/refresh
 * Rotates refresh token and issues a new short-lived access token.
 */
async function refreshSession(req, res, next) {
    try {
        const rawRefreshToken = req.cookies ? req.cookies[REFRESH_COOKIE_NAME] : null;
        if (!rawRefreshToken) {
            clearAuthCookies(res);
            throw new AppError("Session expired. Please sign in again.", 401, "REFRESH_MISSING");
        }

        const tokenHash = hashToken(rawRefreshToken);
        const now = new Date();

        const user = await User.findOne({
            "refreshTokens.tokenHash": tokenHash,
            "refreshTokens.expiresAt": { $gt: now }
        }).select("+refreshTokens");

        if (!user) {
            clearAuthCookies(res);
            throw new AppError("Session is no longer valid. Please sign in again.", 401, "REFRESH_INVALID");
        }

        // Rotate: remove the used refresh token before issuing a new pair
        user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== tokenHash && t.expiresAt > now);
        const { csrfToken } = await issueSessionTokens(user, req, res);

        return res.status(200).json({
            success: true,
            message: "Session refreshed.",
            data: {
                user: user.toSafeObject(),
                csrfToken
            }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/auth/logout
 * Invalidates the server-side refresh token and clears cookies.
 */
async function logout(req, res, next) {
    try {
        const rawRefreshToken = req.cookies ? req.cookies[REFRESH_COOKIE_NAME] : null;
        if (rawRefreshToken) {
            const tokenHash = hashToken(rawRefreshToken);
            await User.updateOne(
                { "refreshTokens.tokenHash": tokenHash },
                { $pull: { refreshTokens: { tokenHash } } }
            );
        }

        clearAuthCookies(res);

        return res.status(200).json({
            success: true,
            message: "Signed out successfully."
        });
    } catch (err) {
        clearAuthCookies(res);
        return next(err);
    }
}

/**
 * POST /api/auth/forgot-password
 * Generates a single-use, time-limited token; stores ONLY its SHA-256 hash.
 * Never reveals whether the email exists.
 */
async function forgotPassword(req, res, next) {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const user = await User.findOne({ email }).select("+resetPasswordTokenHash +resetPasswordExpires");

        const genericMessage =
            "If an account with that email exists, a password reset link has been generated.";

        if (!user) {
            return res.status(200).json({
                success: true,
                message: genericMessage
            });
        }

        const rawToken = generateRandomToken(32);
        user.resetPasswordTokenHash = hashToken(rawToken);
        user.resetPasswordExpires = getResetExpiryDate();
        await user.save({ validateBeforeSave: false });

        const clientUrl = (process.env.CLIENT_URL || "http://localhost:5000").replace(/\/$/, "");
        const resetUrl = `${clientUrl}/pages/reset-password.html?token=${rawToken}`;

        if (process.env.NODE_ENV !== "production") {
            console.log(`[Auth][DEV] Password reset link for ${email}: ${resetUrl}`);
        }

        // In development/test, include devResetToken only when explicitly non-production for local testing without SMTP
        const responseData =
            process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test"
                ? { devResetUrl: resetUrl, devResetToken: rawToken, expiresAt: user.resetPasswordExpires }
                : undefined;

        return res.status(200).json({
            success: true,
            message: genericMessage,
            ...(responseData ? { data: responseData } : {})
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/auth/reset-password
 * Verifies hashed single-use token, updates password, invalidates token & all sessions.
 */
async function resetPassword(req, res, next) {
    try {
        const rawToken = String(req.body.token || "").trim();
        const newPassword = String(req.body.password || "");

        const tokenHash = hashToken(rawToken);
        const user = await User.findOne({
            resetPasswordTokenHash: tokenHash,
            resetPasswordExpires: { $gt: new Date() }
        }).select("+password +refreshTokens +resetPasswordTokenHash +resetPasswordExpires");

        if (!user) {
            throw new AppError("Password reset token is invalid or has expired.", 400, "RESET_TOKEN_INVALID");
        }

        user.password = newPassword;
        user.resetPasswordTokenHash = null;
        user.resetPasswordExpires = null;
        user.refreshTokens = []; // Revoke all existing sessions on password reset
        await user.save();

        clearAuthCookies(res);

        return res.status(200).json({
            success: true,
            message: "Password has been reset successfully. Please sign in with your new password."
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/auth/me
 */
async function getProfile(req, res, next) {
    try {
        const [achievements, taskCount, completedSessionCount] = await Promise.all([
            Achievement.find({ userId: req.user._id }).sort({ earnedAt: -1 }),
            Task.countDocuments({ userId: req.user._id }),
            Session.countDocuments({ userId: req.user._id, mode: "Pomodoro", status: "Completed" })
        ]);

        return res.status(200).json({
            success: true,
            message: "Profile loaded.",
            data: {
                user: req.user.toSafeObject(),
                summary: {
                    totalTasks: taskCount,
                    totalCompletedSessions: completedSessionCount,
                    achievementsCount: achievements.length
                },
                achievements
            }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PUT /api/auth/profile
 * Updates user's display name and optional profile picture URL.
 */
async function updateProfile(req, res, next) {
    try {
        const updates = {};
        if (typeof req.body.name === "string") {
            updates.name = req.body.name.trim();
        }
        if (typeof req.body.profilePicture === "string") {
            updates.profilePicture = req.body.profilePicture.trim();
        }

        const updated = await User.findByIdAndUpdate(req.user._id, updates, {
            new: true,
            runValidators: true
        });

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully.",
            data: { user: updated.toSafeObject() }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/auth/email/request-change
 * Requires current password and generates a hashed verification code for the new email.
 */
async function requestEmailChange(req, res, next) {
    try {
        const newEmail = String(req.body.newEmail || "").trim().toLowerCase();
        const currentPassword = String(req.body.currentPassword || "");

        const user = await User.findById(req.user._id).select("+password +pendingEmailTokenHash +pendingEmailExpires");
        const validPassword = await user.comparePassword(currentPassword);
        if (!validPassword) {
            throw new AppError("Current password is incorrect.", 401, "INVALID_PASSWORD");
        }

        if (newEmail === user.email) {
            throw new AppError("New email matches your current email.", 400);
        }

        const emailTaken = await User.findOne({ email: newEmail });
        if (emailTaken) {
            throw new AppError("That email address is already registered.", 409, "EMAIL_EXISTS");
        }

        const verificationCode = generateRandomToken(16);
        user.pendingEmail = newEmail;
        user.pendingEmailTokenHash = hashToken(verificationCode);
        user.pendingEmailExpires = getResetExpiryDate();
        await user.save({ validateBeforeSave: false });

        if (process.env.NODE_ENV !== "production") {
            console.log(`[Auth][DEV] Email verification token for ${newEmail}: ${verificationCode}`);
        }

        const devData =
            process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test"
                ? { pendingEmail: newEmail, devVerificationToken: verificationCode }
                : { pendingEmail: newEmail };

        return res.status(200).json({
            success: true,
            message: "Verification token generated. Confirm the token to finalize your email change.",
            data: devData
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/auth/email/verify-change
 * Verifies the pending email token and commits the new email.
 */
async function verifyEmailChange(req, res, next) {
    try {
        const token = String(req.body.token || "").trim();
        const tokenHash = hashToken(token);

        const user = await User.findById(req.user._id).select("+pendingEmailTokenHash +pendingEmailExpires");
        if (
            !user.pendingEmail ||
            !user.pendingEmailTokenHash ||
            !user.pendingEmailExpires ||
            user.pendingEmailExpires <= new Date() ||
            user.pendingEmailTokenHash !== tokenHash
        ) {
            throw new AppError("Verification token is invalid or has expired.", 400);
        }

        const conflict = await User.findOne({ email: user.pendingEmail, _id: { $ne: user._id } });
        if (conflict) {
            throw new AppError("That email address is already in use.", 409);
        }

        user.email = user.pendingEmail;
        user.pendingEmail = null;
        user.pendingEmailTokenHash = null;
        user.pendingEmailExpires = null;
        await user.save();

        return res.status(200).json({
            success: true,
            message: "Email address updated successfully.",
            data: { user: user.toSafeObject() }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PUT /api/auth/change-password
 */
async function changePassword(req, res, next) {
    try {
        const currentPassword = String(req.body.currentPassword || "");
        const newPassword = String(req.body.newPassword || "");

        const user = await User.findById(req.user._id).select("+password +refreshTokens");
        const isMatch = await user.comparePassword(currentPassword);
        if (!isMatch) {
            throw new AppError("Current password is incorrect.", 401, "INVALID_PASSWORD");
        }

        if (currentPassword === newPassword) {
            throw new AppError("New password must be different from your current password.", 400);
        }

        user.password = newPassword;
        user.refreshTokens = []; // Revoke all old devices
        await user.save();

        // Issue fresh session cookies for current device
        const { csrfToken } = await issueSessionTokens(user, req, res);

        return res.status(200).json({
            success: true,
            message: "Password changed successfully.",
            data: { csrfToken }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * DELETE /api/auth/account
 * Securely deletes user account and all owned records after verifying password.
 */
async function deleteAccount(req, res, next) {
    try {
        const password = String(req.body.password || "");
        const user = await User.findById(req.user._id).select("+password");

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            throw new AppError("Password confirmation failed. Account was not deleted.", 401, "INVALID_PASSWORD");
        }

        const userId = user._id;
        await Promise.all([
            Task.deleteMany({ userId }),
            Session.deleteMany({ userId }),
            Settings.deleteMany({ userId }),
            Goal.deleteMany({ userId }),
            Achievement.deleteMany({ userId }),
            FocusPreferences.deleteMany({ userId }),
            SoundPreset.deleteMany({ userId }),
            User.deleteOne({ _id: userId })
        ]);

        clearAuthCookies(res);

        return res.status(200).json({
            success: true,
            message: "Your account and all associated data have been permanently deleted."
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getCsrfToken,
    register,
    login,
    refreshSession,
    logout,
    forgotPassword,
    resetPassword,
    getProfile,
    updateProfile,
    requestEmailChange,
    verifyEmailChange,
    changePassword,
    deleteAccount
};
