require("dotenv").config();

const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");

const { connectDatabase, disconnectDatabase } = require("./config/database");
const { sanitizeRequest } = require("./middleware/validationMiddleware");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");

const authRoutes = require("./routes/authRoutes");
const taskRoutes = require("./routes/taskRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const goalRoutes = require("./routes/goalRoutes");
const reportRoutes = require("./routes/reportRoutes");
const migrationRoutes = require("./routes/migrationRoutes");
const focusRoutes = require("./routes/focusRoutes");

function createApp() {
    const app = express();

    // Respect reverse proxy headers (e.g., Render, Railway, Nginx) for rate limiting & secure cookies
    app.set("trust proxy", 1);

    // Security headers (configured to allow inline data-URI noise SVG used in FocusMantra CSS)
    app.use(
        helmet({
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    styleSrc: ["'self'", "'unsafe-inline'"],
                    scriptSrc: ["'self'"],
                    imgSrc: ["'self'", "data:", "https:"],
                    mediaSrc: ["'self'", "blob:", "data:"],
                    connectSrc: ["'self'", "http://localhost:*", "http://127.0.0.1:*", "https:"]
                }
            },
            crossOriginEmbedderPolicy: false
        })
    );

    // CORS allowlist with credentials support for cookie-based auth
    const allowedOrigins = (
        process.env.CORS_ORIGINS ||
        "http://localhost:5000,http://127.0.0.1:5000,http://localhost:5500,http://127.0.0.1:5500"
    )
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);

    app.use(
        cors({
            origin(origin, callback) {
                // Allow same-origin requests and API clients without Origin header
                if (!origin || allowedOrigins.includes(origin)) {
                    return callback(null, true);
                }
                return callback(new Error("Origin not permitted by CORS policy."));
            },
            credentials: true,
            methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"]
        })
    );

    // Body parsers with strict request size limits
    app.use(express.json({ limit: "100kb" }));
    app.use(express.urlencoded({ extended: false, limit: "100kb" }));
    app.use(cookieParser());

    // Strip MongoDB operators from incoming requests
    app.use(sanitizeRequest);

    // General API rate limiting
    const apiLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: process.env.NODE_ENV === "test" ? 1000 : 300,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            success: false,
            message: "Too many requests. Please slow down and try again shortly.",
            code: "RATE_LIMITED"
        }
    });

    app.use("/api", apiLimiter);

    // Health check endpoint
    app.get("/api/health", (_req, res) => {
        const dbConnected = mongoose.connection.readyState === 1;
        res.status(200).json({
            success: true,
            message: "FocusMantra API is healthy.",
            data: {
                status: "ok",
                database: dbConnected ? "connected" : "disconnected",
                timestamp: new Date().toISOString()
            }
        });
    });

    // Public ambient sound library works even before DB connection is established
    app.use("/api/focus", (req, res, next) => {
        if (req.method === "GET" && req.path === "/sounds") {
            return focusRoutes(req, res, next);
        }
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({
                success: false,
                message: "Database is temporarily unavailable. Please check your MongoDB Atlas Network Access whitelist."
            });
        }
        return focusRoutes(req, res, next);
    });

    // Guard DB-backed routes cleanly if MongoDB is temporarily disconnected
    const requireDb = (_req, res, next) => {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({
                success: false,
                message: "Database is temporarily unavailable. Please check your MongoDB Atlas Network Access whitelist."
            });
        }
        return next();
    };

    // Mount API routes
    app.use("/api/auth", requireDb, authRoutes);
    app.use("/api/tasks", requireDb, taskRoutes);
    app.use("/api/sessions", requireDb, sessionRoutes);
    app.use("/api/settings", requireDb, settingsRoutes);
    app.use("/api/goals", requireDb, goalRoutes);
    app.use("/api/reports", requireDb, reportRoutes);
    app.use("/api/migration", requireDb, migrationRoutes);

    // Serve FocusMantra static frontend cleanly from ../frontend
    const frontendDir = path.resolve(__dirname, "..", "frontend");
    app.use(express.static(frontendDir));

    // Catch unknown /api routes with JSON 404
    app.use("/api", notFoundHandler);

    // Fallback to frontend dashboard for non-API routes
    app.get("*", (_req, res) => {
        res.sendFile(path.join(frontendDir, "index.html"));
    });

    // Centralized error handler
    app.use(errorHandler);

    return app;
}

async function startServer() {
    const port = Number(process.env.PORT) || 5000;

    if (!process.env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET.length < 32) {
        console.error(
            "[Startup] JWT_ACCESS_SECRET is missing or shorter than 32 characters. Check backend/.env."
        );
        process.exit(1);
    }

    let retryTimer = null;

    const attemptDbConnect = async () => {
        try {
            await connectDatabase();
            if (retryTimer) {
                clearInterval(retryTimer);
                retryTimer = null;
            }
        } catch (err) {
            console.warn(
                "[Startup] MongoDB Atlas connection failed:",
                err.message,
                "\n[Startup] Serving frontend & ambient library in Local Mode. Retrying MongoDB connection every 30s..."
            );
            if (!retryTimer) {
                retryTimer = setInterval(async () => {
                    if (mongoose.connection.readyState === 1) {
                        clearInterval(retryTimer);
                        retryTimer = null;
                        return;
                    }
                    try {
                        await connectDatabase();
                        clearInterval(retryTimer);
                        retryTimer = null;
                    } catch (_retryErr) {
                        // Keep retrying silently until network/IP whitelist allows Atlas
                    }
                }, 30000);
            }
        }
    };

    await attemptDbConnect();

    const app = createApp();
    const server = app.listen(port, () => {
        console.log(`[FocusMantra] Server running at http://localhost:${port}`);
    });

    const shutdown = async (signal) => {
        console.log(`\n[FocusMantra] ${signal} received. Shutting down cleanly...`);
        if (retryTimer) clearInterval(retryTimer);
        server.close(async () => {
            await disconnectDatabase();
            process.exit(0);
        });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
}

if (require.main === module) {
    startServer();
}

module.exports = { createApp, startServer };
