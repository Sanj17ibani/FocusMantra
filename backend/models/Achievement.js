const mongoose = require("mongoose");

const achievementSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        achievementId: {
            type: String,
            required: true,
            trim: true,
            maxlength: 64
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },
        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 250
        },
        earnedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: false
    }
);

achievementSchema.index({ userId: 1, achievementId: 1 }, { unique: true });

achievementSchema.set("toJSON", {
    transform(_doc, ret) {
        ret.id = ret._id ? ret._id.toString() : undefined;
        ret.userId = ret.userId ? ret.userId.toString() : undefined;
        delete ret._id;
        delete ret.__v;
        return ret;
    }
});

module.exports = mongoose.model("Achievement", achievementSchema);
