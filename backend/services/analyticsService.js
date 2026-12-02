const Session = require("../models/Session");
const Task = require("../models/Task");
const Goal = require("../models/Goal");
const Achievement = require("../models/Achievement");

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Resolves a safe client timezone offset in minutes (e.g., JS Date.prototype.getTimezoneOffset()).
 * Positive values are west of UTC (e.g., EST = 300), negative are east (e.g., IST = -330).
 * Clamped to valid timezone range [-840, 840].
 */
function parseTimezoneOffsetMinutes(rawOffset) {
    const parsed = Number(rawOffset);
    if (!Number.isFinite(parsed)) {
        return 0; // Default UTC
    }
    return Math.max(-840, Math.min(840, Math.round(parsed)));
}

/**
 * Converts a UTC Date into a shifted virtual-local Date key (YYYY-MM-DD)
 * using the client's timezone offset consistently across all reports.
 */
function toLocalDateKey(utcDate, tzOffsetMinutes) {
    const localMs = utcDate.getTime() - tzOffsetMinutes * 60 * 1000;
    const d = new Date(localMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

/**
 * Computes UTC [start, end) range for a local calendar day key (YYYY-MM-DD).
 */
function getLocalDayUtcBounds(dateKey, tzOffsetMinutes) {
    const [year, month, day] = dateKey.split("-").map(Number);
    const localMidnightUtcMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0) + tzOffsetMinutes * 60 * 1000;
    return {
        start: new Date(localMidnightUtcMs),
        end: new Date(localMidnightUtcMs + DAY_MS)
    };
}

function shiftDateKey(dateKey, deltaDays) {
    const [year, month, day] = dateKey.split("-").map(Number);
    const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${dd}`;
}

function getWeekdayLabel(dateKey) {
    const [year, month, day] = dateKey.split("-").map(Number);
    const d = new Date(Date.UTC(year, month - 1, day));
    return d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

/**
 * Evaluates and awards user achievements idempotently.
 */
async function evaluateAchievements(userId, tzOffsetMinutes = 0) {
    const [totalCompletedSessions, totalCompletedTasks, goalDoc] = await Promise.all([
        Session.countDocuments({ userId, mode: "Pomodoro", status: "Completed" }),
        Task.countDocuments({ userId, status: "Completed" }),
        Goal.findOne({ userId })
    ]);

    const todayKey = toLocalDateKey(new Date(), tzOffsetMinutes);
    const { start, end } = getLocalDayUtcBounds(todayKey, tzOffsetMinutes);
    const todaySessions = await Session.countDocuments({
        userId,
        mode: "Pomodoro",
        status: "Completed",
        endTime: { $gte: start, $lt: end }
    });

    const candidates = [];

    if (totalCompletedSessions >= 1) {
        candidates.push({
            achievementId: "first_focus",
            title: "First Focus",
            description: "Completed your first Pomodoro focus session."
        });
    }
    if (totalCompletedSessions >= 4) {
        candidates.push({
            achievementId: "deep_cycle",
            title: "Deep Focus Cycle",
            description: "Completed 4 Pomodoro focus sessions."
        });
    }
    if (totalCompletedSessions >= 25) {
        candidates.push({
            achievementId: "focus_master",
            title: "Focus Master",
            description: "Completed 25 Pomodoro focus sessions."
        });
    }
    if (totalCompletedTasks >= 1) {
        candidates.push({
            achievementId: "task_finisher",
            title: "Task Finisher",
            description: "Completed your first task in FocusMantra."
        });
    }
    if (goalDoc && goalDoc.dailyFocusTarget > 0 && todaySessions >= goalDoc.dailyFocusTarget) {
        candidates.push({
            achievementId: "daily_goal_crusher",
            title: "Goal Crusher",
            description: "Reached your daily Pomodoro focus target."
        });
    }

    for (const item of candidates) {
        await Achievement.updateOne(
            { userId, achievementId: item.achievementId },
            {
                $setOnInsert: {
                    userId,
                    achievementId: item.achievementId,
                    title: item.title,
                    description: item.description,
                    earnedAt: new Date()
                }
            },
            { upsert: true }
        );
    }

    return Achievement.find({ userId }).sort({ earnedAt: -1 });
}

/**
 * Daily productivity report strictly scoped to userId.
 */
async function getDailyReport(userId, tzOffsetMinutes = 0) {
    const todayKey = toLocalDateKey(new Date(), tzOffsetMinutes);
    const { start, end } = getLocalDayUtcBounds(todayKey, tzOffsetMinutes);

    const [todaySessions, totalTasks, completedTasks, goalDoc, achievements] = await Promise.all([
        Session.find({
            userId,
            mode: "Pomodoro",
            status: "Completed",
            endTime: { $gte: start, $lt: end }
        }).lean(),
        Task.countDocuments({ userId }),
        Task.countDocuments({ userId, status: "Completed" }),
        Goal.findOne({ userId }).lean(),
        Achievement.find({ userId }).sort({ earnedAt: -1 }).lean()
    ]);

    const completedFocusSessions = todaySessions.length;
    const totalFocusSeconds = todaySessions.reduce((sum, s) => sum + (Number(s.actualDuration) || 0), 0);
    const totalFocusMinutes = Math.floor(totalFocusSeconds / 60);
    const pendingTasks = Math.max(0, totalTasks - completedTasks);
    const productivityPercentage = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
    const dailyFocusTarget = goalDoc ? goalDoc.dailyFocusTarget : 8;
    const dailyGoalProgress = dailyFocusTarget > 0
        ? Math.min(100, Math.round((completedFocusSessions / dailyFocusTarget) * 100))
        : 0;

    return {
        date: todayKey,
        completedFocusSessions,
        totalFocusSeconds,
        totalFocusMinutes,
        completedTasks,
        pendingTasks,
        totalTasks,
        productivityPercentage,
        dailyFocusTarget,
        dailyGoalProgress,
        achievements: achievements.map((a) => ({
            id: a._id.toString(),
            achievementId: a.achievementId,
            title: a.title,
            description: a.description,
            earnedAt: a.earnedAt
        }))
    };
}

/**
 * Rolling 7-day weekly report strictly scoped to userId.
 */
async function getWeeklyReport(userId, tzOffsetMinutes = 0) {
    const todayKey = toLocalDateKey(new Date(), tzOffsetMinutes);
    const startKey = shiftDateKey(todayKey, -6);

    const { start } = getLocalDayUtcBounds(startKey, tzOffsetMinutes);
    const { end } = getLocalDayUtcBounds(todayKey, tzOffsetMinutes);

    const [sessions, totalTasks, completedTasks, goalDoc] = await Promise.all([
        Session.find({
            userId,
            mode: "Pomodoro",
            status: "Completed",
            endTime: { $gte: start, $lt: end }
        }).lean(),
        Task.countDocuments({ userId }),
        Task.countDocuments({ userId, status: "Completed" }),
        Goal.findOne({ userId }).lean()
    ]);

    const dayMap = new Map();
    for (let i = 0; i < 7; i++) {
        const key = shiftDateKey(startKey, i);
        dayMap.set(key, {
            date: key,
            label: getWeekdayLabel(key),
            sessions: 0,
            focusSeconds: 0,
            focusMinutes: 0
        });
    }

    for (const s of sessions) {
        const key = toLocalDateKey(new Date(s.endTime), tzOffsetMinutes);
        const bucket = dayMap.get(key);
        if (bucket) {
            bucket.sessions += 1;
            bucket.focusSeconds += Number(s.actualDuration) || 0;
            bucket.focusMinutes = Math.floor(bucket.focusSeconds / 60);
        }
    }

    const dailyFocusDuration = Array.from(dayMap.values());
    const totalCompletedSessions = sessions.length;
    const weeklyFocusSeconds = dailyFocusDuration.reduce((sum, d) => sum + d.focusSeconds, 0);
    const weeklyFocusMinutes = Math.floor(weeklyFocusSeconds / 60);

    let mostProductiveDay = null;
    for (const day of dailyFocusDuration) {
        if (day.focusSeconds > 0 && (!mostProductiveDay || day.focusSeconds > mostProductiveDay.focusSeconds)) {
            mostProductiveDay = day;
        }
    }

    const taskCompletionRate = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
    const weeklyFocusTarget = goalDoc ? goalDoc.weeklyFocusTarget : 600;
    const weeklyGoalProgress = weeklyFocusTarget > 0
        ? Math.min(100, Math.round((weeklyFocusMinutes / weeklyFocusTarget) * 100))
        : 0;

    return {
        range: { startDate: startKey, endDate: todayKey },
        dailyFocusDuration,
        totalCompletedSessions,
        weeklyFocusSeconds,
        weeklyFocusMinutes,
        weeklyFocusTarget,
        weeklyGoalProgress,
        mostProductiveDay,
        taskCompletionRate
    };
}

/**
 * Rolling 30-day monthly report with daily trend & category-wise focus distribution.
 */
async function getMonthlyReport(userId, tzOffsetMinutes = 0) {
    const todayKey = toLocalDateKey(new Date(), tzOffsetMinutes);
    const startKey = shiftDateKey(todayKey, -29);

    const { start } = getLocalDayUtcBounds(startKey, tzOffsetMinutes);
    const { end } = getLocalDayUtcBounds(todayKey, tzOffsetMinutes);

    const sessions = await Session.find({
        userId,
        mode: "Pomodoro",
        status: "Completed",
        endTime: { $gte: start, $lt: end }
    })
        .populate("taskId", "category title")
        .lean();

    const trendMap = new Map();
    for (let i = 0; i < 30; i++) {
        const key = shiftDateKey(startKey, i);
        trendMap.set(key, {
            date: key,
            sessions: 0,
            focusSeconds: 0,
            focusMinutes: 0
        });
    }

    const categoryMap = new Map();

    for (const s of sessions) {
        const key = toLocalDateKey(new Date(s.endTime), tzOffsetMinutes);
        const seconds = Number(s.actualDuration) || 0;

        const dayBucket = trendMap.get(key);
        if (dayBucket) {
            dayBucket.sessions += 1;
            dayBucket.focusSeconds += seconds;
            dayBucket.focusMinutes = Math.floor(dayBucket.focusSeconds / 60);
        }

        const category =
            (s.taskId && s.taskId.category) ||
            s.taskCategorySnapshot ||
            "General Focus";

        if (!categoryMap.has(category)) {
            categoryMap.set(category, { category, sessions: 0, focusSeconds: 0, focusMinutes: 0 });
        }
        const catBucket = categoryMap.get(category);
        catBucket.sessions += 1;
        catBucket.focusSeconds += seconds;
        catBucket.focusMinutes = Math.floor(catBucket.focusSeconds / 60);
    }

    const dailyProductivityTrend = Array.from(trendMap.values());
    const totalCompletedSessions = sessions.length;
    const totalFocusSeconds = dailyProductivityTrend.reduce((sum, d) => sum + d.focusSeconds, 0);
    const totalFocusMinutes = Math.floor(totalFocusSeconds / 60);

    const categoryFocusDistribution = Array.from(categoryMap.values())
        .map((c) => ({
            ...c,
            percentage: totalFocusSeconds > 0 ? Math.round((c.focusSeconds / totalFocusSeconds) * 100) : 0
        }))
        .sort((a, b) => b.focusSeconds - a.focusSeconds);

    return {
        range: { startDate: startKey, endDate: todayKey },
        totalFocusSeconds,
        totalFocusMinutes,
        totalCompletedSessions,
        dailyProductivityTrend,
        categoryFocusDistribution
    };
}

/**
 * Paginated session history for authenticated user.
 */
async function getSessionHistory(userId, options = {}) {
    const page = Math.max(1, parseInt(options.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(options.limit, 10) || 25));
    const filter = { userId };

    if (options.mode && ["Pomodoro", "Short Break", "Long Break"].includes(options.mode)) {
        filter.mode = options.mode;
    }
    if (options.status && ["Completed", "Interrupted"].includes(options.status)) {
        filter.status = options.status;
    }

    const [items, total, totalCompletedFocusSessions] = await Promise.all([
        Session.find(filter)
            .sort({ endTime: -1, createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .populate("taskId", "title category priority")
            .lean(),
        Session.countDocuments(filter),
        Session.countDocuments({ userId, mode: "Pomodoro", status: "Completed" })
    ]);

    return {
        sessions: items.map((s) => ({
            id: s._id.toString(),
            mode: s.mode,
            duration: s.duration,
            actualDuration: s.actualDuration,
            startTime: s.startTime,
            endTime: s.endTime,
            status: s.status,
            taskId: s.taskId && s.taskId._id ? s.taskId._id.toString() : null,
            taskTitle: (s.taskId && s.taskId.title) || s.taskTitleSnapshot || null,
            taskCategory: (s.taskId && s.taskId.category) || s.taskCategorySnapshot || null,
            createdAt: s.createdAt
        })),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit))
        },
        totalCompletedFocusSessions
    };
}

module.exports = {
    parseTimezoneOffsetMinutes,
    evaluateAchievements,
    getDailyReport,
    getWeeklyReport,
    getMonthlyReport,
    getSessionHistory
};
