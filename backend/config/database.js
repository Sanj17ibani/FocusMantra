const mongoose = require("mongoose");

const DB_NAME = "focusmantra";

/**
 * Connects Mongoose to MongoDB Atlas (or local MongoDB) using the focusmantra database.
 */
async function connectDatabase() {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
        throw new Error(
            "MONGODB_URI is not set. Copy backend/.env.example to backend/.env and configure your MongoDB Atlas connection string."
        );
    }

    mongoose.set("strictQuery", true);

    const conn = await mongoose.connect(uri, {
        dbName: DB_NAME,
        autoIndex: process.env.NODE_ENV !== "production",
        serverSelectionTimeoutMS: 10000
    });

    console.log(`[Database] Connected to MongoDB (${conn.connection.host}/${conn.connection.name})`);

    mongoose.connection.on("error", (err) => {
        console.error("[Database] MongoDB runtime error:", err.message);
    });

    mongoose.connection.on("disconnected", () => {
        console.warn("[Database] MongoDB disconnected.");
    });

    return conn;
}

async function disconnectDatabase() {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
}

module.exports = {
    connectDatabase,
    disconnectDatabase,
    DB_NAME
};
