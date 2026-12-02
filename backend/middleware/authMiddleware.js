const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const ACCESS_COOKIE_NAME = "fm_access_token";
const REFRESH_COOKIE_NAME = "fm_refresh_token";
const CSRF_COOKIE_NAME = "fm_csrf_token";

function getAccessSecret() {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret || secret.length < 32) {
        throw new Error(
            "JWT_ACCESS_SECRET must be configured in .env with at least 32 characters."
        );
    }
    return secret;
}

function getCookieBaseOptions() {
    const isProduction = process.env.NODE_ENV === "production";
    const sameSiteEnv = (process.env.COOKIE_SAME_SITE || "lax").toLowerCase();
    const sameSite = ["strict", "lax", "none"].includes(sameSiteEnv) ? sameSiteEnv : "lax";
    const secure = process.env.COOKIE_SECURE === "true" || isProduction || sameSite === "none";

    return {
        secure,
        sameSite,
        path: "/"
    };
}

function hashToken(rawToken) {
    return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

function generateRandomToken(byteLength = 32) {
    return crypto.randomBytes(byteLength).toString("hex");
}

function signAccessToken(userId) {
    const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || "15m";
    return jwt.sign({ sub: String(userId), type: "access" }, getAccessSecret(), {
        expiresIn
    });
}

function getRefreshExpiryDate() {
    const days = Math.max(1, Math.min(30, Number(process.env.REFRESH_TOKEN_DAYS) || 7));
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

/**
 * Sets HTTP-only access & refresh cookies plus a readable double-submit CSRF cookie.
 */
function setAuthCookies(res, accessToken, refreshToken, refreshExpiresAt) {
    const base = getCookieBaseOptions();
    const csrfToken = generateRandomToken(24);

    // 15 minutes default for access cookie (aligned with short-lived access JWT)
    res.cookie(ACCESS_COOKIE_NAME, accessToken, {
        ...base,
        httpOnly: true,
        maxAge: 15 * 60 * 1000
    });

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
        ...base,
        httpOnly: true,
        expires: refreshExpiresAt
    });

    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
        ...base,
        httpOnly: false,
        expires: refreshExpiresAt
    });

    return csrfToken;
}

function setCsrfCookieOnly(res) {
    const base = getCookieBaseOptions();
    const csrfToken = generateRandomToken(24);
    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
        ...base,
        httpOnly: false,
        maxAge: 7 * 24 * 60 * 60 * 1000
    });
    return csrfToken;
}

function clearAuthCookies(res) {
    const base = getCookieBaseOptions();
    res.clearCookie(ACCESS_COOKIE_NAME, { ...base, httpOnly: true });
    res.clearCookie(REFRESH_COOKIE_NAME, { ...base, httpOnly: true });
    res.clearCookie(CSRF_COOKIE_NAME, { ...base, httpOnly: false });
}

function safeEqualStrings(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Double-submit CSRF protection for state-changing requests authenticated via cookies.
 * Requests using explicit Bearer tokens (non-browser API clients) are exempt.
 */
function verifyCsrf(req, res, next) {
    const safeMethods = ["GET", "HEAD", "OPTIONS"];
    if (safeMethods.includes(req.method)) {
        return next();
    }

    // If explicitly using Authorization: Bearer header without cookie auth, skip CSRF cookie check
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        return next();
    }

    const cookieToken = req.cookies ? req.cookies[CSRF_COOKIE_NAME] : null;
    const headerToken = req.headers["x-csrf-token"];

    if (!cookieToken || !headerToken || !safeEqualStrings(cookieToken, String(headerToken))) {
        return res.status(403).json({
            success: false,
            message: "Invalid or missing CSRF token. Please refresh and try again.",
            code: "CSRF_INVALID"
        });
    }

    return next();
}

/**
 * Protects private API endpoints.
 * Extracts authenticated user strictly from verified JWT (never trusts userId from client body/query).
 */
async function requireAuth(req, res, next) {
    try {
        let token = null;

        if (req.cookies && req.cookies[ACCESS_COOKIE_NAME]) {
            token = req.cookies[ACCESS_COOKIE_NAME];
        } else if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
            token = req.headers.authorization.slice(7).trim();
        }

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required. Please sign in.",
                code: "AUTH_REQUIRED"
            });
        }

        let payload;
        try {
            payload = jwt.verify(token, getAccessSecret());
        } catch (err) {
            const isExpired = err.name === "TokenExpiredError";
            return res.status(401).json({
                success: false,
                message: isExpired
                    ? "Your session has expired. Please refresh or sign in again."
                    : "Invalid authentication token.",
                code: isExpired ? "TOKEN_EXPIRED" : "TOKEN_INVALID"
            });
        }

        if (!payload || payload.type !== "access" || !payload.sub) {
            return res.status(401).json({
                success: false,
                message: "Invalid authentication token.",
                code: "TOKEN_INVALID"
            });
        }

        const user = await User.findById(payload.sub);
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Account no longer exists.",
                code: "USER_NOT_FOUND"
            });
        }

        req.user = user;
        req.userId = user._id.toString();
        return next();
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    ACCESS_COOKIE_NAME,
    REFRESH_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    hashToken,
    generateRandomToken,
    signAccessToken,
    getRefreshExpiryDate,
    setAuthCookies,
    setCsrfCookieOnly,
    clearAuthCookies,
    verifyCsrf,
    requireAuth
};
