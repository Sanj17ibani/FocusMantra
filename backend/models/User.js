const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BCRYPT_ROUNDS = 12;

const refreshTokenSchema = new mongoose.Schema(
    {
        tokenHash: {
            type: String,
            required: true
        },
        expiresAt: {
            type: Date,
            required: true
        },
        userAgent: {
            type: String,
            default: ""
        },
        createdAt: {
            type: Date,
            default: Date.now
        }
    },
    { _id: false }
);

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Full name is required."],
            trim: true,
            minlength: [2, "Name must be at least 2 characters."],
            maxlength: [80, "Name must be 80 characters or fewer."]
        },
        email: {
            type: String,
            required: [true, "Email address is required."],
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: [160, "Email address is too long."],
            match: [EMAIL_REGEX, "Please enter a valid email address."]
        },
        password: {
            type: String,
            required: [true, "Password is required."],
            minlength: [8, "Password must be at least 8 characters."],
            select: false
        },
        profilePicture: {
            type: String,
            trim: true,
            maxlength: [500, "Profile picture URL is too long."],
            default: ""
        },
        refreshTokens: {
            type: [refreshTokenSchema],
            default: [],
            select: false
        },
        resetPasswordTokenHash: {
            type: String,
            default: null,
            select: false
        },
        resetPasswordExpires: {
            type: Date,
            default: null,
            select: false
        },
        pendingEmail: {
            type: String,
            lowercase: true,
            trim: true,
            default: null
        },
        pendingEmailTokenHash: {
            type: String,
            default: null,
            select: false
        },
        pendingEmailExpires: {
            type: Date,
            default: null,
            select: false
        },
        localMigrationCompletedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Hash password before saving whenever modified
userSchema.pre("save", async function hashPassword(next) {
    if (!this.isModified("password")) {
        return next();
    }
    try {
        const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
        this.password = await bcrypt.hash(this.password, salt);
        return next();
    } catch (err) {
        return next(err);
    }
});

// Compare candidate password against stored bcrypt hash
userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
    if (!candidatePassword || !this.password) {
        return false;
    }
    return bcrypt.compare(candidatePassword, this.password);
};

// Return strictly sanitized user payload (never exposes password or token hashes)
userSchema.methods.toSafeObject = function toSafeObject() {
    return {
        id: this._id.toString(),
        name: this.name,
        email: this.email,
        profilePicture: this.profilePicture || "",
        pendingEmail: this.pendingEmail || null,
        localMigrationCompletedAt: this.localMigrationCompletedAt || null,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt
    };
};

userSchema.set("toJSON", {
    transform(_doc, ret) {
        ret.id = ret._id ? ret._id.toString() : undefined;
        delete ret._id;
        delete ret.__v;
        delete ret.password;
        delete ret.refreshTokens;
        delete ret.resetPasswordTokenHash;
        delete ret.resetPasswordExpires;
        delete ret.pendingEmailTokenHash;
        delete ret.pendingEmailExpires;
        return ret;
    }
});

module.exports = mongoose.model("User", userSchema);
