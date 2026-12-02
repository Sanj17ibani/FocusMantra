const mongoose = require("mongoose");

const VALID_THEMES = ["crimson", "midnight", "emerald"];

const settingsSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
            index: true
        },
        pomodoroDuration: {
            type: Number,
            min: [1, "Pomodoro duration must be at least 1 minute."],
            max: [180, "Pomodoro duration cannot exceed 180 minutes."],
            validate: { validator: Number.isInteger, message: "Must be a whole number." },
            default: 25
        },
        shortBreakDuration: {
            type: Number,
            min: [1, "Short break must be at least 1 minute."],
            max: [60, "Short break cannot exceed 60 minutes."],
            validate: { validator: Number.isInteger, message: "Must be a whole number." },
            default: 5
        },
        longBreakDuration: {
            type: Number,
            min: [1, "Long break must be at least 1 minute."],
            max: [90, "Long break cannot exceed 90 minutes."],
            validate: { validator: Number.isInteger, message: "Must be a whole number." },
            default: 15
        },
        longBreakInterval: {
            type: Number,
            min: [1, "Long break interval must be at least 1."],
            max: [12, "Long break interval cannot exceed 12."],
            validate: { validator: Number.isInteger, message: "Must be a whole number." },
            default: 4
        },
        autoStartBreak: {
            type: Boolean,
            default: false
        },
        autoStartFocus: {
            type: Boolean,
            default: false
        },
        theme: {
            type: String,
            enum: VALID_THEMES,
            default: "crimson"
        },
        soundEnabled: {
            type: Boolean,
            default: true
        },
        soundVolume: {
            type: Number,
            min: 0,
            max: 100,
            default: 70
        },
        notificationsEnabled: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

settingsSchema.set("toJSON", {
    transform(_doc, ret) {
        ret.id = ret._id ? ret._id.toString() : undefined;
        ret.userId = ret.userId ? ret.userId.toString() : undefined;
        delete ret._id;
        delete ret.__v;
        return ret;
    }
});

module.exports = mongoose.model("Settings", settingsSchema);
module.exports.VALID_THEMES = VALID_THEMES;
