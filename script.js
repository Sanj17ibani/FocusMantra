/**
 * FocusMantra - Phase 1 Core Productivity Application
 * Modules:
 *  1. Constants & Defaults
 *  2. Utilities (Date, Time Formatting, Validation, Sanitization)
 *  3. StorageManager (Safe JSON localStorage Persistence)
 *  4. AudioManager (Web Audio API Completion Chimes)
 *  5. NotificationManager (Graceful Browser Notifications)
 *  6. BackgroundEffects (Preserved Spheres, Particles & Celebration)
 *  7. State & Settings Management
 *  8. Timer Engine (Date.now() Accurate Countdown, Modes, Cycle, Persistence)
 *  9. Task Management (Full CRUD, Filters, Search, Sorting, Selection)
 * 10. Statistics & Report Module
 * 11. UI Rendering, Modals, Dropdowns, Keyboard Shortcuts & Initialization
 */

(function FocusMantraApp() {
    "use strict";

    /* =========================================================================
       1. CONSTANTS & DEFAULTS
    ========================================================================= */

    const STORAGE_KEYS = {
        TASKS: "focusmantra_v1_tasks",
        SESSIONS: "focusmantra_v1_sessions",
        SETTINGS: "focusmantra_v1_settings",
        TIMER_STATE: "focusmantra_v1_timer_state",
        UI_STATE: "focusmantra_v1_ui_state"
    };

    const MODES = {
        POMODORO: "pomodoro",
        SHORT_BREAK: "shortBreak",
        LONG_BREAK: "longBreak"
    };

    const MODE_LABELS = {
        [MODES.POMODORO]: "Pomodoro",
        [MODES.SHORT_BREAK]: "Short Break",
        [MODES.LONG_BREAK]: "Long Break"
    };

    const DEFAULT_SETTINGS = {
        pomodoro: 25,
        shortBreak: 5,
        longBreak: 15,
        longBreakInterval: 4,
        dailyFocusGoal: 8,
        autoStartBreaks: false,
        autoStartPomodoros: false,
        soundEnabled: true,
        soundVolume: 70,
        notificationsEnabled: false
    };

    const LIMITS = {
        pomodoro: { min: 1, max: 180 },
        shortBreak: { min: 1, max: 60 },
        longBreak: { min: 1, max: 90 },
        longBreakInterval: { min: 1, max: 12 },
        dailyFocusGoal: { min: 0, max: 24 },
        estimatedPomodoros: { min: 1, max: 99 }
    };

    const VALID_PRIORITIES = ["low", "medium", "high"];
    const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };
    const VALID_CATEGORIES = ["Study", "Work", "Personal", "Projects", "Other"];

    const CIRCLE_RADIUS = 145;
    const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;
    const BASE_PAGE_TITLE = "FocusMantra - Pomodoro Timer";
    const MAX_STALE_COMPLETE_MS = 12 * 60 * 60 * 1000; // 12 hours

    /* =========================================================================
       2. UTILITIES
    ========================================================================= */

    function generateId(prefix) {
        return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }

    function clampNumber(value, min, max, fallback) {
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) {
            return fallback;
        }
        return Math.min(max, Math.max(min, Math.round(parsed)));
    }

    /**
     * Returns local calendar date key as YYYY-MM-DD so daily stats match user's timezone.
     */
    function getDateKey(dateInput = new Date()) {
        const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
        if (Number.isNaN(d.getTime())) {
            return getDateKey(new Date());
        }
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    /**
     * Formats seconds as "Xh YYm" (e.g., 0h 00m, 0h 25m, 2h 15m, 5h 00m).
     */
    function formatFocusTime(totalSeconds) {
        const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
        const totalMinutes = Math.floor(safeSeconds / 60);
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return `${hours}h ${String(minutes).padStart(2, "0")}m`;
    }

    /**
     * Validates strict YYYY-MM-DD calendar date strings (rejects e.g. 2026-02-30).
     */
    function isValidDateString(dateStr) {
        if (!dateStr) return true; // optional field
        if (typeof dateStr !== "string") return false;
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
        if (!match) return false;
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        if (year < 2000 || year > 2100) return false;
        const date = new Date(year, month - 1, day);
        return (
            date.getFullYear() === year &&
            date.getMonth() === month - 1 &&
            date.getDate() === day
        );
    }

    function formatFriendlyDate(dateStr) {
        if (!dateStr || !isValidDateString(dateStr)) return "";
        const [y, m, d] = dateStr.split("-").map(Number);
        const date = new Date(y, m - 1, d);
        return date.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: y !== new Date().getFullYear() ? "numeric" : undefined
        });
    }

    function isOverdue(dueDateStr, isCompleted) {
        if (!dueDateStr || isCompleted || !isValidDateString(dueDateStr)) {
            return false;
        }
        return dueDateStr < getDateKey(new Date());
    }

    function formatTimestamp(isoString) {
        const d = new Date(isoString);
        if (Number.isNaN(d.getTime())) return "";
        return d.toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    /* =========================================================================
       3. LOCAL STORAGE MANAGEMENT (SAFE JSON READ/WRITE)
    ========================================================================= */

    const StorageManager = {
        read(key, fallback) {
            try {
                const raw = window.localStorage.getItem(key);
                if (raw === null || raw === undefined || raw === "") {
                    return fallback;
                }
                const parsed = JSON.parse(raw);
                return parsed !== null && parsed !== undefined ? parsed : fallback;
            } catch (err) {
                console.warn(`[FocusMantra] Corrupted or inaccessible storage for "${key}". Using defaults.`, err);
                return fallback;
            }
        },

        write(key, value) {
            try {
                window.localStorage.setItem(key, JSON.stringify(value));
                return true;
            } catch (err) {
                console.warn(`[FocusMantra] Failed to persist "${key}".`, err);
                return false;
            }
        },

        remove(key) {
            try {
                window.localStorage.removeItem(key);
            } catch (err) {
                console.warn(`[FocusMantra] Failed to remove "${key}".`, err);
            }
        }
    };

    function sanitizeSettings(raw) {
        const src = raw && typeof raw === "object" ? raw : {};
        return {
            pomodoro: clampNumber(src.pomodoro, LIMITS.pomodoro.min, LIMITS.pomodoro.max, DEFAULT_SETTINGS.pomodoro),
            shortBreak: clampNumber(src.shortBreak, LIMITS.shortBreak.min, LIMITS.shortBreak.max, DEFAULT_SETTINGS.shortBreak),
            longBreak: clampNumber(src.longBreak, LIMITS.longBreak.min, LIMITS.longBreak.max, DEFAULT_SETTINGS.longBreak),
            longBreakInterval: clampNumber(
                src.longBreakInterval,
                LIMITS.longBreakInterval.min,
                LIMITS.longBreakInterval.max,
                DEFAULT_SETTINGS.longBreakInterval
            ),
            dailyFocusGoal: clampNumber(
                src.dailyFocusGoal,
                LIMITS.dailyFocusGoal.min,
                LIMITS.dailyFocusGoal.max,
                DEFAULT_SETTINGS.dailyFocusGoal
            ),
            autoStartBreaks: Boolean(src.autoStartBreaks),
            autoStartPomodoros: Boolean(src.autoStartPomodoros),
            soundEnabled: src.soundEnabled === undefined ? DEFAULT_SETTINGS.soundEnabled : Boolean(src.soundEnabled),
            soundVolume: clampNumber(src.soundVolume, 0, 100, DEFAULT_SETTINGS.soundVolume),
            notificationsEnabled: Boolean(src.notificationsEnabled)
        };
    }

    function sanitizeTask(raw) {
        if (!raw || typeof raw !== "object") return null;
        const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 120) : "";
        if (!title) return null;

        const priority = VALID_PRIORITIES.includes(raw.priority) ? raw.priority : "medium";
        const category = VALID_CATEGORIES.includes(raw.category) ? raw.category : "Other";
        const dueDate = typeof raw.dueDate === "string" && isValidDateString(raw.dueDate) ? raw.dueDate.trim() : "";

        return {
            id: typeof raw.id === "string" && raw.id ? raw.id : generateId("task"),
            title,
            description: typeof raw.description === "string" ? raw.description.trim().slice(0, 400) : "",
            priority,
            category,
            dueDate,
            estimatedPomodoros: clampNumber(
                raw.estimatedPomodoros,
                LIMITS.estimatedPomodoros.min,
                LIMITS.estimatedPomodoros.max,
                1
            ),
            completedPomodoros: Math.max(0, Math.floor(Number(raw.completedPomodoros) || 0)),
            focusTimeSeconds: Math.max(0, Math.floor(Number(raw.focusTimeSeconds) || 0)),
            completed: Boolean(raw.completed),
            createdAt: typeof raw.createdAt === "string" && !Number.isNaN(Date.parse(raw.createdAt))
                ? raw.createdAt
                : new Date().toISOString(),
            completedAt: typeof raw.completedAt === "string" && !Number.isNaN(Date.parse(raw.completedAt))
                ? raw.completedAt
                : null
        };
    }

    function sanitizeTasksList(raw) {
        if (!Array.isArray(raw)) return [];
        const seen = new Set();
        const result = [];
        for (const item of raw) {
            const clean = sanitizeTask(item);
            if (clean && !seen.has(clean.id)) {
                seen.add(clean.id);
                result.push(clean);
            }
        }
        return result;
    }

    function sanitizeSessionRecord(raw) {
        if (!raw || typeof raw !== "object") return null;
        const durationSeconds = Math.max(1, Math.floor(Number(raw.durationSeconds) || 0));
        const completedAt = typeof raw.completedAt === "string" && !Number.isNaN(Date.parse(raw.completedAt))
            ? raw.completedAt
            : new Date().toISOString();
        const mode = Object.values(MODES).includes(raw.mode) ? raw.mode : MODES.POMODORO;

        return {
            id: typeof raw.id === "string" && raw.id ? raw.id : generateId("session"),
            mode,
            durationSeconds,
            taskId: typeof raw.taskId === "string" ? raw.taskId : null,
            taskTitle: typeof raw.taskTitle === "string" ? raw.taskTitle.slice(0, 120) : null,
            completedAt,
            dateKey: typeof raw.dateKey === "string" && isValidDateString(raw.dateKey)
                ? raw.dateKey
                : getDateKey(new Date(completedAt))
        };
    }

    function sanitizeSessionsList(raw) {
        if (!Array.isArray(raw)) return [];
        const seen = new Set();
        const result = [];
        for (const item of raw) {
            const clean = sanitizeSessionRecord(item);
            if (clean && !seen.has(clean.id)) {
                seen.add(clean.id);
                result.push(clean);
            }
        }
        return result;
    }

    /* =========================================================================
       4. AUDIO MANAGER (WEB AUDIO API SYNTHESIZED CHIMES)
    ========================================================================= */

    const AudioManager = {
        context: null,

        ensureContext() {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            if (!this.context) {
                this.context = new AudioCtx();
            }
            if (this.context.state === "suspended") {
                this.context.resume().catch(() => {});
            }
            return this.context;
        },

        /**
         * Plays a soft melodic chime without external audio file dependencies.
         */
        playChime(type = "focus", volumePercent = 70) {
            const volume = Math.max(0, Math.min(1, volumePercent / 100));
            if (volume <= 0) return;

            try {
                const ctx = this.ensureContext();
                if (!ctx) return;

                const now = ctx.currentTime;
                const notes = type === "break"
                    ? [523.25, 659.25, 783.99] // C5, E5, G5 (energizing break end)
                    : [587.33, 739.99, 880.0, 1174.66]; // D5, F#5, A5, D6 (rewarding focus complete)

                notes.forEach((freq, idx) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();

                    osc.type = "sine";
                    osc.frequency.setValueAtTime(freq, now + idx * 0.14);

                    const startTime = now + idx * 0.14;
                    const peakGain = 0.18 * volume;

                    gain.gain.setValueAtTime(0.0001, startTime);
                    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), startTime + 0.03);
                    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.55);

                    osc.connect(gain);
                    gain.connect(ctx.destination);

                    osc.start(startTime);
                    osc.stop(startTime + 0.6);
                });
            } catch (err) {
                console.warn("[FocusMantra] Audio playback unavailable.", err);
            }
        }
    };

    /* =========================================================================
       5. BROWSER NOTIFICATION MANAGER
    ========================================================================= */

    const NotificationManager = {
        isSupported() {
            return typeof window !== "undefined" && "Notification" in window;
        },

        getPermission() {
            if (!this.isSupported()) return "unsupported";
            return window.Notification.permission;
        },

        async requestPermission() {
            if (!this.isSupported()) {
                return "unsupported";
            }
            try {
                return await window.Notification.requestPermission();
            } catch (err) {
                console.warn("[FocusMantra] Notification permission request failed.", err);
                return this.getPermission();
            }
        },

        send(title, body) {
            if (!appState.settings.notificationsEnabled) return;
            if (!this.isSupported()) return;
            if (window.Notification.permission !== "granted") return;

            try {
                const notification = new window.Notification(title, {
                    body,
                    silent: false
                });
                notification.onclick = () => {
                    window.focus();
                    notification.close();
                };
            } catch (err) {
                console.warn("[FocusMantra] Failed to dispatch browser notification.", err);
            }
        }
    };

    /* =========================================================================
       6. DOM ELEMENT REFERENCES
    ========================================================================= */

    const DOM = {
        // Timer elements
        minutesDisplay: document.getElementById("minutes"),
        secondsDisplay: document.getElementById("seconds"),
        startBtn: document.getElementById("startBtn"),
        resetBtn: document.getElementById("resetBtn"),
        skipBtn: document.getElementById("skipBtn"),
        progress: document.getElementById("progress"),
        modeButtons: document.querySelectorAll(".mode"),
        pomodoroBtn: document.getElementById("pomodoroBtn"),
        shortBtn: document.getElementById("shortBtn"),
        longBtn: document.getElementById("longBtn"),
        taskNumber: document.getElementById("taskNumber"),
        cycleDots: document.getElementById("cycleDots"),
        focusStatusText: document.getElementById("focusStatusText"),
        activeTaskPill: document.getElementById("activeTaskPill"),
        activeTaskName: document.getElementById("activeTaskName"),
        clearActiveTaskBtn: document.getElementById("clearActiveTaskBtn"),

        // Statistics elements
        sessionStat: document.getElementById("sessionStat"),
        focusTime: document.getElementById("focusTime"),
        productivity: document.getElementById("productivity"),
        dailyGoalCard: document.getElementById("dailyGoalCard"),
        dailyGoalText: document.getElementById("dailyGoalText"),
        dailyGoalFill: document.getElementById("dailyGoalFill"),

        // Task section elements
        addTaskBtn: document.getElementById("addTask"),
        taskList: document.getElementById("taskList"),
        taskSummaryBadge: document.getElementById("taskSummaryBadge"),
        taskSearchInput: document.getElementById("taskSearchInput"),
        filterPills: document.querySelectorAll(".filter-pill"),
        countAll: document.getElementById("countAll"),
        countPending: document.getElementById("countPending"),
        countCompleted: document.getElementById("countCompleted"),
        taskSortSelect: document.getElementById("taskSortSelect"),
        taskMenuBtn: document.getElementById("taskMenuBtn"),
        taskDropdown: document.getElementById("taskDropdown"),
        clearActiveTaskMenuBtn: document.getElementById("clearActiveTaskMenuBtn"),
        clearCompletedTasksBtn: document.getElementById("clearCompletedTasksBtn"),
        clearAllTasksBtn: document.getElementById("clearAllTasksBtn"),

        // Header nav & dropdown
        reportBtn: document.getElementById("reportBtn"),
        settingsBtn: document.getElementById("settingsBtn"),
        signInBtn: document.getElementById("signInBtn"),
        headerMenuBtn: document.getElementById("headerMenuBtn"),
        headerDropdown: document.getElementById("headerDropdown"),
        menuReportBtn: document.getElementById("menuReportBtn"),
        menuSettingsBtn: document.getElementById("menuSettingsBtn"),
        menuShortcutsBtn: document.getElementById("menuShortcutsBtn"),

        // Completion popup
        completion: document.getElementById("completion"),
        completionIcon: document.getElementById("completionIcon"),
        completionTitle: document.getElementById("completionTitle"),
        completionMessage: document.getElementById("completionMessage"),
        completionSubMessage: document.getElementById("completionSubMessage"),
        closeCompletion: document.getElementById("closeCompletion"),

        // Task Modal
        taskModal: document.getElementById("taskModal"),
        taskModalTitle: document.getElementById("taskModalTitle"),
        taskForm: document.getElementById("taskForm"),
        taskIdInput: document.getElementById("taskIdInput"),
        taskTitleInput: document.getElementById("taskTitleInput"),
        taskDescInput: document.getElementById("taskDescInput"),
        taskPriorityInput: document.getElementById("taskPriorityInput"),
        taskCategoryInput: document.getElementById("taskCategoryInput"),
        taskDueDateInput: document.getElementById("taskDueDateInput"),
        taskEstPomodorosInput: document.getElementById("taskEstPomodorosInput"),
        taskTitleError: document.getElementById("taskTitleError"),
        taskDueDateError: document.getElementById("taskDueDateError"),
        taskEstError: document.getElementById("taskEstError"),
        saveTaskBtn: document.getElementById("saveTaskBtn"),

        // Settings Modal
        settingsModal: document.getElementById("settingsModal"),
        settingsForm: document.getElementById("settingsForm"),
        settingPomodoro: document.getElementById("settingPomodoro"),
        settingShortBreak: document.getElementById("settingShortBreak"),
        settingLongBreak: document.getElementById("settingLongBreak"),
        settingLongBreakInterval: document.getElementById("settingLongBreakInterval"),
        settingDailyGoal: document.getElementById("settingDailyGoal"),
        settingAutoStartBreaks: document.getElementById("settingAutoStartBreaks"),
        settingAutoStartPomodoros: document.getElementById("settingAutoStartPomodoros"),
        settingSoundEnabled: document.getElementById("settingSoundEnabled"),
        settingSoundVolume: document.getElementById("settingSoundVolume"),
        settingNotificationsEnabled: document.getElementById("settingNotificationsEnabled"),
        notificationStatusText: document.getElementById("notificationStatusText"),
        requestNotificationBtn: document.getElementById("requestNotificationBtn"),
        testSoundBtn: document.getElementById("testSoundBtn"),
        resetSettingsBtn: document.getElementById("resetSettingsBtn"),
        settingsDurationError: document.getElementById("settingsDurationError"),
        settingsCycleError: document.getElementById("settingsCycleError"),

        // Report Modal
        reportModal: document.getElementById("reportModal"),
        reportTodaySessions: document.getElementById("reportTodaySessions"),
        reportTodayFocusTime: document.getElementById("reportTodayFocusTime"),
        reportTotalSessions: document.getElementById("reportTotalSessions"),
        reportTaskCompletion: document.getElementById("reportTaskCompletion"),
        sessionHistoryList: document.getElementById("sessionHistoryList"),
        clearHistoryBtn: document.getElementById("clearHistoryBtn"),

        // Info Modal & Toast
        infoModal: document.getElementById("infoModal"),
        infoModalTitle: document.getElementById("infoModalTitle"),
        infoModalBody: document.getElementById("infoModalBody"),
        toastContainer: document.getElementById("toastContainer"),

        // Background
        spheres: document.querySelectorAll(".gradient-sphere"),
        particlesContainer: document.getElementById("particles-container")
    };

    /* =========================================================================
       7. APPLICATION STATE
    ========================================================================= */

    const appState = {
        settings: sanitizeSettings(StorageManager.read(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS)),
        tasks: sanitizeTasksList(StorageManager.read(STORAGE_KEYS.TASKS, [])),
        sessions: sanitizeSessionsList(StorageManager.read(STORAGE_KEYS.SESSIONS, [])),
        ui: {
            activeTaskId: null,
            filter: "all",
            search: "",
            sort: "newest",
            lastGoalNotifiedDate: null
        },
        timer: {
            mode: MODES.POMODORO,
            status: "idle", // "idle" | "running" | "paused"
            totalMs: 25 * 60 * 1000,
            remainingMs: 25 * 60 * 1000,
            endTimestamp: null,
            sessionStartedAt: null,
            cycleCount: 0,
            intervalId: null,
            isCompleting: false
        },
        isSubmittingTask: false
    };

    // Hydrate persisted UI state safely
    (function hydrateUiState() {
        const savedUi = StorageManager.read(STORAGE_KEYS.UI_STATE, {});
        if (savedUi && typeof savedUi === "object") {
            if (typeof savedUi.activeTaskId === "string" && appState.tasks.some(t => t.id === savedUi.activeTaskId)) {
                appState.ui.activeTaskId = savedUi.activeTaskId;
            }
            if (["all", "pending", "completed"].includes(savedUi.filter)) {
                appState.ui.filter = savedUi.filter;
            }
            if (["newest", "priority-desc", "priority-asc", "due-asc"].includes(savedUi.sort)) {
                appState.ui.sort = savedUi.sort;
            }
            if (typeof savedUi.lastGoalNotifiedDate === "string") {
                appState.ui.lastGoalNotifiedDate = savedUi.lastGoalNotifiedDate;
            }
        }
    })();

    function saveTasks() {
        StorageManager.write(STORAGE_KEYS.TASKS, appState.tasks);
    }

    function saveSessions() {
        StorageManager.write(STORAGE_KEYS.SESSIONS, appState.sessions);
    }

    function saveSettings() {
        StorageManager.write(STORAGE_KEYS.SETTINGS, appState.settings);
    }

    function saveUiState() {
        StorageManager.write(STORAGE_KEYS.UI_STATE, {
            activeTaskId: appState.ui.activeTaskId,
            filter: appState.ui.filter,
            sort: appState.ui.sort,
            lastGoalNotifiedDate: appState.ui.lastGoalNotifiedDate
        });
    }

    function saveTimerState() {
        const t = appState.timer;
        StorageManager.write(STORAGE_KEYS.TIMER_STATE, {
            mode: t.mode,
            status: t.status,
            totalMs: t.totalMs,
            remainingMs: t.remainingMs,
            endTimestamp: t.endTimestamp,
            sessionStartedAt: t.sessionStartedAt,
            cycleCount: t.cycleCount
        });
    }

    /* =========================================================================
       8. TIMER MANAGEMENT & SESSION ENGINE
    ========================================================================= */

    function getModeDurationMs(mode) {
        const s = appState.settings;
        if (mode === MODES.SHORT_BREAK) return s.shortBreak * 60 * 1000;
        if (mode === MODES.LONG_BREAK) return s.longBreak * 60 * 1000;
        return s.pomodoro * 60 * 1000;
    }

    function syncModeButtonDurations() {
        if (DOM.pomodoroBtn) DOM.pomodoroBtn.dataset.time = String(appState.settings.pomodoro * 60);
        if (DOM.shortBtn) DOM.shortBtn.dataset.time = String(appState.settings.shortBreak * 60);
        if (DOM.longBtn) DOM.longBtn.dataset.time = String(appState.settings.longBreak * 60);
    }

    function clearTimerInterval() {
        if (appState.timer.intervalId !== null) {
            clearInterval(appState.timer.intervalId);
            appState.timer.intervalId = null;
        }
    }

    /**
     * Updates the circular SVG progress ring smoothly, with optional instant reset
     * to prevent visual jumping when resetting or switching modes.
     */
    function updateProgressRing(instant = false) {
        const t = appState.timer;
        const safeTotal = Math.max(1000, t.totalMs);
        const fractionRemaining = Math.max(0, Math.min(1, t.remainingMs / safeTotal));
        const offset = CIRCLE_CIRCUMFERENCE * (1 - fractionRemaining);

        if (instant) {
            DOM.progress.classList.add("no-transition");
            DOM.progress.style.strokeDashoffset = String(offset);
            // Force reflow so transition disabling applies strictly to this frame
            DOM.progress.getBoundingClientRect();
            DOM.progress.classList.remove("no-transition");
        } else {
            DOM.progress.style.strokeDashoffset = String(offset);
        }
    }

    function updateStartButtonUI() {
        const status = appState.timer.status;
        if (status === "running") {
            DOM.startBtn.innerHTML = "<span>⏸</span> PAUSE";
            DOM.startBtn.setAttribute("aria-label", "Pause timer");
        } else if (status === "paused") {
            DOM.startBtn.innerHTML = "<span>▶</span> RESUME";
            DOM.startBtn.setAttribute("aria-label", "Resume timer");
        } else {
            DOM.startBtn.innerHTML = "<span>▶</span> START";
            DOM.startBtn.setAttribute("aria-label", "Start timer");
        }
    }

    function updateModeButtonsUI() {
        const activeMode = appState.timer.mode;
        DOM.modeButtons.forEach((btn) => {
            const isMatch = btn.dataset.mode === activeMode;
            btn.classList.toggle("active", isMatch);
            btn.setAttribute("aria-selected", isMatch ? "true" : "false");
        });
    }

    function updateFocusMessageUI() {
        const todayCount = getTodayFocusSessions().length;
        DOM.taskNumber.textContent = String(todayCount + 1);

        // Render cycle progress dots
        const interval = appState.settings.longBreakInterval;
        const filled = Math.min(interval, appState.timer.cycleCount);
        DOM.cycleDots.innerHTML = "";
        for (let i = 0; i < interval; i++) {
            const dot = document.createElement("span");
            dot.className = `cycle-dot${i < filled ? " completed" : ""}`;
            DOM.cycleDots.appendChild(dot);
        }
        DOM.cycleDots.title = `Cycle progress: ${filled} of ${interval} Pomodoros before Long Break`;

        // Mode-appropriate status text
        const activeTask = getActiveTask();
        if (appState.timer.mode === MODES.POMODORO) {
            DOM.focusStatusText.textContent = activeTask
                ? "Stay locked in on your task!"
                : "Time to focus!";
        } else if (appState.timer.mode === MODES.SHORT_BREAK) {
            DOM.focusStatusText.textContent = "Time for a short break!";
        } else {
            DOM.focusStatusText.textContent = "Enjoy your long break!";
        }

        // Active task banner
        if (activeTask) {
            DOM.activeTaskName.textContent = activeTask.title;
            DOM.activeTaskPill.classList.remove("hidden");
        } else {
            DOM.activeTaskName.textContent = "";
            DOM.activeTaskPill.classList.add("hidden");
        }
    }

    function updateTimerDisplay(instantRing = false) {
        const t = appState.timer;
        const maxSeconds = Math.round(t.totalMs / 1000);
        const remainingSeconds = Math.max(0, Math.min(maxSeconds, Math.ceil(t.remainingMs / 1000)));
        const minutes = Math.floor(remainingSeconds / 60);
        const seconds = remainingSeconds % 60;

        const minStr = String(minutes).padStart(2, "0");
        const secStr = String(seconds).padStart(2, "0");

        DOM.minutesDisplay.textContent = minStr;
        DOM.secondsDisplay.textContent = secStr;

        updateProgressRing(instantRing);
        updateStartButtonUI();

        if (t.status === "running" || t.status === "paused") {
            const prefix = t.status === "paused" ? "Paused • " : "";
            document.title = `${prefix}${minStr}:${secStr} • ${MODE_LABELS[t.mode]} - FocusMantra`;
        } else {
            document.title = BASE_PAGE_TITLE;
        }
    }

    /**
     * Switches timer mode cleanly: stops active interval, resets remaining time,
     * updates UI and progress ring without visual jumping.
     */
    function switchMode(newMode, options = {}) {
        const { autoStart = false, persist = true } = options;
        if (!Object.values(MODES).includes(newMode)) return;

        clearTimerInterval();

        const durationMs = getModeDurationMs(newMode);
        appState.timer.mode = newMode;
        appState.timer.status = "idle";
        appState.timer.totalMs = durationMs;
        appState.timer.remainingMs = durationMs;
        appState.timer.endTimestamp = null;
        appState.timer.sessionStartedAt = null;
        appState.timer.isCompleting = false;

        updateModeButtonsUI();
        updateFocusMessageUI();
        updateTimerDisplay(true);

        if (persist) {
            saveTimerState();
        }

        if (autoStart) {
            startTimer();
        }
    }

    /**
     * Core tick driven by Date.now() to prevent interval drift and handle tab throttling.
     */
    function tickTimer() {
        const t = appState.timer;
        if (t.status !== "running" || t.endTimestamp === null) {
            clearTimerInterval();
            return;
        }

        const now = Date.now();
        const remaining = t.endTimestamp - now;

        if (remaining <= 0) {
            t.remainingMs = 0;
            updateTimerDisplay(false);
            completeSession({ completedAtMs: t.endTimestamp });
            return;
        }

        t.remainingMs = remaining;
        updateTimerDisplay(false);
    }

    function startTimer() {
        const t = appState.timer;
        if (t.status === "running") return;

        // Unlock Web Audio context on user gesture
        AudioManager.ensureContext();

        // Ensure no competing intervals ever exist
        clearTimerInterval();

        if (t.remainingMs <= 0) {
            t.totalMs = getModeDurationMs(t.mode);
            t.remainingMs = t.totalMs;
        }

        const now = Date.now();
        if (t.status === "idle") {
            t.sessionStartedAt = new Date(now).toISOString();
        }

        t.status = "running";
        t.endTimestamp = now + t.remainingMs;
        t.isCompleting = false;

        updateTimerDisplay(false);
        saveTimerState();

        t.intervalId = setInterval(tickTimer, 200);
    }

    function pauseTimer() {
        const t = appState.timer;
        if (t.status !== "running") return;

        if (t.endTimestamp !== null) {
            t.remainingMs = Math.max(0, t.endTimestamp - Date.now());
        }

        clearTimerInterval();
        t.status = "paused";
        t.endTimestamp = null;

        updateTimerDisplay(false);
        saveTimerState();
    }

    function toggleStartPause() {
        if (appState.timer.status === "running") {
            pauseTimer();
        } else {
            startTimer();
        }
    }

    function resetTimer() {
        clearTimerInterval();

        const durationMs = getModeDurationMs(appState.timer.mode);
        appState.timer.status = "idle";
        appState.timer.totalMs = durationMs;
        appState.timer.remainingMs = durationMs;
        appState.timer.endTimestamp = null;
        appState.timer.sessionStartedAt = null;
        appState.timer.isCompleting = false;

        updateTimerDisplay(true);
        saveTimerState();
    }

    /**
     * Skips the current session immediately WITHOUT counting it as completed.
     */
    function skipSession() {
        clearTimerInterval();

        const currentMode = appState.timer.mode;
        let nextMode = MODES.POMODORO;

        if (currentMode === MODES.POMODORO) {
            nextMode = MODES.SHORT_BREAK;
        } else if (currentMode === MODES.LONG_BREAK) {
            appState.timer.cycleCount = 0;
            nextMode = MODES.POMODORO;
        } else {
            nextMode = MODES.POMODORO;
        }

        switchMode(nextMode, { autoStart: false, persist: true });
        showToast(
            currentMode === MODES.POMODORO
                ? "Focus session skipped (not counted in stats)."
                : "Break skipped. Ready to focus!"
        );
    }

    /**
     * Handles natural completion of a Pomodoro, Short Break, or Long Break session.
     */
    function completeSession(options = {}) {
        const t = appState.timer;
        if (t.isCompleting) return;
        t.isCompleting = true;

        clearTimerInterval();

        const finishedMode = t.mode;
        const durationSeconds = Math.max(1, Math.round(t.totalMs / 1000));
        const completedAtDate = options.completedAtMs ? new Date(options.completedAtMs) : new Date();
        const completedAtIso = completedAtDate.toISOString();
        const dateKey = getDateKey(completedAtDate);

        t.status = "idle";
        t.endTimestamp = null;
        t.sessionStartedAt = null;

        let nextMode = MODES.POMODORO;
        let shouldAutoStartNext = false;
        let popupTitle = "Session Completed!";
        let popupMsg = "Congrats! You're one step closer to achieving your goal!";
        let popupSub = "Great job! Take a short break.";
        let popupIcon = "✓";

        if (finishedMode === MODES.POMODORO) {
            const activeTask = getActiveTask();

            // Record completed focus session
            const sessionRecord = {
                id: generateId("session"),
                mode: MODES.POMODORO,
                durationSeconds,
                taskId: activeTask ? activeTask.id : null,
                taskTitle: activeTask ? activeTask.title : null,
                completedAt: completedAtIso,
                dateKey
            };

            appState.sessions.unshift(sessionRecord);
            saveSessions();

            // Update associated active task (ONLY for completed Pomodoro sessions)
            if (activeTask) {
                activeTask.completedPomodoros += 1;
                activeTask.focusTimeSeconds += durationSeconds;
                saveTasks();
            }

            // Advance Pomodoro cycle toward Long Break
            const interval = appState.settings.longBreakInterval;
            t.cycleCount = t.cycleCount >= interval ? 1 : t.cycleCount + 1;

            if (t.cycleCount >= interval) {
                nextMode = MODES.LONG_BREAK;
                popupSub = `You completed ${interval} focus session${interval === 1 ? "" : "s"}! Time for a well-deserved long break.`;
            } else {
                nextMode = MODES.SHORT_BREAK;
                const remainingInCycle = interval - t.cycleCount;
                popupSub = `Great job! Take a short break. (${remainingInCycle} more until a long break)`;
            }

            if (activeTask) {
                popupMsg = `Completed a focus session on "${activeTask.title}" (${activeTask.completedPomodoros}/${activeTask.estimatedPomodoros} Pomodoros).`;
            }

            shouldAutoStartNext = appState.settings.autoStartBreaks;

            // Optional sound
            if (appState.settings.soundEnabled) {
                AudioManager.playChime("focus", appState.settings.soundVolume);
            }

            // Browser notifications
            NotificationManager.send(
                "Focus Session Completed!",
                activeTask
                    ? `Great work on "${activeTask.title}". ${nextMode === MODES.LONG_BREAK ? "Time for a long break!" : "Time for a short break!"}`
                    : nextMode === MODES.LONG_BREAK
                        ? "Cycle complete! Time for a long break."
                        : "Great job! Time for a short break."
            );

            // Check daily focus goal milestone
            checkDailyGoalMilestone(dateKey);
        } else {
            // Break finished (Short Break or Long Break) -> NEVER increments focus stats or task counts
            if (finishedMode === MODES.LONG_BREAK) {
                t.cycleCount = 0;
            }

            nextMode = MODES.POMODORO;
            shouldAutoStartNext = appState.settings.autoStartPomodoros;

            popupIcon = "☀";
            popupTitle = finishedMode === MODES.LONG_BREAK ? "Long Break Finished!" : "Short Break Finished!";
            popupMsg = "You're recharged and ready for your next deep focus block.";
            popupSub = shouldAutoStartNext
                ? "Your next Pomodoro session is starting automatically."
                : "Press START whenever you're ready to focus.";

            if (appState.settings.soundEnabled) {
                AudioManager.playChime("break", appState.settings.soundVolume);
            }

            NotificationManager.send(
                popupTitle,
                "Break is over — ready to jump back into focus!"
            );
        }

        // Prepare next mode cleanly
        switchMode(nextMode, { autoStart: shouldAutoStartNext, persist: true });

        // Refresh dashboard statistics, tasks, and report if open
        renderStatistics();
        renderTasks();
        if (DOM.reportModal.classList.contains("show")) {
            renderReportModal();
        }

        // Show completion popup and celebration burst
        DOM.completionIcon.textContent = popupIcon;
        DOM.completionTitle.textContent = popupTitle;
        DOM.completionMessage.textContent = popupMsg;
        DOM.completionSubMessage.textContent = popupSub;
        DOM.completion.classList.add("show");
        createCelebration();

        t.isCompleting = false;
    }

    function checkDailyGoalMilestone(todayKey) {
        const goal = appState.settings.dailyFocusGoal;
        if (goal <= 0) return;
        const todaySessions = getTodayFocusSessions().length;
        if (todaySessions >= goal && appState.ui.lastGoalNotifiedDate !== todayKey) {
            appState.ui.lastGoalNotifiedDate = todayKey;
            saveUiState();
            NotificationManager.send(
                "Daily Focus Goal Reached!",
                `Amazing consistency — you completed ${todaySessions} focus sessions today!`
            );
            showToast(`Daily Focus Goal reached (${todaySessions}/${goal} sessions)!`);
        }
    }

    /**
     * Restores persisted timer state accurately after a page refresh.
     */
    function restoreTimerState() {
        syncModeButtonDurations();

        const saved = StorageManager.read(STORAGE_KEYS.TIMER_STATE, null);
        if (!saved || typeof saved !== "object") {
            switchMode(MODES.POMODORO, { autoStart: false, persist: true });
            return;
        }

        const mode = Object.values(MODES).includes(saved.mode) ? saved.mode : MODES.POMODORO;
        const cycleCount = clampNumber(saved.cycleCount, 0, appState.settings.longBreakInterval, 0);
        appState.timer.cycleCount = cycleCount;
        appState.timer.mode = mode;

        const defaultDurationMs = getModeDurationMs(mode);
        const savedTotalMs = Number.isFinite(Number(saved.totalMs)) && Number(saved.totalMs) >= 1000
            ? Number(saved.totalMs)
            : defaultDurationMs;

        if (saved.status === "running" && Number.isFinite(Number(saved.endTimestamp))) {
            const now = Date.now();
            const remaining = Number(saved.endTimestamp) - now;

            if (remaining > 0) {
                appState.timer.totalMs = savedTotalMs;
                appState.timer.remainingMs = Math.min(savedTotalMs, remaining);
                appState.timer.endTimestamp = Number(saved.endTimestamp);
                appState.timer.sessionStartedAt = saved.sessionStartedAt || new Date().toISOString();
                appState.timer.status = "running";

                updateModeButtonsUI();
                updateFocusMessageUI();
                updateTimerDisplay(true);

                clearTimerInterval();
                appState.timer.intervalId = setInterval(tickTimer, 200);
                return;
            }

            // Elapsed while page was closed/refreshed
            const overdueMs = now - Number(saved.endTimestamp);
            if (overdueMs <= MAX_STALE_COMPLETE_MS) {
                appState.timer.totalMs = savedTotalMs;
                appState.timer.remainingMs = 0;
                updateModeButtonsUI();
                completeSession({ completedAtMs: Number(saved.endTimestamp) });
                return;
            }
        } else if (saved.status === "paused" && Number.isFinite(Number(saved.remainingMs)) && Number(saved.remainingMs) > 0) {
            appState.timer.totalMs = savedTotalMs;
            appState.timer.remainingMs = Math.min(savedTotalMs, Number(saved.remainingMs));
            appState.timer.status = "paused";
            appState.timer.endTimestamp = null;
            appState.timer.sessionStartedAt = saved.sessionStartedAt || null;

            updateModeButtonsUI();
            updateFocusMessageUI();
            updateTimerDisplay(true);
            return;
        }

        // Default fallback: clean idle mode
        switchMode(mode, { autoStart: false, persist: true });
    }

    /* =========================================================================
       9. TASK MANAGEMENT (CRUD, FILTERING, SEARCH, SORTING, SELECTION)
    ========================================================================= */

    function getActiveTask() {
        if (!appState.ui.activeTaskId) return null;
        return appState.tasks.find(task => task.id === appState.ui.activeTaskId) || null;
    }

    function setActiveTask(taskId) {
        if (taskId === null || appState.ui.activeTaskId === taskId) {
            appState.ui.activeTaskId = null;
        } else if (appState.tasks.some(t => t.id === taskId)) {
            appState.ui.activeTaskId = taskId;
        }
        saveUiState();
        updateFocusMessageUI();
        renderTasks();
    }

    function createTask(payload) {
        const newTask = {
            id: generateId("task"),
            title: payload.title,
            description: payload.description,
            priority: payload.priority,
            category: payload.category,
            dueDate: payload.dueDate,
            estimatedPomodoros: payload.estimatedPomodoros,
            completedPomodoros: 0,
            focusTimeSeconds: 0,
            completed: false,
            createdAt: new Date().toISOString(),
            completedAt: null
        };

        appState.tasks.unshift(newTask);

        // Automatically select the first pending task if none is selected yet
        if (!appState.ui.activeTaskId) {
            appState.ui.activeTaskId = newTask.id;
            saveUiState();
        }

        saveTasks();
        renderTasks();
        renderStatistics();
        updateFocusMessageUI();
        showToast(`Task "${newTask.title}" added.`);
    }

    function updateTask(taskId, payload) {
        const task = appState.tasks.find(t => t.id === taskId);
        if (!task) return;

        task.title = payload.title;
        task.description = payload.description;
        task.priority = payload.priority;
        task.category = payload.category;
        task.dueDate = payload.dueDate;
        task.estimatedPomodoros = payload.estimatedPomodoros;

        saveTasks();
        renderTasks();
        updateFocusMessageUI();
        showToast(`Task "${task.title}" updated.`);
    }

    function toggleTaskCompleted(taskId) {
        const task = appState.tasks.find(t => t.id === taskId);
        if (!task) return;

        task.completed = !task.completed;
        task.completedAt = task.completed ? new Date().toISOString() : null;

        saveTasks();
        renderTasks();
        renderStatistics();
        updateFocusMessageUI();
    }

    function deleteTask(taskId) {
        const idx = appState.tasks.findIndex(t => t.id === taskId);
        if (idx === -1) return;

        const [removed] = appState.tasks.splice(idx, 1);

        if (appState.ui.activeTaskId === taskId) {
            appState.ui.activeTaskId = null;
            saveUiState();
        }

        saveTasks();
        renderTasks();
        renderStatistics();
        updateFocusMessageUI();
        showToast(`Deleted "${removed.title}".`);
    }

    function clearCompletedTasks() {
        const completedCount = appState.tasks.filter(t => t.completed).length;
        if (completedCount === 0) {
            showToast("No completed tasks to clear.");
            return;
        }

        appState.tasks = appState.tasks.filter(t => !t.completed);
        if (appState.ui.activeTaskId && !appState.tasks.some(t => t.id === appState.ui.activeTaskId)) {
            appState.ui.activeTaskId = null;
            saveUiState();
        }

        saveTasks();
        renderTasks();
        renderStatistics();
        updateFocusMessageUI();
        showToast(`Cleared ${completedCount} completed task${completedCount === 1 ? "" : "s"}.`);
    }

    function clearAllTasks() {
        if (appState.tasks.length === 0) {
            showToast("Task list is already empty.");
            return;
        }

        const confirmed = window.confirm("Delete all tasks? Your completed session history will remain intact.");
        if (!confirmed) return;

        appState.tasks = [];
        appState.ui.activeTaskId = null;
        saveUiState();
        saveTasks();
        renderTasks();
        renderStatistics();
        updateFocusMessageUI();
        showToast("All tasks removed.");
    }

    function getFilteredAndSortedTasks() {
        const query = appState.ui.search.trim().toLowerCase();
        const filter = appState.ui.filter;

        const filtered = appState.tasks.filter((task) => {
            if (filter === "pending" && task.completed) return false;
            if (filter === "completed" && !task.completed) return false;

            if (query) {
                const haystack = `${task.title} ${task.description} ${task.category} ${task.priority}`.toLowerCase();
                if (!haystack.includes(query)) return false;
            }
            return true;
        });

        const sorted = [...filtered];
        switch (appState.ui.sort) {
            case "priority-desc":
                sorted.sort((a, b) => {
                    const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
                    return diff !== 0 ? diff : Date.parse(b.createdAt) - Date.parse(a.createdAt);
                });
                break;

            case "priority-asc":
                sorted.sort((a, b) => {
                    const diff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
                    return diff !== 0 ? diff : Date.parse(b.createdAt) - Date.parse(a.createdAt);
                });
                break;

            case "due-asc":
                sorted.sort((a, b) => {
                    if (a.dueDate && b.dueDate) {
                        const cmp = a.dueDate.localeCompare(b.dueDate);
                        if (cmp !== 0) return cmp;
                    } else if (a.dueDate) {
                        return -1;
                    } else if (b.dueDate) {
                        return 1;
                    }
                    return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
                });
                break;

            case "newest":
            default:
                sorted.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
                break;
        }

        return sorted;
    }

    function renderTasks() {
        const total = appState.tasks.length;
        const completedCount = appState.tasks.filter(t => t.completed).length;
        const pendingCount = total - completedCount;

        DOM.taskSummaryBadge.textContent = `${completedCount} / ${total}`;
        DOM.countAll.textContent = String(total);
        DOM.countPending.textContent = String(pendingCount);
        DOM.countCompleted.textContent = String(completedCount);

        DOM.filterPills.forEach((pill) => {
            pill.classList.toggle("active", pill.dataset.filter === appState.ui.filter);
        });
        DOM.taskSortSelect.value = appState.ui.sort;

        const visibleTasks = getFilteredAndSortedTasks();
        DOM.taskList.innerHTML = "";

        if (total === 0) {
            const empty = document.createElement("div");
            empty.className = "empty-state";
            empty.innerHTML = `
                <div class="empty-state-icon">✦</div>
                <h3>No tasks yet</h3>
                <p>Click <strong>Add Task</strong> above to organize your work and link focus sessions to your goals.</p>
            `;
            DOM.taskList.appendChild(empty);
            return;
        }

        if (visibleTasks.length === 0) {
            const empty = document.createElement("div");
            empty.className = "empty-state";

            const icon = document.createElement("div");
            icon.className = "empty-state-icon";
            icon.textContent = "⌕";

            const heading = document.createElement("h3");
            heading.textContent = "No matching tasks";

            const desc = document.createElement("p");
            desc.textContent = "Try adjusting your search query or switching the active filter.";

            const clearBtn = document.createElement("button");
            clearBtn.type = "button";
            clearBtn.className = "btn-ghost-sm";
            clearBtn.textContent = "Reset Filters";
            clearBtn.addEventListener("click", () => {
                appState.ui.filter = "all";
                appState.ui.search = "";
                DOM.taskSearchInput.value = "";
                saveUiState();
                renderTasks();
            });

            empty.append(icon, heading, desc, clearBtn);
            DOM.taskList.appendChild(empty);
            return;
        }

        const fragment = document.createDocumentFragment();

        visibleTasks.forEach((task) => {
            const isSelected = appState.ui.activeTaskId === task.id;
            const item = document.createElement("div");
            item.className = `task-item${task.completed ? " completed" : ""}${isSelected ? " active-task" : ""}`;
            item.dataset.taskId = task.id;

            // Clicking task card selects/deselects it for the Pomodoro timer
            item.addEventListener("click", () => {
                setActiveTask(task.id);
            });

            // Checkbox
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "task-checkbox";
            checkbox.checked = task.completed;
            checkbox.setAttribute("aria-label", task.completed ? `Reopen ${task.title}` : `Complete ${task.title}`);
            checkbox.addEventListener("click", (e) => e.stopPropagation());
            checkbox.addEventListener("change", () => toggleTaskCompleted(task.id));

            // Task body
            const body = document.createElement("div");
            body.className = "task-body";

            const topRow = document.createElement("div");
            topRow.className = "task-top-row";

            const titleEl = document.createElement("span");
            titleEl.className = "task-title";
            titleEl.textContent = task.title;
            topRow.appendChild(titleEl);

            if (isSelected) {
                const focusingTag = document.createElement("span");
                focusingTag.className = "focusing-tag";
                focusingTag.textContent = "Focusing";
                topRow.appendChild(focusingTag);
            }

            body.appendChild(topRow);

            if (task.description) {
                const descEl = document.createElement("p");
                descEl.className = "task-description";
                descEl.textContent = task.description;
                body.appendChild(descEl);
            }

            // Metadata badges
            const meta = document.createElement("div");
            meta.className = "task-meta";

            const priorityBadge = document.createElement("span");
            priorityBadge.className = `badge badge-priority-${task.priority}`;
            priorityBadge.textContent = `${task.priority.charAt(0).toUpperCase()}${task.priority.slice(1)}`;
            meta.appendChild(priorityBadge);

            const categoryBadge = document.createElement("span");
            categoryBadge.className = "badge badge-category";
            categoryBadge.textContent = task.category;
            meta.appendChild(categoryBadge);

            if (task.dueDate) {
                const overdue = isOverdue(task.dueDate, task.completed);
                const dueBadge = document.createElement("span");
                dueBadge.className = `badge badge-due${overdue ? " overdue" : ""}`;
                dueBadge.textContent = `${overdue ? "Overdue • " : "Due "}${formatFriendlyDate(task.dueDate)}`;
                meta.appendChild(dueBadge);
            }

            const pomoBadge = document.createElement("span");
            pomoBadge.className = "badge badge-pomo";
            pomoBadge.title = "Completed / Estimated Pomodoros";
            pomoBadge.textContent = `⏲ ${task.completedPomodoros}/${task.estimatedPomodoros}`;
            meta.appendChild(pomoBadge);

            const timeBadge = document.createElement("span");
            timeBadge.className = "badge badge-time";
            timeBadge.title = "Accumulated focus time";
            timeBadge.textContent = formatFocusTime(task.focusTimeSeconds);
            meta.appendChild(timeBadge);

            body.appendChild(meta);

            // Action buttons
            const actions = document.createElement("div");
            actions.className = "task-actions";

            const focusBtn = document.createElement("button");
            focusBtn.type = "button";
            focusBtn.className = `task-action-btn focus-btn${isSelected ? " is-active" : ""}`;
            focusBtn.textContent = "◎";
            focusBtn.title = isSelected ? "Deselect active task" : "Focus on this task";
            focusBtn.setAttribute("aria-label", focusBtn.title);
            focusBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                setActiveTask(task.id);
            });

            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "task-action-btn edit-btn";
            editBtn.textContent = "✎";
            editBtn.title = "Edit task";
            editBtn.setAttribute("aria-label", `Edit ${task.title}`);
            editBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                openTaskModal(task);
            });

            const deleteBtn = document.createElement("button");
            deleteBtn.type = "button";
            deleteBtn.className = "task-action-btn delete-btn";
            deleteBtn.textContent = "×";
            deleteBtn.title = "Delete task";
            deleteBtn.setAttribute("aria-label", `Delete ${task.title}`);
            deleteBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                deleteTask(task.id);
            });

            actions.append(focusBtn, editBtn, deleteBtn);
            item.append(checkbox, body, actions);
            fragment.appendChild(item);
        });

        DOM.taskList.appendChild(fragment);
    }

    /* =========================================================================
       10. STATISTICS & REPORT CALCULATION
    ========================================================================= */

    function getTodayFocusSessions() {
        const todayKey = getDateKey(new Date());
        return appState.sessions.filter(
            (s) => s.mode === MODES.POMODORO && s.dateKey === todayKey
        );
    }

    function calculateDashboardStats() {
        const todaySessions = getTodayFocusSessions();
        const todaySessionCount = todaySessions.length;
        const todayFocusSeconds = todaySessions.reduce((sum, s) => sum + s.durationSeconds, 0);

        const totalTasks = appState.tasks.length;
        const completedTasks = appState.tasks.filter(t => t.completed).length;
        const productivityPercent = totalTasks === 0
            ? 0
            : Math.round((completedTasks / totalTasks) * 100);

        return {
            todaySessionCount,
            todayFocusSeconds,
            totalTasks,
            completedTasks,
            productivityPercent
        };
    }

    function renderStatistics() {
        const stats = calculateDashboardStats();

        DOM.sessionStat.textContent = String(stats.todaySessionCount);
        DOM.focusTime.textContent = formatFocusTime(stats.todayFocusSeconds);
        DOM.productivity.textContent = `${stats.productivityPercent}%`;

        // Daily Focus Goal indicator
        const goal = appState.settings.dailyFocusGoal;
        if (goal > 0) {
            DOM.dailyGoalCard.classList.remove("hidden");
            const pct = Math.min(100, Math.round((stats.todaySessionCount / goal) * 100));
            DOM.dailyGoalText.textContent = `${stats.todaySessionCount} / ${goal} session${goal === 1 ? "" : "s"}`;
            DOM.dailyGoalFill.style.width = `${pct}%`;
        } else {
            DOM.dailyGoalCard.classList.add("hidden");
        }
    }

    function renderReportModal() {
        const stats = calculateDashboardStats();
        const allFocusSessions = appState.sessions.filter(s => s.mode === MODES.POMODORO);

        DOM.reportTodaySessions.textContent = String(stats.todaySessionCount);
        DOM.reportTodayFocusTime.textContent = formatFocusTime(stats.todayFocusSeconds);
        DOM.reportTotalSessions.textContent = String(allFocusSessions.length);
        DOM.reportTaskCompletion.textContent = `${stats.productivityPercent}%`;

        DOM.sessionHistoryList.innerHTML = "";

        if (allFocusSessions.length === 0) {
            const empty = document.createElement("div");
            empty.className = "empty-state";
            empty.innerHTML = `
                <p>No completed focus sessions recorded yet. Finish a Pomodoro to see your history here.</p>
            `;
            DOM.sessionHistoryList.appendChild(empty);
            return;
        }

        const fragment = document.createDocumentFragment();
        allFocusSessions.slice(0, 25).forEach((session) => {
            const row = document.createElement("div");
            row.className = "session-history-item";

            const main = document.createElement("div");
            main.className = "session-history-main";

            const title = document.createElement("div");
            title.className = "session-history-title";
            title.textContent = session.taskTitle || "General Focus Session";

            const date = document.createElement("div");
            date.className = "session-history-date";
            date.textContent = formatTimestamp(session.completedAt);

            main.append(title, date);

            const dur = document.createElement("span");
            dur.className = "session-history-duration";
            dur.textContent = formatFocusTime(session.durationSeconds);

            row.append(main, dur);
            fragment.appendChild(row);
        });

        DOM.sessionHistoryList.appendChild(fragment);
    }

    /* =========================================================================
       11. MODALS, FORMS, DROPDOWNS & TOASTS
    ========================================================================= */

    function showToast(message) {
        const toast = document.createElement("div");
        toast.className = "toast";
        toast.textContent = message;
        DOM.toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = "0";
            toast.style.transform = "translateY(8px)";
            toast.style.transition = "opacity 0.25s ease, transform 0.25s ease";
            setTimeout(() => toast.remove(), 260);
        }, 3200);
    }

    function closeAllDropdowns() {
        DOM.headerDropdown.classList.remove("open");
        DOM.headerMenuBtn.setAttribute("aria-expanded", "false");
        DOM.taskDropdown.classList.remove("open");
        DOM.taskMenuBtn.setAttribute("aria-expanded", "false");
    }

    function openModal(modalEl) {
        closeAllDropdowns();
        modalEl.classList.add("show");
        document.body.classList.add("modal-open");
    }

    function closeModal(modalEl) {
        modalEl.classList.remove("show");
        const anyOpen = document.querySelector(".modal-overlay.show, .completion.show");
        if (!anyOpen) {
            document.body.classList.remove("modal-open");
        }
    }

    function isAnyModalOpen() {
        return Boolean(document.querySelector(".modal-overlay.show, .completion.show"));
    }

    // --- Task Modal ---
    function clearTaskFormErrors() {
        DOM.taskTitleError.textContent = "";
        DOM.taskDueDateError.textContent = "";
        DOM.taskEstError.textContent = "";
    }

    function openTaskModal(taskToEdit = null) {
        clearTaskFormErrors();
        appState.isSubmittingTask = false;
        DOM.saveTaskBtn.disabled = false;

        if (taskToEdit) {
            DOM.taskModalTitle.textContent = "Edit Task";
            DOM.saveTaskBtn.textContent = "Update Task";
            DOM.taskIdInput.value = taskToEdit.id;
            DOM.taskTitleInput.value = taskToEdit.title;
            DOM.taskDescInput.value = taskToEdit.description;
            DOM.taskPriorityInput.value = taskToEdit.priority;
            DOM.taskCategoryInput.value = taskToEdit.category;
            DOM.taskDueDateInput.value = taskToEdit.dueDate || "";
            DOM.taskEstPomodorosInput.value = String(taskToEdit.estimatedPomodoros);
        } else {
            DOM.taskModalTitle.textContent = "Add New Task";
            DOM.saveTaskBtn.textContent = "Save Task";
            DOM.taskForm.reset();
            DOM.taskIdInput.value = "";
            DOM.taskPriorityInput.value = "medium";
            DOM.taskCategoryInput.value = "Projects";
            DOM.taskEstPomodorosInput.value = "1";
        }

        openModal(DOM.taskModal);
        setTimeout(() => DOM.taskTitleInput.focus(), 40);
    }

    function handleTaskFormSubmit(event) {
        event.preventDefault();
        if (appState.isSubmittingTask) return;

        clearTaskFormErrors();

        const title = DOM.taskTitleInput.value.trim();
        const description = DOM.taskDescInput.value.trim();
        const priority = VALID_PRIORITIES.includes(DOM.taskPriorityInput.value)
            ? DOM.taskPriorityInput.value
            : "medium";
        const category = VALID_CATEGORIES.includes(DOM.taskCategoryInput.value)
            ? DOM.taskCategoryInput.value
            : "Other";
        const dueDate = DOM.taskDueDateInput.value.trim();
        const estRaw = DOM.taskEstPomodorosInput.value.trim();
        const estNum = Number(estRaw);

        let valid = true;

        if (!title) {
            DOM.taskTitleError.textContent = "Please enter a task title.";
            valid = false;
        } else if (title.length > 120) {
            DOM.taskTitleError.textContent = "Title must be 120 characters or fewer.";
            valid = false;
        }

        if (dueDate && !isValidDateString(dueDate)) {
            DOM.taskDueDateError.textContent = "Please provide a valid calendar date.";
            valid = false;
        }

        if (
            estRaw === "" ||
            !Number.isInteger(estNum) ||
            estNum < LIMITS.estimatedPomodoros.min ||
            estNum > LIMITS.estimatedPomodoros.max
        ) {
            DOM.taskEstError.textContent = `Enter a whole number between ${LIMITS.estimatedPomodoros.min} and ${LIMITS.estimatedPomodoros.max}.`;
            valid = false;
        }

        if (!valid) return;

        // Guard against duplicate clicks
        appState.isSubmittingTask = true;
        DOM.saveTaskBtn.disabled = true;

        const payload = {
            title,
            description,
            priority,
            category,
            dueDate,
            estimatedPomodoros: estNum
        };

        const editingId = DOM.taskIdInput.value;
        if (editingId) {
            updateTask(editingId, payload);
        } else {
            createTask(payload);
        }

        closeModal(DOM.taskModal);
        appState.isSubmittingTask = false;
        DOM.saveTaskBtn.disabled = false;
    }

    // --- Settings Modal ---
    function updateNotificationStatusUI() {
        const perm = NotificationManager.getPermission();
        if (perm === "unsupported") {
            DOM.notificationStatusText.textContent = "Browser notifications are not supported in this browser.";
            DOM.settingNotificationsEnabled.checked = false;
            DOM.settingNotificationsEnabled.disabled = true;
            DOM.requestNotificationBtn.classList.add("hidden");
        } else if (perm === "granted") {
            DOM.notificationStatusText.textContent = "Permission granted. Notifications are ready.";
            DOM.settingNotificationsEnabled.disabled = false;
            DOM.requestNotificationBtn.classList.add("hidden");
        } else if (perm === "denied") {
            DOM.notificationStatusText.textContent = "Blocked by browser settings. Enable notifications in site permissions.";
            DOM.settingNotificationsEnabled.checked = false;
            DOM.settingNotificationsEnabled.disabled = false;
            DOM.requestNotificationBtn.classList.add("hidden");
        } else {
            DOM.notificationStatusText.textContent = "Permission not granted yet. Click Allow to enable.";
            DOM.settingNotificationsEnabled.disabled = false;
            DOM.requestNotificationBtn.classList.remove("hidden");
        }
    }

    function openSettingsModal() {
        const s = appState.settings;
        DOM.settingsDurationError.textContent = "";
        DOM.settingsCycleError.textContent = "";

        DOM.settingPomodoro.value = String(s.pomodoro);
        DOM.settingShortBreak.value = String(s.shortBreak);
        DOM.settingLongBreak.value = String(s.longBreak);
        DOM.settingLongBreakInterval.value = String(s.longBreakInterval);
        DOM.settingDailyGoal.value = String(s.dailyFocusGoal);
        DOM.settingAutoStartBreaks.checked = s.autoStartBreaks;
        DOM.settingAutoStartPomodoros.checked = s.autoStartPomodoros;
        DOM.settingSoundEnabled.checked = s.soundEnabled;
        DOM.settingSoundVolume.value = String(s.soundVolume);
        DOM.settingNotificationsEnabled.checked = s.notificationsEnabled && NotificationManager.getPermission() === "granted";

        updateNotificationStatusUI();
        openModal(DOM.settingsModal);
    }

    async function handleRequestNotificationPermission() {
        const perm = await NotificationManager.requestPermission();
        if (perm === "granted") {
            DOM.settingNotificationsEnabled.checked = true;
            showToast("Browser notifications enabled.");
        } else if (perm === "denied") {
            DOM.settingNotificationsEnabled.checked = false;
            showToast("Notifications were blocked by the browser.");
        } else if (perm === "unsupported") {
            showToast("Notifications are unavailable in this browser.");
        }
        updateNotificationStatusUI();
    }

    function handleSettingsFormSubmit(event) {
        event.preventDefault();
        DOM.settingsDurationError.textContent = "";
        DOM.settingsCycleError.textContent = "";

        const pomodoro = Number(DOM.settingPomodoro.value);
        const shortBreak = Number(DOM.settingShortBreak.value);
        const longBreak = Number(DOM.settingLongBreak.value);
        const longBreakInterval = Number(DOM.settingLongBreakInterval.value);
        const dailyFocusGoal = Number(DOM.settingDailyGoal.value);

        let valid = true;

        if (
            !Number.isInteger(pomodoro) || pomodoro < LIMITS.pomodoro.min || pomodoro > LIMITS.pomodoro.max ||
            !Number.isInteger(shortBreak) || shortBreak < LIMITS.shortBreak.min || shortBreak > LIMITS.shortBreak.max ||
            !Number.isInteger(longBreak) || longBreak < LIMITS.longBreak.min || longBreak > LIMITS.longBreak.max
        ) {
            DOM.settingsDurationError.textContent =
                `Durations must be whole minutes: Pomodoro (${LIMITS.pomodoro.min}-${LIMITS.pomodoro.max}), Short Break (${LIMITS.shortBreak.min}-${LIMITS.shortBreak.max}), Long Break (${LIMITS.longBreak.min}-${LIMITS.longBreak.max}).`;
            valid = false;
        }

        if (
            !Number.isInteger(longBreakInterval) ||
            longBreakInterval < LIMITS.longBreakInterval.min ||
            longBreakInterval > LIMITS.longBreakInterval.max ||
            !Number.isInteger(dailyFocusGoal) ||
            dailyFocusGoal < LIMITS.dailyFocusGoal.min ||
            dailyFocusGoal > LIMITS.dailyFocusGoal.max
        ) {
            DOM.settingsCycleError.textContent =
                `Cycle must be ${LIMITS.longBreakInterval.min}-${LIMITS.longBreakInterval.max} sessions; Daily Goal must be ${LIMITS.dailyFocusGoal.min}-${LIMITS.dailyFocusGoal.max}.`;
            valid = false;
        }

        if (!valid) return;

        const wantsNotifications = DOM.settingNotificationsEnabled.checked;
        const canNotify = NotificationManager.getPermission() === "granted";

        appState.settings = sanitizeSettings({
            pomodoro,
            shortBreak,
            longBreak,
            longBreakInterval,
            dailyFocusGoal,
            autoStartBreaks: DOM.settingAutoStartBreaks.checked,
            autoStartPomodoros: DOM.settingAutoStartPomodoros.checked,
            soundEnabled: DOM.settingSoundEnabled.checked,
            soundVolume: Number(DOM.settingSoundVolume.value),
            notificationsEnabled: wantsNotifications && canNotify
        });

        saveSettings();
        syncModeButtonDurations();

        // Update idle timer immediately; avoid interrupting a running/paused timer
        if (appState.timer.status === "idle") {
            const newDurationMs = getModeDurationMs(appState.timer.mode);
            appState.timer.totalMs = newDurationMs;
            appState.timer.remainingMs = newDurationMs;
            updateTimerDisplay(true);
            saveTimerState();
        }

        updateFocusMessageUI();
        renderStatistics();
        closeModal(DOM.settingsModal);

        showToast(
            appState.timer.status === "idle"
                ? "Preferences saved."
                : "Preferences saved. New duration will apply on next session or reset."
        );
    }

    function openInfoModal(title, htmlContent) {
        DOM.infoModalTitle.textContent = title;
        DOM.infoModalBody.innerHTML = htmlContent;
        openModal(DOM.infoModal);
    }

    /* =========================================================================
       12. PRESERVED INTERACTIVE BACKGROUND & CELEBRATION EFFECTS
    ========================================================================= */

    let lastMouseX = 0;
    let lastMouseY = 0;

    function handleBackgroundMouseMove(event) {
        const mouseX = event.clientX / window.innerWidth;
        const mouseY = event.clientY / window.innerHeight;
        const x = mouseX - 0.5;
        const y = mouseY - 0.5;

        if (DOM.spheres[0]) {
            DOM.spheres[0].style.transform = `translate(${x * 35}px, ${y * 35}px)`;
        }
        if (DOM.spheres[1]) {
            DOM.spheres[1].style.transform = `translate(${x * -45}px, ${y * -45}px)`;
        }
        if (DOM.spheres[2]) {
            DOM.spheres[2].style.transform = `translate(${x * 25}px, ${y * 25}px)`;
        }

        // Mouse particle trail (throttled by distance)
        const distance = Math.hypot(event.clientX - lastMouseX, event.clientY - lastMouseY);
        if (distance < 35) return;

        lastMouseX = event.clientX;
        lastMouseY = event.clientY;
        createMouseParticle(event.clientX, event.clientY);
    }

    function createParticle() {
        if (!DOM.particlesContainer) return;
        const particle = document.createElement("div");
        particle.className = "particle";

        const size = Math.random() * 3 + 1;
        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        particle.style.left = `${Math.random() * 100}%`;
        particle.style.top = `${Math.random() * 100}%`;

        DOM.particlesContainer.appendChild(particle);
        animateParticle(particle);
    }

    function animateParticle(particle) {
        if (!particle.isConnected) return;
        const duration = Math.random() * 10 + 8;
        const startX = parseFloat(particle.style.left);
        const startY = parseFloat(particle.style.top);
        const endX = startX + (Math.random() * 20 - 10);
        const endY = startY - (Math.random() * 30 + 10);

        particle.animate(
            [
                { left: `${startX}%`, top: `${startY}%`, opacity: 0 },
                { left: `${endX}%`, top: `${endY}%`, opacity: Math.random() * 0.4 + 0.2 },
                { left: `${endX}%`, top: `${endY}%`, opacity: 0 }
            ],
            {
                duration: duration * 1000,
                easing: "ease-in-out",
                iterations: 1
            }
        ).finished.then(() => {
            if (!particle.isConnected) return;
            particle.style.left = `${Math.random() * 100}%`;
            particle.style.top = `${Math.random() * 100}%`;
            animateParticle(particle);
        }).catch(() => {});
    }

    function createMouseParticle(x, y) {
        if (!DOM.particlesContainer) return;
        const particle = document.createElement("div");
        particle.className = "particle";

        const size = Math.random() * 4 + 2;
        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        particle.style.position = "fixed";
        particle.style.left = `${x}px`;
        particle.style.top = `${y}px`;
        particle.style.opacity = "0.7";

        DOM.particlesContainer.appendChild(particle);

        const moveX = Math.random() * 80 - 40;
        const moveY = Math.random() * 80 - 40;

        particle.animate(
            [
                { transform: "translate(-50%, -50%) scale(1)", opacity: 0.7 },
                { transform: `translate(${moveX}px, ${moveY}px) scale(0)`, opacity: 0 }
            ],
            { duration: 1000, easing: "ease-out" }
        ).finished.then(() => {
            particle.remove();
        }).catch(() => {
            particle.remove();
        });
    }

    function createCelebration() {
        for (let i = 0; i < 35; i++) {
            const particle = document.createElement("div");
            particle.style.position = "fixed";
            particle.style.left = "50%";
            particle.style.top = "50%";
            particle.style.width = "7px";
            particle.style.height = "7px";
            particle.style.borderRadius = "50%";
            particle.style.background = "#ff3d70";
            particle.style.boxShadow = "0 0 15px #ff174f";
            particle.style.zIndex = "200";
            particle.style.pointerEvents = "none";

            document.body.appendChild(particle);

            const angle = Math.random() * Math.PI * 2;
            const distance = 100 + Math.random() * 300;
            const x = Math.cos(angle) * distance;
            const y = Math.sin(angle) * distance;

            particle.animate(
                [
                    { transform: "translate(-50%, -50%)", opacity: 1 },
                    { transform: `translate(${x}px, ${y}px)`, opacity: 0 }
                ],
                {
                    duration: 1200 + Math.random() * 800,
                    easing: "cubic-bezier(.2,.8,.2,1)"
                }
            );

            setTimeout(() => particle.remove(), 2200);
        }
    }

    function initBackgroundParticles() {
        const count = 70;
        for (let i = 0; i < count; i++) {
            createParticle();
        }
    }

    /* =========================================================================
       13. EVENT LISTENERS & LIFECYCLE CLEANUP
    ========================================================================= */

    function handleVisibilityChange() {
        if (!document.hidden && appState.timer.status === "running") {
            tickTimer();
        }
    }

    function handleKeyDown(event) {
        if (event.key === "Escape") {
            closeAllDropdowns();
            document.querySelectorAll(".modal-overlay.show").forEach((m) => closeModal(m));
            if (DOM.completion.classList.contains("show")) {
                DOM.completion.classList.remove("show");
                document.body.classList.remove("modal-open");
            }
            return;
        }

        // Ignore shortcuts while typing or when a modal is open
        const tag = event.target.tagName;
        if (
            tag === "INPUT" ||
            tag === "TEXTAREA" ||
            tag === "SELECT" ||
            event.target.isContentEditable ||
            isAnyModalOpen()
        ) {
            return;
        }

        if (event.code === "Space") {
            event.preventDefault();
            toggleStartPause();
        } else if (event.key.toLowerCase() === "r" && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            resetTimer();
        }
    }

    function handleDocumentClick(event) {
        if (!event.target.closest(".dropdown-wrapper")) {
            closeAllDropdowns();
        }
    }

    function handleBeforeUnload() {
        if (appState.timer.status === "running" && appState.timer.endTimestamp !== null) {
            appState.timer.remainingMs = Math.max(0, appState.timer.endTimestamp - Date.now());
        }
        saveTimerState();
        clearTimerInterval();
        document.removeEventListener("mousemove", handleBackgroundMouseMove);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
        document.removeEventListener("keydown", handleKeyDown);
        document.removeEventListener("click", handleDocumentClick);
    }

    function bindEvents() {
        // Timer controls
        DOM.startBtn.addEventListener("click", toggleStartPause);
        DOM.resetBtn.addEventListener("click", resetTimer);
        DOM.skipBtn.addEventListener("click", skipSession);

        DOM.modeButtons.forEach((btn) => {
            btn.addEventListener("click", () => {
                const targetMode = btn.dataset.mode;
                switchMode(targetMode, { autoStart: false, persist: true });
            });
        });

        DOM.clearActiveTaskBtn.addEventListener("click", () => setActiveTask(null));

        // Completion popup
        DOM.closeCompletion.addEventListener("click", () => {
            DOM.completion.classList.remove("show");
            if (!document.querySelector(".modal-overlay.show")) {
                document.body.classList.remove("modal-open");
            }
        });

        DOM.completion.addEventListener("click", (e) => {
            if (e.target === DOM.completion) {
                DOM.completion.classList.remove("show");
                if (!document.querySelector(".modal-overlay.show")) {
                    document.body.classList.remove("modal-open");
                }
            }
        });

        // Header buttons
        DOM.settingsBtn.addEventListener("click", openSettingsModal);
        DOM.menuSettingsBtn.addEventListener("click", openSettingsModal);

        DOM.reportBtn.addEventListener("click", () => {
            renderReportModal();
            openModal(DOM.reportModal);
        });
        DOM.menuReportBtn.addEventListener("click", () => {
            renderReportModal();
            openModal(DOM.reportModal);
        });

        DOM.signInBtn.addEventListener("click", () => {
            openInfoModal(
                "Local Mode Active",
                `<p>FocusMantra is currently running in <strong>Local Mode</strong>. All your tasks, completed focus sessions, daily statistics, and custom timer preferences are safely saved in your browser's local storage.</p>
                 <p style="margin-top: 10px; color: rgba(255,255,255,0.62);">Cloud accounts and cross-device synchronization will be introduced in Phase 2.</p>`
            );
        });

        DOM.menuShortcutsBtn.addEventListener("click", () => {
            openInfoModal(
                "Keyboard Shortcuts",
                `<p>Control your focus sessions faster using your keyboard:</p>
                 <div class="shortcut-list">
                     <div class="shortcut-row"><span>Start / Pause / Resume Timer</span><span class="shortcut-key">Space</span></div>
                     <div class="shortcut-row"><span>Reset Current Timer</span><span class="shortcut-key">R</span></div>
                     <div class="shortcut-row"><span>Close Open Modal or Menu</span><span class="shortcut-key">Esc</span></div>
                 </div>`
            );
        });

        // Dropdown toggles
        DOM.headerMenuBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const isOpen = DOM.headerDropdown.classList.toggle("open");
            DOM.headerMenuBtn.setAttribute("aria-expanded", String(isOpen));
            DOM.taskDropdown.classList.remove("open");
            DOM.taskMenuBtn.setAttribute("aria-expanded", "false");
        });

        DOM.taskMenuBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const isOpen = DOM.taskDropdown.classList.toggle("open");
            DOM.taskMenuBtn.setAttribute("aria-expanded", String(isOpen));
            DOM.headerDropdown.classList.remove("open");
            DOM.headerMenuBtn.setAttribute("aria-expanded", "false");
        });

        DOM.clearActiveTaskMenuBtn.addEventListener("click", () => {
            closeAllDropdowns();
            setActiveTask(null);
            showToast("Switched to general focus mode.");
        });

        DOM.clearCompletedTasksBtn.addEventListener("click", () => {
            closeAllDropdowns();
            clearCompletedTasks();
        });

        DOM.clearAllTasksBtn.addEventListener("click", () => {
            closeAllDropdowns();
            clearAllTasks();
        });

        // Task controls
        DOM.addTaskBtn.addEventListener("click", () => openTaskModal(null));
        DOM.taskForm.addEventListener("submit", handleTaskFormSubmit);

        DOM.taskSearchInput.addEventListener("input", (e) => {
            appState.ui.search = e.target.value;
            renderTasks();
        });

        DOM.filterPills.forEach((pill) => {
            pill.addEventListener("click", () => {
                appState.ui.filter = pill.dataset.filter;
                saveUiState();
                renderTasks();
            });
        });

        DOM.taskSortSelect.addEventListener("change", (e) => {
            appState.ui.sort = e.target.value;
            saveUiState();
            renderTasks();
        });

        // Settings form & controls
        DOM.settingsForm.addEventListener("submit", handleSettingsFormSubmit);

        DOM.testSoundBtn.addEventListener("click", () => {
            AudioManager.playChime("focus", Number(DOM.settingSoundVolume.value));
        });

        DOM.requestNotificationBtn.addEventListener("click", handleRequestNotificationPermission);

        DOM.settingNotificationsEnabled.addEventListener("change", async () => {
            if (DOM.settingNotificationsEnabled.checked && NotificationManager.getPermission() === "default") {
                await handleRequestNotificationPermission();
            } else if (DOM.settingNotificationsEnabled.checked && NotificationManager.getPermission() === "denied") {
                DOM.settingNotificationsEnabled.checked = false;
                showToast("Notifications are blocked in your browser site settings.");
            }
        });

        DOM.resetSettingsBtn.addEventListener("click", () => {
            appState.settings = { ...DEFAULT_SETTINGS };
            saveSettings();
            syncModeButtonDurations();
            if (appState.timer.status === "idle") {
                const ms = getModeDurationMs(appState.timer.mode);
                appState.timer.totalMs = ms;
                appState.timer.remainingMs = ms;
                updateTimerDisplay(true);
                saveTimerState();
            }
            updateFocusMessageUI();
            renderStatistics();
            openSettingsModal();
            showToast("Settings restored to defaults.");
        });

        // Clear session history
        DOM.clearHistoryBtn.addEventListener("click", () => {
            if (appState.sessions.length === 0) {
                showToast("Session history is already empty.");
                return;
            }
            const confirmed = window.confirm("Clear all recorded focus session history? Today's session stats will reset to 0.");
            if (!confirmed) return;
            appState.sessions = [];
            saveSessions();
            renderStatistics();
            renderReportModal();
            updateFocusMessageUI();
            showToast("Session history cleared.");
        });

        // Modal close buttons & backdrop clicks
        document.querySelectorAll("[data-close-modal]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const modalEl = document.getElementById(btn.dataset.closeModal);
                if (modalEl) closeModal(modalEl);
            });
        });

        document.querySelectorAll(".modal-overlay").forEach((overlay) => {
            overlay.addEventListener("click", (e) => {
                if (e.target === overlay) {
                    closeModal(overlay);
                }
            });
        });

        // Global listeners
        document.addEventListener("mousemove", handleBackgroundMouseMove);
        document.addEventListener("visibilitychange", handleVisibilityChange);
        document.addEventListener("keydown", handleKeyDown);
        document.addEventListener("click", handleDocumentClick);
        window.addEventListener("beforeunload", handleBeforeUnload);
    }

    /* =========================================================================
       14. INITIALIZATION
    ========================================================================= */

    function init() {
        // Initialize circular SVG progress geometry
        DOM.progress.style.strokeDasharray = String(CIRCLE_CIRCUMFERENCE);
        DOM.progress.style.strokeDashoffset = "0";

        bindEvents();
        initBackgroundParticles();
        restoreTimerState();
        renderTasks();
        renderStatistics();
        updateFocusMessageUI();
    }

    init();
})();
