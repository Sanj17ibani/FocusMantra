/**
 * FocusMantra Phase 2 Automated End-to-End API Test Suite
 * Uses built-in Node.js fetch() + assert (zero extra test dependencies).
 *
 * Prerequisites:
 *   1. backend/.env configured with MONGODB_URI and JWT_ACCESS_SECRET
 *   2. Run: npm test (from backend/)
 */

process.env.NODE_ENV = "test";
require("dotenv").config();

const assert = require("assert");
const { connectDatabase, disconnectDatabase } = require("../config/database");
const { createApp } = require("../server");

class CookieJarClient {
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
        this.cookies = new Map();
    }

    parseSetCookies(headers) {
        const rawList = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
        for (const cookieStr of rawList) {
            const [pair] = cookieStr.split(";");
            const eqIdx = pair.indexOf("=");
            if (eqIdx === -1) continue;
            const name = pair.slice(0, eqIdx).trim();
            const val = pair.slice(eqIdx + 1).trim();
            if (!val || cookieStr.toLowerCase().includes("max-age=0") || cookieStr.includes("1970")) {
                this.cookies.delete(name);
            } else {
                this.cookies.set(name, val);
            }
        }
    }

    getCookieHeader() {
        return Array.from(this.cookies.entries())
            .map(([k, v]) => `${k}=${v}`)
            .join("; ");
    }

    async request(method, path, body = undefined, extraHeaders = {}) {
        const headers = {
            "Content-Type": "application/json",
            ...extraHeaders
        };

        const cookieHeader = this.getCookieHeader();
        if (cookieHeader) {
            headers.Cookie = cookieHeader;
        }

        const csrf = this.cookies.get("fm_csrf_token");
        if (csrf && !["GET", "HEAD", "OPTIONS"].includes(method)) {
            headers["X-CSRF-Token"] = csrf;
        }

        const res = await fetch(`${this.baseUrl}${path}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined
        });

        this.parseSetCookies(res.headers);
        const json = await res.json().catch(() => ({}));
        return { status: res.status, data: json, headers: res.headers };
    }
}

async function runTests() {
    await connectDatabase();
    const app = createApp();
    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const userA = new CookieJarClient(baseUrl);
    const userB = new CookieJarClient(baseUrl);

    const uniqueSuffix = Date.now();
    const emailA = `tester_a_${uniqueSuffix}@focusmantra.test`;
    const emailB = `tester_b_${uniqueSuffix}@focusmantra.test`;
    const passA = "FocusStrong123";
    const passA2 = "FocusNewPass456";

    try {
        console.log("1. Testing Health & Unauthorized Protection...");
        const health = await userA.request("GET", "/api/health");
        assert.strictEqual(health.status, 200);
        assert.strictEqual(health.data.success, true);

        const unauthTasks = await userA.request("GET", "/api/tasks");
        assert.strictEqual(unauthTasks.status, 401);

        console.log("2. Testing Registration, Duplicate Prevention & Login...");
        const regA = await userA.request("POST", "/api/auth/register", {
            name: "Alice Focus",
            email: emailA,
            password: passA,
            confirmPassword: passA
        });
        assert.strictEqual(regA.status, 201);
        assert.strictEqual(regA.data.success, true);
        assert.strictEqual(regA.data.data.user.password, undefined);

        const dupReg = await userA.request("POST", "/api/auth/register", {
            name: "Alice Dup",
            email: emailA,
            password: passA,
            confirmPassword: passA
        });
        assert.strictEqual(dupReg.status, 409);

        const badLogin = await userB.request("POST", "/api/auth/login", {
            email: emailA,
            password: "WrongPassword9"
        });
        assert.strictEqual(badLogin.status, 401);

        const regB = await userB.request("POST", "/api/auth/register", {
            name: "Bob Other",
            email: emailB,
            password: passA,
            confirmPassword: passA
        });
        assert.strictEqual(regB.status, 201);

        console.log("3. Testing Task CRUD & Ownership Isolation...");
        const createTask = await userA.request("POST", "/api/tasks", {
            title: "Build Phase 2 Backend",
            description: "Express + MongoDB Atlas",
            priority: "High",
            category: "Projects",
            dueDate: "2026-12-20",
            estimatedPomodoros: 3
        });
        assert.strictEqual(createTask.status, 201);
        const taskId = createTask.data.data.task.id;
        assert.ok(taskId);

        // User B must NOT be able to read or mutate User A's task
        const crossRead = await userB.request("GET", `/api/tasks/${taskId}`);
        assert.strictEqual(crossRead.status, 404);
        const crossDelete = await userB.request("DELETE", `/api/tasks/${taskId}`);
        assert.strictEqual(crossDelete.status, 404);

        const updateTask = await userA.request("PUT", `/api/tasks/${taskId}`, {
            title: "Build Phase 2 Backend v2",
            priority: "Medium"
        });
        assert.strictEqual(updateTask.status, 200);
        assert.strictEqual(updateTask.data.data.task.title, "Build Phase 2 Backend v2");

        console.log("4. Testing Pomodoro Sessions, Break Rules, Idempotency & Cross-User Protection...");
        const now = Date.now();
        const idemKey = `test_session_${uniqueSuffix}`;

        // Cross-user taskId must be rejected
        const crossSession = await userB.request("POST", "/api/sessions", {
            taskId,
            mode: "Pomodoro",
            duration: 1500,
            actualDuration: 1500,
            startTime: new Date(now - 1500000).toISOString(),
            endTime: new Date(now).toISOString(),
            status: "Completed",
            idempotencyKey: `cross_${uniqueSuffix}`
        });
        assert.strictEqual(crossSession.status, 404);

        // Completed Pomodoro increments task completedPomodoros & focusTime
        const pomoSession = await userA.request("POST", "/api/sessions", {
            taskId,
            mode: "Pomodoro",
            duration: 1500,
            actualDuration: 1500,
            startTime: new Date(now - 1500000).toISOString(),
            endTime: new Date(now).toISOString(),
            status: "Completed",
            idempotencyKey: idemKey
        });
        assert.strictEqual(pomoSession.status, 201);
        assert.strictEqual(pomoSession.data.data.task.completedPomodoros, 1);
        assert.strictEqual(pomoSession.data.data.task.focusTime, 1500);

        // Duplicate idempotencyKey must NOT double-increment
        const dupSession = await userA.request("POST", "/api/sessions", {
            taskId,
            mode: "Pomodoro",
            duration: 1500,
            actualDuration: 1500,
            startTime: new Date(now - 1500000).toISOString(),
            endTime: new Date(now).toISOString(),
            status: "Completed",
            idempotencyKey: idemKey
        });
        assert.strictEqual(dupSession.status, 200);
        assert.strictEqual(dupSession.data.data.duplicate, true);

        // Break session MUST NOT increment task completedPomodoros
        const breakSession = await userA.request("POST", "/api/sessions", {
            taskId,
            mode: "Short Break",
            duration: 300,
            actualDuration: 300,
            startTime: new Date(now - 300000).toISOString(),
            endTime: new Date(now).toISOString(),
            status: "Completed",
            idempotencyKey: `break_${uniqueSuffix}`
        });
        assert.strictEqual(breakSession.status, 201);

        // Interrupted Pomodoro MUST NOT increment task completedPomodoros
        const interruptedSession = await userA.request("POST", "/api/sessions", {
            taskId,
            mode: "Pomodoro",
            duration: 1500,
            actualDuration: 120,
            startTime: new Date(now - 120000).toISOString(),
            endTime: new Date(now).toISOString(),
            status: "Interrupted",
            idempotencyKey: `int_${uniqueSuffix}`
        });
        assert.strictEqual(interruptedSession.status, 201);

        const taskAfterSessions = await userA.request("GET", `/api/tasks/${taskId}`);
        assert.strictEqual(taskAfterSessions.data.data.task.completedPomodoros, 1);
        assert.strictEqual(taskAfterSessions.data.data.task.focusTime, 1500);

        console.log("5. Testing Task Status Toggle, Settings, Goals & Analytics Reports...");
        const completeTask = await userA.request("PATCH", `/api/tasks/${taskId}/status`, {
            status: "Completed"
        });
        assert.strictEqual(completeTask.status, 200);
        assert.strictEqual(completeTask.data.data.task.status, "Completed");

        const putSettings = await userA.request("PUT", "/api/settings", {
            pomodoroDuration: 30,
            shortBreakDuration: 6,
            autoStartBreak: true
        });
        assert.strictEqual(putSettings.status, 200);
        assert.strictEqual(putSettings.data.data.settings.pomodoroDuration, 30);

        const putGoals = await userA.request("PUT", "/api/goals", {
            dailyFocusTarget: 6,
            weeklyFocusTarget: 500
        });
        assert.strictEqual(putGoals.status, 200);
        assert.strictEqual(putGoals.data.data.goal.dailyFocusTarget, 6);

        const daily = await userA.request("GET", "/api/reports/daily");
        assert.strictEqual(daily.status, 200);
        assert.strictEqual(daily.data.data.completedFocusSessions, 1);
        assert.strictEqual(daily.data.data.completedTasks, 1);
        assert.strictEqual(daily.data.data.productivityPercentage, 100);

        const weekly = await userA.request("GET", "/api/reports/weekly");
        assert.strictEqual(weekly.status, 200);
        assert.strictEqual(weekly.data.data.dailyFocusDuration.length, 7);

        const monthly = await userA.request("GET", "/api/reports/monthly");
        assert.strictEqual(monthly.status, 200);
        assert.strictEqual(monthly.data.data.totalCompletedSessions, 1);

        console.log("6. Testing LocalStorage Migration Deduplication...");
        const migrationPayload = {
            tasks: [
                {
                    id: "local_t_1",
                    title: "Migrated Task",
                    priority: "high",
                    category: "Study",
                    estimatedPomodoros: 2,
                    completedPomodoros: 1,
                    focusTimeSeconds: 1500,
                    completed: false
                }
            ],
            sessions: [
                {
                    id: "local_s_1",
                    mode: "pomodoro",
                    durationSeconds: 1500,
                    taskId: "local_t_1",
                    taskTitle: "Migrated Task",
                    completedAt: new Date(now - 3600000).toISOString()
                }
            ]
        };

        const mig1 = await userA.request("POST", "/api/migration/local-import", migrationPayload);
        assert.strictEqual(mig1.status, 200);
        assert.strictEqual(mig1.data.data.importedTasks, 1);
        assert.strictEqual(mig1.data.data.importedSessions, 1);

        // Second import skips duplicates cleanly
        const mig2 = await userA.request("POST", "/api/migration/local-import", migrationPayload);
        assert.strictEqual(mig2.status, 200);
        assert.strictEqual(mig2.data.data.importedTasks, 0);
        assert.strictEqual(mig2.data.data.skippedTasks, 1);

        console.log("7. Testing Focus Environment APIs (Sounds, Preferences, Favorites, Presets & Ownership)...");
        // Public sound catalog works without auth
        const publicClient = new CookieJarClient(baseUrl);
        const soundsRes = await publicClient.request("GET", "/api/focus/sounds");
        assert.strictEqual(soundsRes.status, 200);
        assert.strictEqual(soundsRes.data.data.sounds.length, 15);
        assert.ok(soundsRes.data.data.builtinPresets.some((p) => p.name === "Rainy Study Session"));

        // Protected preferences reject unauthenticated calls
        const unauthPrefs = await publicClient.request("GET", "/api/focus/preferences");
        assert.strictEqual(unauthPrefs.status, 401);

        // Update & verify preferences for User A
        const putPrefs = await userA.request("PUT", "/api/focus/preferences", {
            selectedTheme: "ocean",
            colorMode: "dark",
            masterVolume: 65,
            autoPlay: true,
            pauseDuringBreak: true,
            resumeAfterBreak: true,
            animationsEnabled: true,
            particlesEnabled: false,
            clockEnabled: true
        });
        assert.strictEqual(putPrefs.status, 200);
        assert.strictEqual(putPrefs.data.data.preferences.selectedTheme, "ocean");
        assert.strictEqual(putPrefs.data.data.preferences.masterVolume, 65);
        assert.strictEqual(putPrefs.data.data.preferences.particlesEnabled, false);

        // Favorites validation & persistence
        const badFav = await userA.request("PUT", "/api/focus/favorites", {
            favorites: ["nonexistent-sound-id"]
        });
        assert.strictEqual(badFav.status, 400);

        const goodFav = await userA.request("PUT", "/api/focus/favorites", {
            favorites: ["rain", "fireplace", "soft-piano"]
        });
        assert.strictEqual(goodFav.status, 200);
        assert.strictEqual(goodFav.data.data.favorites.length, 3);

        // Sound Preset CRUD & cross-user ownership isolation
        const createPreset = await userA.request("POST", "/api/focus/presets", {
            name: "Rainy Study Custom",
            description: "Custom focus mix",
            sounds: [
                { soundId: "rain", volume: 60 },
                { soundId: "thunderstorm", volume: 20 },
                { soundId: "fireplace", volume: 40 }
            ]
        });
        assert.strictEqual(createPreset.status, 201);
        const presetId = createPreset.data.data.preset.id;
        assert.ok(presetId);

        // User B cannot modify or delete User A's preset
        const crossPresetUpdate = await userB.request("PUT", `/api/focus/presets/${presetId}`, {
            name: "Hijacked Preset"
        });
        assert.strictEqual(crossPresetUpdate.status, 404);
        const crossPresetDelete = await userB.request("DELETE", `/api/focus/presets/${presetId}`);
        assert.strictEqual(crossPresetDelete.status, 404);

        const updatePreset = await userA.request("PUT", `/api/focus/presets/${presetId}`, {
            name: "Rainy Study Custom v2"
        });
        assert.strictEqual(updatePreset.status, 200);
        assert.strictEqual(updatePreset.data.data.preset.name, "Rainy Study Custom v2");

        const listPresets = await userA.request("GET", "/api/focus/presets");
        assert.strictEqual(listPresets.status, 200);
        assert.ok(listPresets.data.data.presets.some((p) => p.id === presetId));

        const delPreset = await userA.request("DELETE", `/api/focus/presets/${presetId}`);
        assert.strictEqual(delPreset.status, 200);

        console.log("8. Testing Password Reset & Account Cleanup...");
        const forgot = await userA.request("POST", "/api/auth/forgot-password", { email: emailA });
        assert.strictEqual(forgot.status, 200);
        const resetToken = forgot.data.data.devResetToken;
        assert.ok(resetToken);

        const reset = await userA.request("POST", "/api/auth/reset-password", {
            token: resetToken,
            password: passA2,
            confirmPassword: passA2
        });
        assert.strictEqual(reset.status, 200);

        // Single-use token must fail if reused
        const resetReuse = await userA.request("POST", "/api/auth/reset-password", {
            token: resetToken,
            password: passA2
        });
        assert.strictEqual(resetReuse.status, 400);

        // Login with new password & delete both test accounts cleanly
        const loginNew = await userA.request("POST", "/api/auth/login", {
            email: emailA,
            password: passA2
        });
        assert.strictEqual(loginNew.status, 200);

        const delA = await userA.request("DELETE", "/api/auth/account", { password: passA2 });
        assert.strictEqual(delA.status, 200);
        const delB = await userB.request("DELETE", "/api/auth/account", { password: passA });
        assert.strictEqual(delB.status, 200);

        console.log("\nALL FOCUSMANTRA PHASE 2 API TESTS PASSED!");
    } finally {
        server.close();
        await disconnectDatabase();
    }
}

runTests().catch((err) => {
    console.error("TEST FAILED:", err);
    process.exit(1);
});
