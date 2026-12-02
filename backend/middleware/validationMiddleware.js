const mongoose = require("mongoose");
const { validationResult } = require("express-validator");

/**
 * Strips MongoDB operator keys ($..., keys with .) recursively to prevent NoSQL injection.
 */
function sanitizeValue(value) {
    if (Array.isArray(value)) {
        return value.map(sanitizeValue);
    }
    if (value && typeof value === "object" && !(value instanceof Date)) {
        const clean = {};
        for (const [key, val] of Object.entries(value)) {
            if (key.startsWith("$") || key.includes(".")) {
                continue;
            }
            clean[key] = sanitizeValue(val);
        }
        return clean;
    }
    return value;
}

function sanitizeRequest(req, _res, next) {
    if (req.body && typeof req.body === "object") {
        req.body = sanitizeValue(req.body);
    }
    if (req.query && typeof req.query === "object") {
        req.query = sanitizeValue(req.query);
    }
    if (req.params && typeof req.params === "object") {
        req.params = sanitizeValue(req.params);
    }
    next();
}

/**
 * Converts express-validator failures into FocusMantra's consistent API error shape.
 */
function handleValidationErrors(req, res, next) {
    const errors = validationResult(req);
    if (errors.isEmpty()) {
        return next();
    }

    const formatted = errors.array().map((err) => ({
        field: err.path || err.param || "input",
        message: err.msg
    }));

    return res.status(400).json({
        success: false,
        message: formatted[0].message,
        errors: formatted
    });
}

function validateObjectIdParam(paramName = "id") {
    return (req, res, next) => {
        const value = req.params[paramName];
        if (!mongoose.Types.ObjectId.isValid(value)) {
            return res.status(400).json({
                success: false,
                message: `Invalid ${paramName} identifier.`
            });
        }
        return next();
    };
}

/**
 * Validates strong password requirements:
 * At least 8 chars, 1 uppercase, 1 lowercase, 1 number.
 */
function isStrongPassword(password) {
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
        return false;
    }
    return /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
}

module.exports = {
    sanitizeRequest,
    handleValidationErrors,
    validateObjectIdParam,
    isStrongPassword
};
