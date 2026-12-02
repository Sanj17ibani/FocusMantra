const Goal = require("../models/Goal");

/**
 * GET /api/goals
 */
async function getGoals(req, res, next) {
    try {
        let goal = await Goal.findOne({ userId: req.user._id });
        if (!goal) {
            goal = await Goal.create({ userId: req.user._id });
        }

        return res.status(200).json({
            success: true,
            message: "Goals retrieved successfully.",
            data: { goal }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * POST /api/goals
 * Creates or initializes user's daily and weekly focus targets.
 */
async function createGoal(req, res, next) {
    try {
        const updates = {};
        if (req.body.dailyFocusTarget !== undefined) {
            updates.dailyFocusTarget = Number(req.body.dailyFocusTarget);
        }
        if (req.body.weeklyFocusTarget !== undefined) {
            updates.weeklyFocusTarget = Number(req.body.weeklyFocusTarget);
        }

        const goal = await Goal.findOneAndUpdate(
            { userId: req.user._id },
            { $set: updates, $setOnInsert: { userId: req.user._id } },
            { new: true, upsert: true, runValidators: true }
        );

        return res.status(201).json({
            success: true,
            message: "Focus goals saved successfully.",
            data: { goal }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PUT /api/goals
 * Updates user's daily and weekly focus targets.
 */
async function updateGoal(req, res, next) {
    try {
        const updates = {};
        if (req.body.dailyFocusTarget !== undefined) {
            updates.dailyFocusTarget = Number(req.body.dailyFocusTarget);
        }
        if (req.body.weeklyFocusTarget !== undefined) {
            updates.weeklyFocusTarget = Number(req.body.weeklyFocusTarget);
        }

        const goal = await Goal.findOneAndUpdate(
            { userId: req.user._id },
            { $set: updates, $setOnInsert: { userId: req.user._id } },
            { new: true, upsert: true, runValidators: true }
        );

        return res.status(200).json({
            success: true,
            message: "Focus goals updated successfully.",
            data: { goal }
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getGoals,
    createGoal,
    updateGoal
};
