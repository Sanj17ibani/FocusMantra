const express = require("express");
const rateLimit = require("express-rate-limit");
const { body } = require("express-validator");
const authController = require("../controllers/authController");
const { requireAuth, verifyCsrf } = require("../middleware/authMiddleware");
const { handleValidationErrors, isStrongPassword } = require("../middleware/validationMiddleware");

const router = express.Router();

// Strict rate limiter for sensitive authentication endpoints
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === "test" ? 100 : 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many authentication attempts. Please try again in 15 minutes.",
        code: "RATE_LIMITED"
    }
});

const strongPasswordValidator = (fieldName = "password") =>
    body(fieldName)
        .isString()
        .withMessage("Password is required.")
        .custom((val) => isStrongPassword(val))
        .withMessage("Password must be 8-128 characters and include uppercase, lowercase, and a number.");

// Public CSRF helper
router.get("/csrf-token", authController.getCsrfToken);

// Registration
router.post(
    "/register",
    authLimiter,
    [
        body("name")
            .trim()
            .isLength({ min: 2, max: 80 })
            .withMessage("Full name must be between 2 and 80 characters."),
        body("email")
            .trim()
            .isEmail()
            .withMessage("Please enter a valid email address.")
            .normalizeEmail(),
        strongPasswordValidator("password"),
        body("confirmPassword")
            .optional()
            .custom((val, { req }) => val === req.body.password)
            .withMessage("Passwords do not match.")
    ],
    handleValidationErrors,
    authController.register
);

// Login
router.post(
    "/login",
    authLimiter,
    [
        body("email").trim().isEmail().withMessage("Please enter a valid email address.").normalizeEmail(),
        body("password").isString().notEmpty().withMessage("Password is required.")
    ],
    handleValidationErrors,
    authController.login
);

// Token refresh
router.post("/refresh", authController.refreshSession);

// Logout
router.post("/logout", verifyCsrf, authController.logout);

// Forgot password (request single-use reset token)
router.post(
    "/forgot-password",
    authLimiter,
    [body("email").trim().isEmail().withMessage("Please enter a valid email address.").normalizeEmail()],
    handleValidationErrors,
    authController.forgotPassword
);

// Reset password with single-use token
router.post(
    "/reset-password",
    authLimiter,
    [
        body("token").trim().isLength({ min: 16, max: 256 }).withMessage("A valid reset token is required."),
        strongPasswordValidator("password"),
        body("confirmPassword")
            .optional()
            .custom((val, { req }) => val === req.body.password)
            .withMessage("Passwords do not match.")
    ],
    handleValidationErrors,
    authController.resetPassword
);

// Profile management (protected)
router.get("/me", requireAuth, authController.getProfile);

router.put(
    "/profile",
    requireAuth,
    verifyCsrf,
    [
        body("name")
            .optional()
            .trim()
            .isLength({ min: 2, max: 80 })
            .withMessage("Name must be between 2 and 80 characters."),
        body("profilePicture")
            .optional()
            .trim()
            .isLength({ max: 500 })
            .withMessage("Profile picture URL must be 500 characters or fewer.")
            .custom((val) => !val || /^https?:\/\/.+/.test(val))
            .withMessage("Profile picture must be a valid HTTP(S) URL.")
    ],
    handleValidationErrors,
    authController.updateProfile
);

router.post(
    "/email/request-change",
    requireAuth,
    verifyCsrf,
    authLimiter,
    [
        body("newEmail").trim().isEmail().withMessage("Please enter a valid new email address.").normalizeEmail(),
        body("currentPassword").isString().notEmpty().withMessage("Current password is required.")
    ],
    handleValidationErrors,
    authController.requestEmailChange
);

router.post(
    "/email/verify-change",
    requireAuth,
    verifyCsrf,
    authLimiter,
    [body("token").trim().isLength({ min: 8, max: 128 }).withMessage("A valid verification token is required.")],
    handleValidationErrors,
    authController.verifyEmailChange
);

router.put(
    "/change-password",
    requireAuth,
    verifyCsrf,
    authLimiter,
    [
        body("currentPassword").isString().notEmpty().withMessage("Current password is required."),
        strongPasswordValidator("newPassword")
    ],
    handleValidationErrors,
    authController.changePassword
);

router.delete(
    "/account",
    requireAuth,
    verifyCsrf,
    authLimiter,
    [body("password").isString().notEmpty().withMessage("Password is required to delete your account.")],
    handleValidationErrors,
    authController.deleteAccount
);

module.exports = router;
