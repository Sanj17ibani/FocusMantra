const crypto = require("crypto");
const mongoose = require("mongoose");
const Session = require("../models/Session");
const Task = require("../models/Task");
const { AppError } = require("../middleware/errorMiddleware");
const { evaluateAchievements, parseTimezoneOffsetMinutes } = require("../services/analyticsService");

const MIN_DURATION_SEC = 60;
const MAX_DURATION_SEC = 10800; // 180 minutes

function normalizeMode(raw) {
    const val = String(raw || "").trim().toLowerCase();
    if (val === "pomodoro") return "Pomodoro";
    if (val === "short break" || val === "shortbreak") return "Short Break";
    if (val === "long break" || val === "longbreak") return "Long Break";
    return null;
}

function normalizeSessionStatus(raw) {
    const val = String(raw || "").trim().toLowerCase();
    if (val === "completed") return "Completed";
    if (val === "interrupted") return "Interrupted";
    return null;
}

/**
 * Checks whether a MongoDB error indicates transactions aren't supported (e.g., standalone local mongod).
 */
function isTransactionUnsupportedError(err) {
    const msg = String((err && err.message) || "");
    return (
        err &&
        (err.code === 20 ||
            msg.includes("Transaction numbers are only allowed on a replica set") ||
            msg.includes("replica set"))
    );
}

/**
 * POST /api/sessions
 * Records a completed or interrupted session with strict server-side validation,
 * ownership verification, duplicate idempotency protection, and atomic task updates.
 */
async function createSession(req, res, next) {
    try {
        const mode = normalizeMode(req.body.mode);
        if (!mode) {
            throw new AppError("Invalid session mode. Use Pomodoro, Short Break, or Long Break.", 400);
        }

        const status = normalizeSessionStatus(req.body.status || "Completed");
        if (!status) {
            throw new AppError("Invalid session status. Use Completed or Interrupted.", 400);
        }

        const plannedDuration = Math.round(Number(req.body.duration));
        if (!Number.isFinite(plannedDuration) || plannedDuration < MIN_DURATION_SEC || plannedDuration > MAX_DURATION_SEC) {
            throw new AppError(
                `Planned duration must be between ${MIN_DURATION_SEC} and ${MAX_DURATION_SEC} seconds.`,
                400
            );
        }

        const startTime = new Date(req.body.startTime);
        const endTime = new Date(req.body.endTime);
        if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
            throw new AppError("Valid startTime and endTime ISO timestamps are required.", 400);
        }

        if (endTime.getTime() < startTime.getTime()) {
            throw new AppError("endTime cannot be earlier than startTime.", 400);
        }

        const nowMs = Date.now();
        // Reject timestamps unreasonably far in the future (allow 2-minute clock skew)
        if (endTime.getTime() > nowMs + 2 * 60 * 1000) {
            throw new AppError("Session endTime cannot be in the future.", 400);
        }

        // Server-side actualDuration calculation & validation (never blindly trust frontend duration)
        const elapsedSeconds = Math.max(0, Math.round((endTime.getTime() - startTime.getTime()) / 1000));
        const clientActual = req.body.actualDuration !== undefined ? Math.round(Number(req.body.actualDuration)) : elapsedSeconds;

        let validatedActualDuration;
        if (status === "Completed") {
            // Allow small pause/clock variance, but never exceed plannedDuration or MAX_DURATION_SEC
            const boundedClient = Number.isFinite(clientActual) && clientActual > 0 ? clientActual : plannedDuration;
            validatedActualDuration = Math.min(plannedDuration, MAX_DURATION_SEC, Math.max(1, boundedClient));
            // Reject obviously forged elapsed intervals (e.g., claiming a 25m completed session in 0s when live)
            if (elapsedSeconds < Math.min(1, plannedDuration)) {
                validatedActualDuration = Math.min(plannedDuration, Math.max(1, elapsedSeconds));
            }
        } else {
            // Interrupted sessions store actual elapsed focus up to plannedDuration
            const candidate = Number.isFinite(clientActual) ? Math.min(clientActual, elapsedSeconds) : elapsedSeconds;
            validatedActualDuration = Math.max(0, Math.min(plannedDuration, MAX_DURATION_SEC, candidate));
        }

        // Idempotency key prevents duplicate session completions from double clicks / retries
        const idempotencyKey =
            typeof req.body.idempotencyKey === "string" && req.body.idempotencyKey.trim()
                ? req.body.idempotencyKey.trim().slice(0, 128)
                : crypto
                      .createHash("sha256")
                      .update(`${req.userId}:${mode}:${startTime.toISOString()}:${endTime.toISOString()}`)
                      .digest("hex");

        const existing = await Session.findOne({ userId: req.user._id, idempotencyKey });
        if (existing) {
            return res.status(200).json({
                success: true,
                message: "Session already recorded.",
                data: { session: existing, duplicate: true }
            });
        }

        // Verify task ownership if taskId is provided
        let taskDoc = null;
        if (req.body.taskId) {
            if (!mongoose.Types.ObjectId.isValid(req.body.taskId)) {
                throw new AppError("Invalid taskId.", 400);
            }
            taskDoc = await Task.findOne({ _id: req.body.taskId, userId: req.user._id });
            if (!taskDoc) {
                throw new AppError("Associated task not found or does not belong to your account.", 404, "TASK_NOT_FOUND");
            }
        }

        // Only completed Pomodoro focus sessions increment task Pomodoro count and task focus time!
        const shouldCreditTask = Boolean(taskDoc && mode === "Pomodoro" && status === "Completed");

        const sessionPayload = {
            userId: req.user._id,
            taskId: taskDoc ? taskDoc._id : null,
            taskTitleSnapshot: taskDoc ? taskDoc.title : null,
            taskCategorySnapshot: taskDoc ? taskDoc.category : null,
            mode,
            duration: plannedDuration,
            actualDuration: validatedActualDuration,
            startTime,
            endTime,
            status,
            idempotencyKey
        };

        let createdSession = null;
        let updatedTask = taskDoc;

        // Try atomic MongoDB transaction (supported natively on MongoDB Atlas); fallback to compensating rollback on standalone mongod
        const mongoSession = await mongoose.startSession();
        try {
            await mongoSession.withTransaction(async () => {
                const [doc] = await Session.create([sessionPayload], { session: mongoSession });
                createdSession = doc;

                if (shouldCreditTask) {
                    updatedTask = await Task.findOneAndUpdate(
                        { _id: taskDoc._id, userId: req.user._id },
                        {
                            $inc: {
                                completedPomodoros: 1,
                                focusTime: validatedActualDuration
                            }
                        },
                        { new: true, session: mongoSession }
                    );
                }
            });
        } catch (txErr) {
            if (isTransactionUnsupportedError(txErr)) {
                // Safe compensating fallback for standalone MongoDB
                createdSession = await Session.create(sessionPayload);
                if (shouldCreditTask) {
                    try {
                        updatedTask = await Task.findOneAndUpdate(
                            { _id: taskDoc._id, userId: req.user._id },
                            {
                                $inc: {
                                    completedPomodoros: 1,
                                    focusTime: validatedActualDuration
                                }
                            },
                            { new: true }
                        );
                    } catch (taskUpdateErr) {
                        await Session.deleteOne({ _id: createdSession._id });
                        throw taskUpdateErr;
                    }
                }
            } else if (txErr && txErr.code === 11000) {
                // Race condition duplicate idempotencyKey
                const dup = await Session.findOne({ userId: req.user._id, idempotencyKey });
                return res.status(200).json({
                    success: true,
                    message: "Session already recorded.",
                    data: { session: dup, duplicate: true }
                });
            } else {
                throw txErr;
            }
        } finally {
            await mongoSession.endSession();
        }

        let achievements = [];
        if (mode === "Pomodoro" && status === "Completed") {
            const tzOffset = parseTimezoneOffsetMinutes(req.body.tzOffsetMinutes);
            achievements = await evaluateAchievements(req.user._id, tzOffset);
        }

        return res.status(201).json({
            success: true,
            message:
                status === "Completed"
                    ? `${mode} session recorded successfully.`
                    : `${mode} session marked as interrupted.`,
            data: {
                session: createdSession,
                task: updatedTask || null,
                achievements
            }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/sessions
 */
async function getSessions(req, res, next) {
    try {
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const filter = { userId: req.user._id };

        if (req.query.mode) {
            const mode = normalizeMode(req.query.mode);
            if (!mode) throw new AppError("Invalid mode filter.", 400);
            filter.mode = mode;
        }
        if (req.query.status) {
            const status = normalizeSessionStatus(req.query.status);
            if (!status) throw new AppError("Invalid status filter.", 400);
            filter.status = status;
        }

        const [sessions, total] = await Promise.all([
            Session.find(filter)
                .sort({ endTime: -1, createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Session.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            message: "Sessions retrieved successfully.",
            data: {
                sessions,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.max(1, Math.ceil(total / limit))
                }
            }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/sessions/:id
 */
async function getSessionById(req, res, next) {
    try {
        const session = await Session.findOne({ _id: req.params.id, userId: req.user._id });
        if (!session) {
            throw new AppError("Session not found.", 404, "SESSION_NOT_FOUND");
        }

        return res.status(200).json({
            success: true,
            message: "Session retrieved successfully.",
            data: { session }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PATCH /api/sessions/:id/interrupt
 * Marks a session as Interrupted; if it was previously Completed Pomodoro linked to a task,
 * cleanly rolls back the task's Pomodoro count & focus time.
 */
async function interruptSession(req, res, next) {
    try {
        const session = await Session.findOne({ _id: req.params.id, userId: req.user._id });
        if (!session) {
            throw new AppError("Session not found.", 404, "SESSION_NOT_FOUND");
        }

        if (session.status === "Interrupted") {
            return res.status(200).json({
                success: true,
                message: "Session is already marked as interrupted.",
                data: { session }
            });
        }

        const wasCompletedPomodoro = session.mode === "Pomodoro" && session.status === "Completed";
        const previousActual = session.actualDuration;

        session.status = "Interrupted";
        if (req.body.endTime) {
            const newEnd = new Date(req.body.endTime);
            if (!Number.isNaN(newEnd.getTime()) && newEnd.getTime() >= session.startTime.getTime()) {
                session.endTime = newEnd;
                session.actualDuration = Math.min(
                    session.duration,
                    Math.max(0, Math.round((newEnd.getTime() - session.startTime.getTime()) / 1000))
                );
            }
        }
        await session.save();

        // Roll back task credit if a completed Pomodoro was marked interrupted
        if (wasCompletedPomodoro && session.taskId) {
            const task = await Task.findOne({ _id: session.taskId, userId: req.user._id });
            if (task) {
                task.completedPomodoros = Math.max(0, task.completedPomodoros - 1);
                task.focusTime = Math.max(0, task.focusTime - previousActual);
                await task.save();
            }
        }

        return res.status(200).json({
            success: true,
            message: "Session marked as interrupted.",
            data: { session }
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    createSession,
    getSessions,
    getSessionById,
    interruptSession
};
