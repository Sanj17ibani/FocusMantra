const Task = require("../models/Task");
const { AppError } = require("../middleware/errorMiddleware");
const { evaluateAchievements, parseTimezoneOffsetMinutes } = require("../services/analyticsService");

const PRIORITY_RANK = { High: 3, Medium: 2, Low: 1 };

function normalizePriority(val) {
    if (!val) return "Medium";
    const lower = String(val).trim().toLowerCase();
    if (lower === "high") return "High";
    if (lower === "low") return "Low";
    return "Medium";
}

function normalizeStatus(val) {
    if (!val) return null;
    const lower = String(val).trim().toLowerCase();
    if (lower === "completed") return "Completed";
    if (lower === "pending") return "Pending";
    return null;
}

function parseDueDate(raw) {
    if (raw === null || raw === undefined || raw === "") {
        return null;
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
        throw new AppError("Invalid due date provided.", 400);
    }
    return parsed;
}

/**
 * GET /api/tasks
 * Query params: status (Pending|Completed), priority (Low|Medium|High),
 *               search (title/description), sort (newest|priority-desc|priority-asc|due-asc)
 */
async function getTasks(req, res, next) {
    try {
        const filter = { userId: req.user._id };

        if (req.query.status && req.query.status !== "all") {
            const status = normalizeStatus(req.query.status);
            if (!status) {
                throw new AppError("Invalid status filter. Use Pending or Completed.", 400);
            }
            filter.status = status;
        }

        if (req.query.priority && req.query.priority !== "all") {
            const priority = normalizePriority(req.query.priority);
            filter.priority = priority;
        }

        if (typeof req.query.search === "string" && req.query.search.trim()) {
            const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const regex = new RegExp(escaped, "i");
            filter.$or = [{ title: regex }, { description: regex }, { category: regex }];
        }

        let tasks = await Task.find(filter).sort({ createdAt: -1 });

        const sort = String(req.query.sort || "newest");
        if (sort === "priority-desc") {
            tasks = tasks.sort((a, b) => {
                const diff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
                return diff !== 0 ? diff : b.createdAt - a.createdAt;
            });
        } else if (sort === "priority-asc") {
            tasks = tasks.sort((a, b) => {
                const diff = (PRIORITY_RANK[a.priority] || 0) - (PRIORITY_RANK[b.priority] || 0);
                return diff !== 0 ? diff : b.createdAt - a.createdAt;
            });
        } else if (sort === "due-asc") {
            tasks = tasks.sort((a, b) => {
                if (a.dueDate && b.dueDate) {
                    const diff = a.dueDate.getTime() - b.dueDate.getTime();
                    if (diff !== 0) return diff;
                } else if (a.dueDate) {
                    return -1;
                } else if (b.dueDate) {
                    return 1;
                }
                return (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
            });
        }

        return res.status(200).json({
            success: true,
            message: "Tasks retrieved successfully.",
            data: { tasks }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/tasks
 * Creates a task owned strictly by req.user._id (never trusts userId from req.body).
 */
async function createTask(req, res, next) {
    try {
        const task = await Task.create({
            userId: req.user._id,
            title: String(req.body.title || "").trim(),
            description: typeof req.body.description === "string" ? req.body.description.trim() : "",
            priority: normalizePriority(req.body.priority),
            category: req.body.category || "Projects",
            dueDate: parseDueDate(req.body.dueDate),
            estimatedPomodoros: Number(req.body.estimatedPomodoros) || 1,
            status: "Pending"
        });

        return res.status(201).json({
            success: true,
            message: "Task created successfully.",
            data: { task }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/tasks/:id
 * Verifies ownership before returning task.
 */
async function getTaskById(req, res, next) {
    try {
        const task = await Task.findOne({ _id: req.params.id, userId: req.user._id });
        if (!task) {
            throw new AppError("Task not found.", 404, "TASK_NOT_FOUND");
        }

        return res.status(200).json({
            success: true,
            message: "Task retrieved successfully.",
            data: { task }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PUT /api/tasks/:id
 * Updates task fields owned by req.user._id without overwriting userId or completed session metrics.
 */
async function updateTask(req, res, next) {
    try {
        const task = await Task.findOne({ _id: req.params.id, userId: req.user._id });
        if (!task) {
            throw new AppError("Task not found.", 404, "TASK_NOT_FOUND");
        }

        if (typeof req.body.title === "string") {
            task.title = req.body.title.trim();
        }
        if (typeof req.body.description === "string") {
            task.description = req.body.description.trim();
        }
        if (req.body.priority !== undefined) {
            task.priority = normalizePriority(req.body.priority);
        }
        if (req.body.category !== undefined) {
            task.category = req.body.category;
        }
        if (req.body.dueDate !== undefined) {
            task.dueDate = parseDueDate(req.body.dueDate);
        }
        if (req.body.estimatedPomodoros !== undefined) {
            task.estimatedPomodoros = Number(req.body.estimatedPomodoros);
        }

        await task.save();

        return res.status(200).json({
            success: true,
            message: "Task updated successfully.",
            data: { task }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PATCH /api/tasks/:id/status
 * Marks a task as Completed or reopens it as Pending.
 */
async function updateTaskStatus(req, res, next) {
    try {
        const task = await Task.findOne({ _id: req.params.id, userId: req.user._id });
        if (!task) {
            throw new AppError("Task not found.", 404, "TASK_NOT_FOUND");
        }

        const requestedStatus = normalizeStatus(req.body.status);
        const nextStatus = requestedStatus || (task.status === "Completed" ? "Pending" : "Completed");

        task.status = nextStatus;
        task.completedAt = nextStatus === "Completed" ? new Date() : null;
        await task.save();

        if (nextStatus === "Completed") {
            const tzOffset = parseTimezoneOffsetMinutes(req.body.tzOffsetMinutes);
            await evaluateAchievements(req.user._id, tzOffset);
        }

        return res.status(200).json({
            success: true,
            message: nextStatus === "Completed" ? "Task marked as completed." : "Task reopened.",
            data: { task }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * DELETE /api/tasks/:id
 */
async function deleteTask(req, res, next) {
    try {
        const deleted = await Task.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
        if (!deleted) {
            throw new AppError("Task not found.", 404, "TASK_NOT_FOUND");
        }

        return res.status(200).json({
            success: true,
            message: "Task deleted successfully.",
            data: { id: deleted._id.toString() }
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getTasks,
    createTask,
    getTaskById,
    updateTask,
    updateTaskStatus,
    deleteTask
};
