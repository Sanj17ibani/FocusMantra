const mongoose = require("mongoose");
const { isValidSoundId } = require("../config/soundCatalog");

const presetLayerSchema = new mongoose.Schema(
    {
        soundId: {
            type: String,
            required: [true, "Sound ID is required for each mixer layer."],
            validate: {
                validator: isValidSoundId,
                message: "Sound ID is not in the FocusMantra ambient library."
            }
        },
        volume: {
            type: Number,
            required: true,
            min: [0, "Layer volume must be between 0 and 100."],
            max: [100, "Layer volume must be between 0 and 100."],
            default: 50
        },
        muted: {
            type: Boolean,
            default: false
        }
    },
    { _id: false }
);

const soundPresetSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Preset must belong to a user."],
            index: true
        },
        name: {
            type: String,
            required: [true, "Preset name is required."],
            trim: true,
            minlength: [1, "Preset name cannot be empty."],
            maxlength: [60, "Preset name must be 60 characters or fewer."]
        },
        description: {
            type: String,
            trim: true,
            maxlength: [200, "Preset description must be 200 characters or fewer."],
            default: ""
        },
        sounds: {
            type: [presetLayerSchema],
            required: true,
            validate: {
                validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 15,
                message: "A sound preset must include between 1 and 15 sounds."
            }
        }
    },
    {
        timestamps: true
    }
);

soundPresetSchema.index({ userId: 1, createdAt: -1 });

soundPresetSchema.set("toJSON", {
    transform(_doc, ret) {
        ret.id = ret._id ? ret._id.toString() : undefined;
        ret.userId = ret.userId ? ret.userId.toString() : undefined;
        delete ret._id;
        delete ret.__v;
        return ret;
    }
});

module.exports = mongoose.model("SoundPreset", soundPresetSchema);
