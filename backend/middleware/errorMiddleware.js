class AppError extends Error {
    constructor(message, statusCode = 500, code = null) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
    }
}

function notFoundHandler(req, res) {
    res.status(404).json({
        success: false,
        message: `Endpoint not found: ${req.method} ${req.originalUrl}`
    });
}

/**
 * Centralized error handler.
 * Never exposes database error internals, stack traces, or sensitive fields to clients.
 */
function errorHandler(err, _req, res, _next) {
    let statusCode = err.statusCode || 500;
    let message = err.isOperational ? err.message : "An unexpected error occurred. Please try again.";
    const code = err.code && typeof err.code === "string" ? err.code : undefined;

    // Mongoose validation error
    if (err.name === "ValidationError" && err.errors) {
        statusCode = 400;
        const firstErr = Object.values(err.errors)[0];
        message = firstErr && firstErr.message ? firstErr.message : "Invalid request data.";
    }

    // Mongoose cast error (invalid ObjectId)
    if (err.name === "CastError") {
        statusCode = 400;
        message = "Invalid resource identifier.";
    }

    // MongoDB duplicate key error
    if (err.code === 11000) {
        statusCode = 409;
        const duplicateField = err.keyPattern ? Object.keys(err.keyPattern)[0] : null;
        if (duplicateField === "email") {
            message = "An account with this email already exists.";
        } else {
            message = "A duplicate record already exists.";
        }
    }

    // Body parser JSON syntax error
    if (err.type === "entity.parse.failed") {
        statusCode = 400;
        message = "Malformed JSON request body.";
    }

    // Payload too large
    if (err.type === "entity.too.large") {
        statusCode = 413;
        message = "Request payload exceeds the maximum allowed size.";
    }

    if (statusCode >= 500) {
        console.error("[ServerError]", err.message);
    }

    const payload = {
        success: false,
        message
    };

    if (code) {
        payload.code = code;
    }

    return res.status(statusCode).json(payload);
}

module.exports = {
    AppError,
    notFoundHandler,
    errorHandler
};
