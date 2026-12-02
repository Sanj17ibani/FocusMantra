/**
 * FocusMantra Safe LocalStorage -> Cloud Migration Module (Phase 2)
 * Never deletes local data silently; verifies server import before marking complete.
 */

(function initFocusMantraMigration(global) {
    "use strict";

    const LOCAL_KEYS = {
        TASKS: "focusmantra_v1_tasks",
        SESSIONS: "focusmantra_v1_sessions",
        SETTINGS: "focusmantra_v1_settings",
        MIGRATED_USERS: "focusmantra_v2_migrated_users"
    };

    function safeRead(key, fallback) {
        try {
            const raw = window.localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed !== null && parsed !== undefined ? parsed : fallback;
        } catch (_err) {
            return fallback;
        }
    }

    function safeWrite(key, value) {
        try {
            window.localStorage.setItem(key, JSON.stringify(value));
        } catch (_err) {
            // Ignore storage write errors
        }
    }

    function getLocalSnapshot() {
        const rawTasks = safeRead(LOCAL_KEYS.TASKS, []);
        const rawSessions = safeRead(LOCAL_KEYS.SESSIONS, []);
        const rawSettings = safeRead(LOCAL_KEYS.SETTINGS, null);

        const validTasks = Array.isArray(rawTasks)
            ? rawTasks.filter((t) => t && typeof t === "object" && typeof t.title === "string" && t.title.trim())
            : [];

        const validSessions = Array.isArray(rawSessions)
            ? rawSessions.filter(
                  (s) =>
                      s &&
                      typeof s === "object" &&
                      Number(s.durationSeconds ?? s.duration) >= 60 &&
                      !Number.isNaN(Date.parse(s.completedAt || s.endTime))
              )
            : [];

        return {
            tasks: validTasks,
            sessions: validSessions,
            settings: rawSettings && typeof rawSettings === "object" ? rawSettings : null
        };
    }

    function hasMigratedLocallyForUser(userId) {
        const map = safeRead(LOCAL_KEYS.MIGRATED_USERS, {});
        return Boolean(map && map[userId]);
    }

    function markMigratedLocallyForUser(userId) {
        const map = safeRead(LOCAL_KEYS.MIGRATED_USERS, {});
        map[userId] = new Date().toISOString();
        safeWrite(LOCAL_KEYS.MIGRATED_USERS, map);
    }

    function shouldPromptMigration(user) {
        if (!user || !user.id) return false;
        if (user.localMigrationCompletedAt) return false;
        if (hasMigratedLocallyForUser(user.id)) return false;

        const snapshot = getLocalSnapshot();
        return snapshot.tasks.length > 0 || snapshot.sessions.length > 0;
    }

    async function runImport(user) {
        const snapshot = getLocalSnapshot();
        const response = await global.FocusMantraAPI.migration.importLocal(snapshot);

        // Only mark migration complete after verified server response
        if (response && response.success) {
            markMigratedLocallyForUser(user.id);
        }
        return response;
    }

    function clearOriginalLocalData() {
        try {
            window.localStorage.removeItem(LOCAL_KEYS.TASKS);
            window.localStorage.removeItem(LOCAL_KEYS.SESSIONS);
        } catch (_err) {
            // Ignore
        }
    }

    global.FocusMantraMigration = {
        getLocalSnapshot,
        shouldPromptMigration,
        runImport,
        clearOriginalLocalData
    };
})(window);
