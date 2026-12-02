const FocusPreferences = require("../models/FocusPreferences");
const SoundPreset = require("../models/SoundPreset");
const { SOUND_CATALOG, SOUND_CATEGORIES, BUILTIN_PRESETS, isValidSoundId } = require("../config/soundCatalog");
const { AppError } = require("../middleware/errorMiddleware");

const MAX_USER_PRESETS = 30;
const HEX_OR_EMPTY_REGEX = /^(|#[0-9a-fA-F]{6})$/;

function sanitizeColor(val) {
    if (typeof val !== "string") return "";
    const trimmed = val.trim();
    return HEX_OR_EMPTY_REGEX.test(trimmed) ? trimmed : "";
}

/**
 * GET /api/focus/sounds (Public)
 * Returns centralized ambient sound library metadata + built-in starter presets.
 */
function getSoundLibrary(_req, res) {
    return res.status(200).json({
        success: true,
        message: "Ambient sound library loaded.",
        data: {
            categories: SOUND_CATEGORIES,
            sounds: SOUND_CATALOG,
            builtinPresets: BUILTIN_PRESETS
        }
    });
}

/**
 * GET /api/focus/preferences (Protected)
 */
async function getPreferences(req, res, next) {
    try {
        let prefs = await FocusPreferences.findOne({ userId: req.user._id });
        if (!prefs) {
            prefs = await FocusPreferences.create({ userId: req.user._id });
        }

        return res.status(200).json({
            success: true,
            message: "Focus environment preferences retrieved.",
            data: { preferences: prefs }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PUT /api/focus/preferences (Protected)
 */
async function updatePreferences(req, res, next) {
    try {
        const body = req.body || {};
        const updates = {};

        const scalarFields = [
            "selectedTheme",
            "colorMode",
            "defaultSoundId",
            "defaultSoundVolume",
            "masterVolume",
            "autoPlay",
            "pauseDuringBreak",
            "resumeAfterBreak",
            "fadeOutOnExit",
            "animationsEnabled",
            "particlesEnabled",
            "motivationalMessagesEnabled",
            "clockEnabled",
            "dimScreenEnabled",
            "dimLevel"
        ];

        for (const field of scalarFields) {
            if (body[field] !== undefined) {
                updates[field] = body[field];
            }
        }

        if (body.customOverrides && typeof body.customOverrides === "object") {
            const ov = body.customOverrides;
            updates.customOverrides = {
                bgPrimary: sanitizeColor(ov.bgPrimary),
                bgSecondary: sanitizeColor(ov.bgSecondary),
                accent: sanitizeColor(ov.accent),
                ring: sanitizeColor(ov.ring),
                buttonColor: sanitizeColor(ov.buttonColor),
                typography: ["system", "geometric", "serif", "mono"].includes(ov.typography) ? ov.typography : "system",
                glassIntensity: Math.max(0, Math.min(40, Math.round(Number(ov.glassIntensity ?? 25)))),
                timerAnimStyle: ["smooth", "pulse", "glow", "minimal"].includes(ov.timerAnimStyle) ? ov.timerAnimStyle : "smooth"
            };
        }

        if (Array.isArray(body.customThemes)) {
            updates.customThemes = body.customThemes.slice(0, 20).map((t) => ({
                id: String(t.id || "").trim().slice(0, 64),
                name: String(t.name || "Custom Theme").trim().slice(0, 50),
                colorMode: t.colorMode === "light" ? "light" : "dark",
                bgPrimary: sanitizeColor(t.bgPrimary) || "#030003",
                bgSecondary: sanitizeColor(t.bgSecondary) || "#420517",
                accent: sanitizeColor(t.accent) || "#ff315f",
                ring: sanitizeColor(t.ring) || "#ff3d70",
                buttonColor: sanitizeColor(t.buttonColor) || "#ff315f",
                typography: ["system", "geometric", "serif", "mono"].includes(t.typography) ? t.typography : "system",
                glassIntensity: Math.max(0, Math.min(40, Math.round(Number(t.glassIntensity ?? 25)))),
                timerAnimStyle: ["smooth", "pulse", "glow", "minimal"].includes(t.timerAnimStyle) ? t.timerAnimStyle : "smooth"
            })).filter((t) => Boolean(t.id));
        }

        if (Array.isArray(body.favorites)) {
            updates.favorites = [...new Set(body.favorites.filter(isValidSoundId))].slice(0, 50);
        }

        if (Array.isArray(body.recentlyPlayed)) {
            const seen = new Set();
            const cleaned = [];
            for (const entry of body.recentlyPlayed) {
                const sid = typeof entry === "string" ? entry : entry && entry.soundId;
                if (isValidSoundId(sid) && !seen.has(sid)) {
                    seen.add(sid);
                    const ts = entry && entry.playedAt && !Number.isNaN(Date.parse(entry.playedAt))
                        ? new Date(entry.playedAt)
                        : new Date();
                    cleaned.push({ soundId: sid, playedAt: ts });
                }
                if (cleaned.length >= 12) break;
            }
            updates.recentlyPlayed = cleaned;
        }

        const prefs = await FocusPreferences.findOneAndUpdate(
            { userId: req.user._id },
            { $set: updates, $setOnInsert: { userId: req.user._id } },
            { new: true, upsert: true, runValidators: true }
        );

        return res.status(200).json({
            success: true,
            message: "Focus environment preferences saved.",
            data: { preferences: prefs }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/focus/favorites (Protected)
 */
async function getFavorites(req, res, next) {
    try {
        let prefs = await FocusPreferences.findOne({ userId: req.user._id });
        if (!prefs) {
            prefs = await FocusPreferences.create({ userId: req.user._id });
        }

        return res.status(200).json({
            success: true,
            message: "Favorite sounds retrieved.",
            data: {
                favorites: prefs.favorites || [],
                recentlyPlayed: prefs.recentlyPlayed || []
            }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PUT /api/focus/favorites (Protected)
 */
async function updateFavorites(req, res, next) {
    try {
        const rawFavs = Array.isArray(req.body.favorites) ? req.body.favorites : null;
        if (!rawFavs) {
            throw new AppError("favorites must be an array of sound IDs.", 400);
        }

        const invalid = rawFavs.find((id) => !isValidSoundId(id));
        if (invalid) {
            throw new AppError(`Invalid sound ID in favorites: ${invalid}`, 400);
        }

        const uniqueFavs = [...new Set(rawFavs)].slice(0, 50);
        const prefs = await FocusPreferences.findOneAndUpdate(
            { userId: req.user._id },
            { $set: { favorites: uniqueFavs }, $setOnInsert: { userId: req.user._id } },
            { new: true, upsert: true, runValidators: true }
        );

        return res.status(200).json({
            success: true,
            message: "Favorites updated.",
            data: { favorites: prefs.favorites }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/focus/presets (Protected)
 */
async function getPresets(req, res, next) {
    try {
        const presets = await SoundPreset.find({ userId: req.user._id }).sort({ createdAt: -1 });
        return res.status(200).json({
            success: true,
            message: "Sound presets retrieved.",
            data: {
                presets,
                builtinPresets: BUILTIN_PRESETS
            }
        });
    } catch (err) {
        return next(err);
    }
}

function normalizePresetSounds(rawSounds) {
    if (!Array.isArray(rawSounds) || rawSounds.length === 0) {
        throw new AppError("A sound preset must contain at least one sound layer.", 400);
    }
    const dedup = new Map();
    for (const item of rawSounds) {
        if (!item || !isValidSoundId(item.soundId)) {
            throw new AppError("Preset contains an invalid soundId.", 400);
        }
        const vol = Math.max(0, Math.min(100, Math.round(Number(item.volume ?? 50))));
        dedup.set(item.soundId, {
            soundId: item.soundId,
            volume: Number.isFinite(vol) ? vol : 50,
            muted: Boolean(item.muted)
        });
    }
    return Array.from(dedup.values());
}

/**
 * POST /api/focus/presets (Protected)
 */
async function createPreset(req, res, next) {
    try {
        const count = await SoundPreset.countDocuments({ userId: req.user._id });
        if (count >= MAX_USER_PRESETS) {
            throw new AppError(`You can save up to ${MAX_USER_PRESETS} custom presets. Delete one first.`, 400);
        }

        const sounds = normalizePresetSounds(req.body.sounds);
        const preset = await SoundPreset.create({
            userId: req.user._id,
            name: String(req.body.name || "").trim(),
            description: typeof req.body.description === "string" ? req.body.description.trim() : "",
            sounds
        });

        return res.status(201).json({
            success: true,
            message: "Sound preset saved.",
            data: { preset }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * PUT /api/focus/presets/:id (Protected + Ownership)
 */
async function updatePreset(req, res, next) {
    try {
        const preset = await SoundPreset.findOne({ _id: req.params.id, userId: req.user._id });
        if (!preset) {
            throw new AppError("Sound preset not found.", 404, "PRESET_NOT_FOUND");
        }

        if (typeof req.body.name === "string" && req.body.name.trim()) {
            preset.name = req.body.name.trim();
        }
        if (typeof req.body.description === "string") {
            preset.description = req.body.description.trim();
        }
        if (req.body.sounds !== undefined) {
            preset.sounds = normalizePresetSounds(req.body.sounds);
        }

        await preset.save();

        return res.status(200).json({
            success: true,
            message: "Sound preset updated.",
            data: { preset }
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * DELETE /api/focus/presets/:id (Protected + Ownership)
 */
async function deletePreset(req, res, next) {
    try {
        const deleted = await SoundPreset.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
        if (!deleted) {
            throw new AppError("Sound preset not found.", 404, "PRESET_NOT_FOUND");
        }

        return res.status(200).json({
            success: true,
            message: "Sound preset deleted.",
            data: { id: deleted._id.toString() }
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getSoundLibrary,
    getPreferences,
    updatePreferences,
    getFavorites,
    updateFavorites,
    getPresets,
    createPreset,
    updatePreset,
    deletePreset
};
