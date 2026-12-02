const mongoose = require("mongoose");

const VALID_MODES = ["Pomodoro", "Short Break", "Long Break"];
const VALID_SESSION_STATUSES = ["Completed", "Interrupted"];

const sessionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Session must belong to a user."],
            index: true
        },
        taskId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Task",
            default: null,
            index: true
        },
        taskTitleSnapshot: {
            type: String,
            trim: true,
            maxlength: 120,
            default: null
        },
        taskCategorySnapshot: {
            type: String,
            trim: true,
            maxlength: 40,
            default: null
        },
        mode: {
            type: String,
            enum: {
                values: VALID_MODES,
                message: "Mode must be Pomodoro, Short Break, or Long Break."
            },
            required: [true, "Session mode is required."]
        },
        duration: {
            type: Number, // Planned duration in seconds
            required: [true, "Planned duration is required."],
            min: [60, "Planned duration must be at least 60 seconds."],
            max: [10800, "Planned duration cannot exceed 180 minutes (10800 seconds)."]
        },
        actualDuration: {
            type: Number, // Validated actual completed duration in seconds
            required: [true, "Actual duration is required."],
            min: [0, "Actual duration cannot be negative."],
            max: [10800, "Actual duration cannot exceed 180 minutes."]
        },
        startTime: {
            type: Date,
            required: [true, "Start time is required."]
        },
        endTime: {
            type: Date,
            required: [true, "End time is required."]
        },
        status: {
            type: String,
            enum: {
                values: VALID_SESSION_STATUSES,
                message: "Status must be Completed or Interrupted."
            },
            required: [true, "Session status is required."]
        },
        idempotencyKey: {
            type: String,
            required: [true, "Idempotency key is required."],
            trim: true,
            maxlength: 128
        },
        createdAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: false
    }
);

sessionSchema.index({ userId: 1, startTime: -1 });
sessionSchema.index({ userId: 1, mode: 1, status: 1, endTime: -1 });
sessionSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });

sessionSchema.set("toJSON", {
    transform(_doc, ret) {
        ret.id = ret._id ? ret._id.toString() : undefined;
        ret.userId = ret.userId ? ret.userId.toString() : undefined;
        ret.taskId = ret.taskId ? ret.taskId.toString() : null;
        delete ret._id;
        delete ret.__v;
        return ret;
    }
});

module.exports = mongoose.model("Session", sessionSchema);
module.exports.VALID_MODES = VALID_MODES;
module.exports.VALID_SESSION_STATUSES = VALID_SESSION_STATUSES;
