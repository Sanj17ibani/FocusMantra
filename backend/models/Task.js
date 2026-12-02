const mongoose = require("mongoose");

const VALID_PRIORITIES = ["Low", "Medium", "High"];
const VALID_CATEGORIES = ["Study", "Work", "Personal", "Projects", "Other"];
const VALID_STATUSES = ["Pending", "Completed"];

const taskSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Task must belong to a user."],
            index: true
        },
        title: {
            type: String,
            required: [true, "Task title is required."],
            trim: true,
            minlength: [1, "Task title cannot be empty."],
            maxlength: [120, "Task title must be 120 characters or fewer."]
        },
        description: {
            type: String,
            trim: true,
            maxlength: [400, "Description must be 400 characters or fewer."],
            default: ""
        },
        priority: {
            type: String,
            enum: {
                values: VALID_PRIORITIES,
                message: "Priority must be Low, Medium, or High."
            },
            default: "Medium"
        },
        category: {
            type: String,
            enum: {
                values: VALID_CATEGORIES,
                message: "Category must be Study, Work, Personal, Projects, or Other."
            },
            default: "Projects"
        },
        dueDate: {
            type: Date,
            default: null
        },
        estimatedPomodoros: {
            type: Number,
            required: true,
            min: [1, "Estimated Pomodoros must be at least 1."],
            max: [99, "Estimated Pomodoros cannot exceed 99."],
            validate: {
                validator: Number.isInteger,
                message: "Estimated Pomodoros must be a whole number."
            },
            default: 1
        },
        completedPomodoros: {
            type: Number,
            min: [0, "Completed Pomodoros cannot be negative."],
            validate: {
                validator: Number.isInteger,
                message: "Completed Pomodoros must be a whole number."
            },
            default: 0
        },
        focusTime: {
            type: Number, // Total accumulated focus seconds
            min: [0, "Focus time cannot be negative."],
            default: 0
        },
        status: {
            type: String,
            enum: {
                values: VALID_STATUSES,
                message: "Status must be Pending or Completed."
            },
            default: "Pending"
        },
        completedAt: {
            type: Date,
            default: null
        },
        clientMigrationKey: {
            type: String,
            default: undefined
        }
    },
    {
        timestamps: true
    }
);

taskSchema.index({ userId: 1, status: 1, createdAt: -1 });
taskSchema.index({ userId: 1, priority: 1, dueDate: 1 });
taskSchema.index(
    { userId: 1, clientMigrationKey: 1 },
    {
        unique: true,
        partialFilterExpression: { clientMigrationKey: { $type: "string" } }
    }
);

taskSchema.set("toJSON", {
    transform(_doc, ret) {
        ret.id = ret._id ? ret._id.toString() : undefined;
        ret.userId = ret.userId ? ret.userId.toString() : undefined;
        delete ret._id;
        delete ret.__v;
        delete ret.clientMigrationKey;
        return ret;
    }
});

module.exports = mongoose.model("Task", taskSchema);
module.exports.VALID_PRIORITIES = VALID_PRIORITIES;
module.exports.VALID_CATEGORIES = VALID_CATEGORIES;
module.exports.VALID_STATUSES = VALID_STATUSES;
