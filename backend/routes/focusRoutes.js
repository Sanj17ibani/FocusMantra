const express = require("express");
const { body } = require("express-validator");
const focusController = require("../controllers/focusController");
const { requireAuth, verifyCsrf } = require("../middleware/authMiddleware");
const { handleValidationErrors, validateObjectIdParam } = require("../middleware/validationMiddleware");
const { isValidSoundId } = require("../config/soundCatalog");
const { VALID_COLOR_MODES } = require("../models/FocusPreferences");

const router = express.Router();

// Public sound metadata & starter presets
router.get("/sounds", focusController.getSoundLibrary);

// Protected Focus Environment Preferences
router.get("/preferences", requireAuth, focusController.getPreferences);

router.put(
    "/preferences",
    requireAuth,
    verifyCsrf,
    [
        body("selectedTheme").optional().isString().isLength({ min: 1, max: 64 }).withMessage("Invalid theme ID."),
        body("colorMode").optional().isIn(VALID_COLOR_MODES).withMessage("colorMode must be dark or light."),
        body("defaultSoundId")
            .optional({ values: "null" })
            .custom((v) => v === "" || isValidSoundId(v))
            .withMessage("Invalid defaultSoundId."),
        body("defaultSoundVolume").optional().isInt({ min: 0, max: 100 }).withMessage("defaultSoundVolume must be 0-100."),
        body("masterVolume").optional().isInt({ min: 0, max: 100 }).withMessage("masterVolume must be 0-100."),
        body("autoPlay").optional().isBoolean(),
        body("pauseDuringBreak").optional().isBoolean(),
        body("resumeAfterBreak").optional().isBoolean(),
        body("fadeOutOnExit").optional().isBoolean(),
        body("animationsEnabled").optional().isBoolean(),
        body("particlesEnabled").optional().isBoolean(),
        body("motivationalMessagesEnabled").optional().isBoolean(),
        body("clockEnabled").optional().isBoolean(),
        body("dimScreenEnabled").optional().isBoolean(),
        body("dimLevel").optional().isInt({ min: 0, max: 70 }).withMessage("dimLevel must be 0-70."),
        body("favorites").optional().isArray({ max: 50 }).withMessage("favorites must be an array."),
        body("recentlyPlayed").optional().isArray({ max: 20 }).withMessage("recentlyPlayed must be an array."),
        body("customThemes").optional().isArray({ max: 20 }).withMessage("customThemes must be an array.")
    ],
    handleValidationErrors,
    focusController.updatePreferences
);

// Protected Favorites
router.get("/favorites", requireAuth, focusController.getFavorites);
router.put(
    "/favorites",
    requireAuth,
    verifyCsrf,
    [
        body("favorites")
            .isArray({ max: 50 })
            .withMessage("favorites must be an array of valid sound IDs.")
    ],
    handleValidationErrors,
    focusController.updateFavorites
);

// Protected Sound Presets CRUD
router.get("/presets", requireAuth, focusController.getPresets);

router.post(
    "/presets",
    requireAuth,
    verifyCsrf,
    [
        body("name")
            .trim()
            .notEmpty()
            .withMessage("Preset name is required.")
            .isLength({ max: 60 })
            .withMessage("Preset name must be 60 characters or fewer."),
        body("description")
            .optional()
            .isString()
            .isLength({ max: 200 })
            .withMessage("Description must be 200 characters or fewer."),
        body("sounds")
            .isArray({ min: 1, max: 15 })
            .withMessage("Preset must include between 1 and 15 sounds.")
    ],
    handleValidationErrors,
    focusController.createPreset
);

router.put(
    "/presets/:id",
    requireAuth,
    verifyCsrf,
    validateObjectIdParam("id"),
    [
        body("name")
            .optional()
            .trim()
            .notEmpty()
            .withMessage("Preset name cannot be empty.")
            .isLength({ max: 60 })
            .withMessage("Preset name must be 60 characters or fewer."),
        body("description")
            .optional()
            .isString()
            .isLength({ max: 200 }),
        body("sounds")
            .optional()
            .isArray({ min: 1, max: 15 })
            .withMessage("Preset must include between 1 and 15 sounds.")
    ],
    handleValidationErrors,
    focusController.updatePreset
);

router.delete(
    "/presets/:id",
    requireAuth,
    verifyCsrf,
    validateObjectIdParam("id"),
    focusController.deletePreset
);

module.exports = router;
