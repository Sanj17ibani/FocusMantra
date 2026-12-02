const Settings = require("../models/Settings");

/**
 * GET /api/settings
 * Returns user's independent settings (creates defaults if none exist yet).
 */
async function getSettings(req, res, next) {
    try {
        let settings = await Settings.findOne({ userId: req.user._id });
        if (!settings) {
            settings = await Settings.create({ userId: req.user._id });
        }

        return res.status(200).json({
            success: true,
            message: "Settings retrieved successfully.",
            data: { settings }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PUT /api/settings
 * Updates authenticated user's custom timer, automation, theme, sound & notification preferences.
 */
async function updateSettings(req, res, next) {
    try {
        const allowedFields = [
            "pomodoroDuration",
            "shortBreakDuration",
            "longBreakDuration",
            "longBreakInterval",
            "autoStartBreak",
            "autoStartFocus",
            "theme",
            "soundEnabled",
            "soundVolume",
            "notificationsEnabled"
        ];

        const updates = {};
        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        }

        const settings = await Settings.findOneAndUpdate(
            { userId: req.user._id },
            { $set: updates, $setOnInsert: { userId: req.user._id } },
            { new: true, upsert: true, runValidators: true }
        );

        return res.status(200).json({
            success: true,
            message: "Settings updated successfully.",
            data: { settings }
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getSettings,
    updateSettings
};
