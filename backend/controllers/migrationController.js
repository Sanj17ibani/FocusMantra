const Task = require("../models/Task");
const Session = require("../models/Session");
const Settings = require("../models/Settings");
const Goal = require("../models/Goal");
const User = require("../models/User");
const { evaluateAchievements, parseTimezoneOffsetMinutes } = require("../services/analyticsService");

const VALID_CATEGORIES = ["Study", "Work", "Personal", "Projects", "Other"];

function mapPriority(val) {
    const s = String(val || "").toLowerCase();
    if (s === "high") return "High";
    if (s === "low") return "Low";
    return "Medium";
}

function mapMode(val) {
    const s = String(val || "").toLowerCase();
    if (s === "shortbreak" || s === "short break") return "Short Break";
    if (s === "longbreak" || s === "long break") return "Long Break";
    return "Pomodoro";
}

/**
 * POST /api/migration/local-import
 * Safely validates and imports Phase 1 localStorage tasks, sessions, and preferences
 * for the authenticated user without duplicates.
 */
async function importLocalData(req, res, next) {
    try {
        const userId = req.user._id;
        const rawTasks = Array.isArray(req.body.tasks) ? req.body.tasks.slice(0, 200) : [];
        const rawSessions = Array.isArray(req.body.sessions) ? req.body.sessions.slice(0, 500) : [];
        const rawSettings = req.body.settings && typeof req.body.settings === "object" ? req.body.settings : null;

        let importedTasks = 0;
        let skippedTasks = 0;
        let importedSessions = 0;
        let skippedSessions = 0;

        // Map local Phase 1 task IDs to newly created MongoDB Task IDs
        const localToMongoTaskId = new Map();

        for (const item of rawTasks) {
            if (!item || typeof item !== "object") {
                skippedTasks++;
                continue;
            }

            const title = typeof item.title === "string" ? item.title.trim().slice(0, 120) : "";
            const localId = typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 80) : null;
            if (!title || !localId) {
                skippedTasks++;
                continue;
            }

            const clientMigrationKey = `local:${localId}`;
            const existing = await Task.findOne({ userId, clientMigrationKey });
            if (existing) {
                localToMongoTaskId.set(localId, existing._id);
                skippedTasks++;
                continue;
            }

            let dueDate = null;
            if (typeof item.dueDate === "string" && item.dueDate.trim()) {
                const parsed = new Date(item.dueDate);
                if (!Number.isNaN(parsed.getTime())) {
                    dueDate = parsed;
                }
            }

            const estimatedPomodoros = Math.min(99, Math.max(1, Math.round(Number(item.estimatedPomodoros) || 1)));
            const completedPomodoros = Math.max(0, Math.round(Number(item.completedPomodoros) || 0));
            const focusTime = Math.max(0, Math.min(10000000, Math.round(Number(item.focusTimeSeconds ?? item.focusTime) || 0)));
            const isCompleted = Boolean(item.completed) || String(item.status || "").toLowerCase() === "completed";
            const category = VALID_CATEGORIES.includes(item.category) ? item.category : "Other";

            const created = await Task.create({
                userId,
                title,
                description: typeof item.description === "string" ? item.description.trim().slice(0, 400) : "",
                priority: mapPriority(item.priority),
                category,
                dueDate,
                estimatedPomodoros,
                completedPomodoros,
                focusTime,
                status: isCompleted ? "Completed" : "Pending",
                completedAt: isCompleted ? (item.completedAt ? new Date(item.completedAt) : new Date()) : null,
                clientMigrationKey
            });

            localToMongoTaskId.set(localId, created._id);
            importedTasks++;
        }

        // Import sessions with strict validation & deduplication via idempotencyKey
        for (const s of rawSessions) {
            if (!s || typeof s !== "object") {
                skippedSessions++;
                continue;
            }

            const localSessionId = typeof s.id === "string" && s.id.trim() ? s.id.trim().slice(0, 80) : null;
            const durationSec = Math.round(Number(s.durationSeconds ?? s.duration) || 0);
            const endTime = new Date(s.completedAt || s.endTime);

            if (!localSessionId || durationSec < 60 || durationSec > 10800 || Number.isNaN(endTime.getTime())) {
                skippedSessions++;
                continue;
            }

            const idempotencyKey = `migrate:${localSessionId}`;
            const exists = await Session.findOne({ userId, idempotencyKey });
            if (exists) {
                skippedSessions++;
                continue;
            }

            const startTime = new Date(endTime.getTime() - durationSec * 1000);
            const mappedTaskId = s.taskId && localToMongoTaskId.has(s.taskId) ? localToMongoTaskId.get(s.taskId) : null;

            await Session.create({
                userId,
                taskId: mappedTaskId,
                taskTitleSnapshot: typeof s.taskTitle === "string" ? s.taskTitle.slice(0, 120) : null,
                mode: mapMode(s.mode),
                duration: durationSec,
                actualDuration: durationSec,
                startTime,
                endTime,
                status: "Completed",
                idempotencyKey
            });

            importedSessions++;
        }

        // Optionally import custom settings & daily goal if provided
        if (rawSettings) {
            const settingsUpdate = {};
            const clampInt = (v, min, max) => {
                const n = Math.round(Number(v));
                return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
            };

            const pomo = clampInt(rawSettings.pomodoro, 1, 180);
            const sb = clampInt(rawSettings.shortBreak, 1, 60);
            const lb = clampInt(rawSettings.longBreak, 1, 90);
            const interval = clampInt(rawSettings.longBreakInterval, 1, 12);
            const vol = clampInt(rawSettings.soundVolume, 0, 100);

            if (pomo !== undefined) settingsUpdate.pomodoroDuration = pomo;
            if (sb !== undefined) settingsUpdate.shortBreakDuration = sb;
            if (lb !== undefined) settingsUpdate.longBreakDuration = lb;
            if (interval !== undefined) settingsUpdate.longBreakInterval = interval;
            if (vol !== undefined) settingsUpdate.soundVolume = vol;
            if (typeof rawSettings.autoStartBreaks === "boolean") settingsUpdate.autoStartBreak = rawSettings.autoStartBreaks;
            if (typeof rawSettings.autoStartPomodoros === "boolean") settingsUpdate.autoStartFocus = rawSettings.autoStartPomodoros;
            if (typeof rawSettings.soundEnabled === "boolean") settingsUpdate.soundEnabled = rawSettings.soundEnabled;

            if (Object.keys(settingsUpdate).length > 0) {
                await Settings.findOneAndUpdate(
                    { userId },
                    { $set: settingsUpdate, $setOnInsert: { userId } },
                    { upsert: true, runValidators: true }
                );
            }

            const dailyGoal = clampInt(rawSettings.dailyFocusGoal, 0, 24);
            if (dailyGoal !== undefined) {
                await Goal.findOneAndUpdate(
                    { userId },
                    { $set: { dailyFocusTarget: dailyGoal }, $setOnInsert: { userId } },
                    { upsert: true, runValidators: true }
                );
            }
        }

        // Mark migration completed on user profile
        const migratedAt = new Date();
        await User.findByIdAndUpdate(userId, { localMigrationCompletedAt: migratedAt });

        const tzOffset = parseTimezoneOffsetMinutes(req.body.tzOffsetMinutes);
        await evaluateAchievements(userId, tzOffset);

        return res.status(200).json({
            success: true,
            message: "Local data imported successfully.",
            data: {
                importedTasks,
                skippedTasks,
                importedSessions,
                skippedSessions,
                migratedAt
            }
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    importLocalData
};
