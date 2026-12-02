const mongoose = require("mongoose");

const goalSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
            index: true
        },
        dailyFocusTarget: {
            type: Number, // Target focus sessions per day (0 = disabled)
            min: [0, "Daily focus target cannot be negative."],
            max: [24, "Daily focus target cannot exceed 24 sessions."],
            validate: { validator: Number.isInteger, message: "Daily focus target must be a whole number." },
            default: 8
        },
        weeklyFocusTarget: {
            type: Number, // Target focus minutes per week (0 = disabled)
            min: [0, "Weekly focus target cannot be negative."],
            max: [10080, "Weekly focus target cannot exceed 10080 minutes."],
            validate: { validator: Number.isInteger, message: "Weekly focus target must be a whole number." },
            default: 600
        }
    },
    {
        timestamps: true
    }
);

goalSchema.set("toJSON", {
    transform(_doc, ret) {
        ret.id = ret._id ? ret._id.toString() : undefined;
        ret.userId = ret.userId ? ret.userId.toString() : undefined;
        delete ret._id;
        delete ret.__v;
        return ret;
    }
});

module.exports = mongoose.model("Goal", goalSchema);
