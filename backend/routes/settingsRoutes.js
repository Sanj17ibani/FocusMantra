const express = require("express");
const { body } = require("express-validator");
const settingsController = require("../controllers/settingsController");
const { requireAuth, verifyCsrf } = require("../middleware/authMiddleware");
const { handleValidationErrors } = require("../middleware/validationMiddleware");
const { VALID_THEMES } = require("../models/Settings");

const router = express.Router();

router.use(requireAuth);

router.get("/", settingsController.getSettings);

router.put(
    "/",
    verifyCsrf,
    [
        body("pomodoroDuration")
            .optional()
            .isInt({ min: 1, max: 180 })
            .withMessage("Pomodoro duration must be 1-180 minutes."),
        body("shortBreakDuration")
            .optional()
            .isInt({ min: 1, max: 60 })
            .withMessage("Short break duration must be 1-60 minutes."),
        body("longBreakDuration")
            .optional()
            .isInt({ min: 1, max: 90 })
            .withMessage("Long break duration must be 1-90 minutes."),
        body("longBreakInterval")
            .optional()
            .isInt({ min: 1, max: 12 })
            .withMessage("Long break interval must be 1-12 sessions."),
        body("autoStartBreak").optional().isBoolean().withMessage("autoStartBreak must be a boolean."),
        body("autoStartFocus").optional().isBoolean().withMessage("autoStartFocus must be a boolean."),
        body("theme").optional().isIn(VALID_THEMES).withMessage(`Theme must be one of: ${VALID_THEMES.join(", ")}.`),
        body("soundEnabled").optional().isBoolean().withMessage("soundEnabled must be a boolean."),
        body("soundVolume").optional().isInt({ min: 0, max: 100 }).withMessage("soundVolume must be 0-100."),
        body("notificationsEnabled").optional().isBoolean().withMessage("notificationsEnabled must be a boolean.")
    ],
    handleValidationErrors,
    settingsController.updateSettings
);

module.exports = router;
