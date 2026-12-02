const mongoose = require("mongoose");
const { isValidSoundId } = require("../config/soundCatalog");

const VALID_THEME_IDS = ["crimson", "midnight", "forest", "lavender", "minimal", "ocean"];
const VALID_COLOR_MODES = ["dark", "light"];
const VALID_TIMER_ANIM_STYLES = ["smooth", "pulse", "glow", "minimal"];
const VALID_FONTS = ["system", "geometric", "serif", "mono"];

const customThemeSchema = new mongoose.Schema(
    {
        id: { type: String, required: true, trim: true, maxlength: 64 },
        name: { type: String, required: true, trim: true, maxlength: 50 },
        colorMode: { type: String, enum: VALID_COLOR_MODES, default: "dark" },
        bgPrimary: { type: String, trim: true, maxlength: 30, default: "#030003" },
        bgSecondary: { type: String, trim: true, maxlength: 30, default: "#420517" },
        accent: { type: String, trim: true, maxlength: 30, default: "#ff315f" },
        ring: { type: String, trim: true, maxlength: 30, default: "#ff3d70" },
        buttonColor: { type: String, trim: true, maxlength: 30, default: "#ff315f" },
        typography: { type: String, enum: VALID_FONTS, default: "system" },
        glassIntensity: { type: Number, min: 0, max: 40, default: 25 },
        timerAnimStyle: { type: String, enum: VALID_TIMER_ANIM_STYLES, default: "smooth" }
    },
    { _id: false }
);

const recentSoundSchema = new mongoose.Schema(
    {
        soundId: {
            type: String,
            required: true,
            validate: { validator: isValidSoundId, message: "Invalid soundId in recently played list." }
        },
        playedAt: {
            type: Date,
            default: Date.now
        }
    },
    { _id: false }
);

const focusPreferencesSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
            index: true
        },
        // Theme & Appearance
        selectedTheme: {
            type: String,
            trim: true,
            maxlength: 64,
            default: "crimson"
        },
        colorMode: {
            type: String,
            enum: VALID_COLOR_MODES,
            default: "dark"
        },
        customOverrides: {
            bgPrimary: { type: String, trim: true, maxlength: 30, default: "" },
            bgSecondary: { type: String, trim: true, maxlength: 30, default: "" },
            accent: { type: String, trim: true, maxlength: 30, default: "" },
            ring: { type: String, trim: true, maxlength: 30, default: "" },
            buttonColor: { type: String, trim: true, maxlength: 30, default: "" },
            typography: { type: String, enum: VALID_FONTS, default: "system" },
            glassIntensity: { type: Number, min: 0, max: 40, default: 25 },
            timerAnimStyle: { type: String, enum: VALID_TIMER_ANIM_STYLES, default: "smooth" }
        },
        customThemes: {
            type: [customThemeSchema],
            default: [],
            validate: {
                validator: (arr) => Array.isArray(arr) && arr.length <= 20,
                message: "You can save up to 20 custom themes."
            }
        },
        // Audio Preferences
        defaultSoundId: {
            type: String,
            default: "rain",
            validate: {
                validator: (val) => val === "" || val === null || isValidSoundId(val),
                message: "Invalid defaultSoundId."
            }
        },
        defaultSoundVolume: {
            type: Number,
            min: 0,
            max: 100,
            default: 55
        },
        masterVolume: {
            type: Number,
            min: 0,
            max: 100,
            default: 75
        },
        autoPlay: {
            type: Boolean,
            default: false
        },
        pauseDuringBreak: {
            type: Boolean,
            default: true
        },
        resumeAfterBreak: {
            type: Boolean,
            default: true
        },
        fadeOutOnExit: {
            type: Boolean,
            default: true
        },
        // Focus Mode Appearance Preferences
        animationsEnabled: {
            type: Boolean,
            default: true
        },
        particlesEnabled: {
            type: Boolean,
            default: true
        },
        motivationalMessagesEnabled: {
            type: Boolean,
            default: true
        },
        clockEnabled: {
            type: Boolean,
            default: true
        },
        dimScreenEnabled: {
            type: Boolean,
            default: false
        },
        dimLevel: {
            type: Number,
            min: 0,
            max: 70,
            default: 25
        },
        // Mixer & Library Collections
        favorites: {
            type: [String],
            default: [],
            validate: {
                validator: (arr) => Array.isArray(arr) && arr.length <= 50 && arr.every(isValidSoundId),
                message: "Favorites must contain valid sound IDs."
            }
        },
        recentlyPlayed: {
            type: [recentSoundSchema],
            default: [],
            validate: {
                validator: (arr) => Array.isArray(arr) && arr.length <= 20,
                message: "Recently played list cannot exceed 20 items."
            }
        }
    },
    {
        timestamps: true
    }
);

focusPreferencesSchema.set("toJSON", {
    transform(_doc, ret) {
        ret.id = ret._id ? ret._id.toString() : undefined;
        ret.userId = ret.userId ? ret.userId.toString() : undefined;
        delete ret._id;
        delete ret.__v;
        return ret;
    }
});

module.exports = mongoose.model("FocusPreferences", focusPreferencesSchema);
module.exports.VALID_THEME_IDS = VALID_THEME_IDS;
module.exports.VALID_COLOR_MODES = VALID_COLOR_MODES;
module.exports.VALID_TIMER_ANIM_STYLES = VALID_TIMER_ANIM_STYLES;
module.exports.VALID_FONTS = VALID_FONTS;
