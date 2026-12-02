/**
 * FocusMantra Focus Environment Orchestrator & Settings Module (Feature 3 - Module 5)
 * Coordinates SoundLibrary, SoundPlayer, SoundMixer, SoundPresetManager, ThemeSelector,
 * FocusMode, FocusSettings, Local/Cloud sync, and live Pomodoro timer audio automation.
 */

(function initFocusEnvironment(global) {
    "use strict";

    const LOCAL_PREFS_KEY = "focusmantra_v3_focus_preferences";
    const LOCAL_PRESETS_KEY = "focusmantra_v3_sound_presets";

    const DEFAULT_PREFS = {
        selectedTheme: "crimson",
        colorMode: "dark",
        customOverrides: {
            bgPrimary: "",
            bgSecondary: "",
            accent: "",
            ring: "",
            buttonColor: "",
            typography: "system",
            glassIntensity: 25,
            timerAnimStyle: "smooth"
        },
        customThemes: [],
        defaultSoundId: "rain",
        defaultSoundVolume: 55,
        masterVolume: 75,
        autoPlay: false,
        pauseDuringBreak: true,
        resumeAfterBreak: true,
        fadeOutOnExit: true,
        animationsEnabled: true,
        particlesEnabled: true,
        motivationalMessagesEnabled: true,
        clockEnabled: true,
        dimScreenEnabled: false,
        dimLevel: 25,
        favorites: [],
        recentlyPlayed: []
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
            // Ignore storage quota errors
        }
    }

    function mergePrefs(raw) {
        const src = raw && typeof raw === "object" ? raw : {};
        return {
            ...DEFAULT_PREFS,
            ...src,
            customOverrides: {
                ...DEFAULT_PREFS.customOverrides,
                ...(src.customOverrides || {})
            },
            customThemes: Array.isArray(src.customThemes) ? src.customThemes : [],
            favorites: Array.isArray(src.favorites) ? src.favorites : [],
            recentlyPlayed: Array.isArray(src.recentlyPlayed) ? src.recentlyPlayed : []
        };
    }

    function showToast(msg) {
        const container = document.getElementById("toastContainer");
        if (!container) return;
        const t = document.createElement("div");
        t.className = "toast";
        t.textContent = msg;
        container.appendChild(t);
        setTimeout(() => {
            t.style.opacity = "0";
            t.style.transition = "opacity 0.25s ease";
            setTimeout(() => t.remove(), 260);
        }, 3000);
    }

    const API = global.FocusMantraAPI;
    const AudioEngine = global.FocusMantraAudioEngine;
    const ThemeManager = global.FocusMantraThemeManager;

    let isCloudAuth = false;
    let preferences = mergePrefs(safeRead(LOCAL_PREFS_KEY, DEFAULT_PREFS));
    let userPresets = Array.isArray(safeRead(LOCAL_PRESETS_KEY, [])) ? safeRead(LOCAL_PRESETS_KEY, []) : [];
    let syncDebounceTimer = null;

    let soundLibraryView = null;
    let soundMixerView = null;
    let themeSelectorView = null;
    let soundPlayerView = null;
    let focusModeController = null;
    let settingsContainer = null;

    function persistLocalPrefs() {
        safeWrite(LOCAL_PREFS_KEY, preferences);
    }

    function persistLocalPresets() {
        safeWrite(LOCAL_PRESETS_KEY, userPresets);
    }

    function scheduleCloudPrefsSync() {
        if (!isCloudAuth || !API || !API.focus) return;
        clearTimeout(syncDebounceTimer);
        syncDebounceTimer = setTimeout(async () => {
            try {
                await API.focus.updatePreferences(preferences);
            } catch (_err) {
                // Local preferences stay safely preserved even if cloud sync temporarily fails
            }
        }, 450);
    }

    function updatePreferences(patch, opts = {}) {
        preferences = mergePrefs({
            ...preferences,
            ...patch,
            customOverrides: patch.customOverrides
                ? { ...preferences.customOverrides, ...patch.customOverrides }
                : preferences.customOverrides
        });
        persistLocalPrefs();
        if (!opts.skipCloud) scheduleCloudPrefsSync();

        if (focusModeController) focusModeController.syncAppearancePrefs();
        if (settingsContainer) renderFocusSettings(settingsContainer);
    }

    function recordRecentlyPlayed(soundId) {
        const filtered = (preferences.recentlyPlayed || []).filter(
            (r) => (typeof r === "string" ? r : r.soundId) !== soundId
        );
        const next = [{ soundId, playedAt: new Date().toISOString() }, ...filtered].slice(0, 12);
        updatePreferences({ recentlyPlayed: next });
        if (soundLibraryView) soundLibraryView.render();
    }

    async function toggleFavoriteSound(soundId) {
        const favs = new Set(preferences.favorites || []);
        if (favs.has(soundId)) {
            favs.delete(soundId);
        } else {
            favs.add(soundId);
        }
        const nextFavs = Array.from(favs);
        preferences.favorites = nextFavs;
        persistLocalPrefs();
        if (soundLibraryView) soundLibraryView.render();

        if (isCloudAuth && API && API.focus) {
            try {
                await API.focus.updateFavorites(nextFavs);
            } catch (_err) {
                // Local copy preserved
            }
        }
    }

    async function saveUserPreset(payload) {
        if (isCloudAuth && API && API.focus) {
            try {
                const res = await API.focus.createPreset(payload);
                if (res && res.data && res.data.preset) {
                    userPresets = [res.data.preset, ...userPresets];
                    persistLocalPresets();
                    if (soundMixerView) soundMixerView.render();
                    showToast(`Saved preset "${res.data.preset.name}".`);
                    return;
                }
            } catch (err) {
                showToast(err.message || "Could not save preset to cloud.");
                return;
            }
        }

        const localPreset = {
            id: `local_preset_${Date.now()}`,
            name: payload.name,
            description: payload.description || "",
            sounds: payload.sounds,
            createdAt: new Date().toISOString()
        };
        userPresets = [localPreset, ...userPresets];
        persistLocalPresets();
        if (soundMixerView) soundMixerView.render();
        showToast(`Saved preset "${localPreset.name}".`);
    }

    async function deleteUserPreset(presetId) {
        if (isCloudAuth && API && API.focus && !String(presetId).startsWith("local_preset_")) {
            try {
                await API.focus.deletePreset(presetId);
            } catch (err) {
                showToast(err.message || "Failed to delete preset.");
                return;
            }
        }
        userPresets = userPresets.filter((p) => p.id !== presetId);
        persistLocalPresets();
        if (soundMixerView) soundMixerView.render();
        showToast("Preset deleted.");
    }

    /* =========================================================================
       MODULE 5: FOCUS ENVIRONMENT SETTINGS PANEL
    ========================================================================= */

    function renderFocusSettings(container) {
        if (!container) return;
        settingsContainer = container;
        const catalog = AudioEngine ? AudioEngine.getState().catalog : [];

        container.innerHTML = "";

        const form = document.createElement("div");
        form.className = "focus-settings-grid";

        // --- AUDIO PREFERENCES CARD ---
        const audioCard = document.createElement("div");
        audioCard.className = "focus-settings-card";
        audioCard.innerHTML = `<h3 class="settings-section-title">Audio Preferences</h3>`;

        // Default ambient sound dropdown
        const defSoundGroup = document.createElement("div");
        defSoundGroup.className = "form-group";
        defSoundGroup.innerHTML = `<label for="feDefaultSound">Default Ambient Sound</label>`;
        const soundSelect = document.createElement("select");
        soundSelect.id = "feDefaultSound";
        soundSelect.className = "form-control";
        const noneOpt = document.createElement("option");
        noneOpt.value = "";
        noneOpt.textContent = "None (manual play only)";
        soundSelect.appendChild(noneOpt);
        catalog.forEach((s) => {
            const opt = document.createElement("option");
            opt.value = s.id;
            opt.textContent = `${s.thumbnail} ${s.name} (${s.category})`;
            if (preferences.defaultSoundId === s.id) opt.selected = true;
            soundSelect.appendChild(opt);
        });
        soundSelect.addEventListener("change", (e) => {
            updatePreferences({ defaultSoundId: e.target.value });
            showToast("Default ambient sound updated.");
        });
        defSoundGroup.appendChild(soundSelect);
        audioCard.appendChild(defSoundGroup);

        // Default sound volume & Master volume sliders
        audioCard.appendChild(
            buildRangeRow("Default Sound Volume", preferences.defaultSoundVolume, 0, 100, "%", (v) => {
                updatePreferences({ defaultSoundVolume: v });
            })
        );
        audioCard.appendChild(
            buildRangeRow("Master Volume", preferences.masterVolume, 0, 100, "%", (v) => {
                if (AudioEngine) AudioEngine.setMasterVolume(v);
                updatePreferences({ masterVolume: v });
            })
        );

        audioCard.appendChild(
            buildToggleRow("Auto-play sound when focus starts", preferences.autoPlay, (c) => {
                updatePreferences({ autoPlay: c });
            })
        );
        audioCard.appendChild(
            buildToggleRow("Pause ambient sound during breaks", preferences.pauseDuringBreak, (c) => {
                updatePreferences({ pauseDuringBreak: c });
            })
        );
        audioCard.appendChild(
            buildToggleRow("Resume sound when focus resumes", preferences.resumeAfterBreak, (c) => {
                updatePreferences({ resumeAfterBreak: c });
            })
        );
        audioCard.appendChild(
            buildToggleRow("Fade-out sound when exiting Focus Mode", preferences.fadeOutOnExit, (c) => {
                updatePreferences({ fadeOutOnExit: c });
            })
        );

        // --- APPEARANCE & FOCUS MODE PREFERENCES CARD ---
        const appearCard = document.createElement("div");
        appearCard.className = "focus-settings-card";
        appearCard.innerHTML = `<h3 class="settings-section-title">Focus Mode & Appearance</h3>`;

        appearCard.appendChild(
            buildToggleRow("Enable background animations", preferences.animationsEnabled, (c) => {
                if (ThemeManager) ThemeManager.setConfig({ animationsEnabled: c });
                updatePreferences({ animationsEnabled: c });
            })
        );
        appearCard.appendChild(
            buildToggleRow("Enable floating particle effects", preferences.particlesEnabled, (c) => {
                if (ThemeManager) ThemeManager.setConfig({ particlesEnabled: c });
                updatePreferences({ particlesEnabled: c });
            })
        );
        appearCard.appendChild(
            buildToggleRow("Show motivational messages in Focus Mode", preferences.motivationalMessagesEnabled, (c) => {
                updatePreferences({ motivationalMessagesEnabled: c });
            })
        );
        appearCard.appendChild(
            buildToggleRow("Show live clock in Focus Mode", preferences.clockEnabled, (c) => {
                updatePreferences({ clockEnabled: c });
            })
        );
        appearCard.appendChild(
            buildToggleRow("Enable Focus Mode screen dimming", preferences.dimScreenEnabled, (c) => {
                updatePreferences({ dimScreenEnabled: c });
            })
        );
        appearCard.appendChild(
            buildRangeRow("Screen Dim Intensity", preferences.dimLevel, 10, 70, "%", (v) => {
                updatePreferences({ dimLevel: v });
            })
        );

        const syncFooter = document.createElement("div");
        syncFooter.className = "focus-settings-footer";
        const statusTxt = document.createElement("span");
        statusTxt.className = "helper-text";
        statusTxt.textContent = isCloudAuth
            ? "Synced with your FocusMantra cloud account."
            : "Saved locally in this browser. Sign in to sync across devices.";

        const resetAllBtn = document.createElement("button");
        resetAllBtn.type = "button";
        resetAllBtn.className = "btn-ghost-sm";
        resetAllBtn.textContent = "Reset Environment Defaults";
        resetAllBtn.addEventListener("click", () => {
            preferences = mergePrefs({
                ...DEFAULT_PREFS,
                favorites: preferences.favorites,
                recentlyPlayed: preferences.recentlyPlayed,
                customThemes: preferences.customThemes
            });
            persistLocalPrefs();
            scheduleCloudPrefsSync();
            applyPreferencesToEngines();
            renderFocusSettings(container);
            showToast("Focus environment preferences reset.");
        });

        syncFooter.append(statusTxt, resetAllBtn);
        appearCard.appendChild(syncFooter);

        form.append(audioCard, appearCard);
        container.appendChild(form);
    }

    function buildToggleRow(labelText, checked, onChange) {
        const label = document.createElement("label");
        label.className = "toggle-row";
        const span = document.createElement("span");
        span.textContent = labelText;
        const input = document.createElement("input");
        input.type = "checkbox";
        input.className = "toggle-input";
        input.checked = Boolean(checked);
        input.addEventListener("change", () => onChange(input.checked));
        const slider = document.createElement("span");
        slider.className = "toggle-slider";
        label.append(span, input, slider);
        return label;
    }

    function buildRangeRow(labelText, value, min, max, unit, onChange) {
        const row = document.createElement("div");
        row.className = "volume-row";
        const lbl = document.createElement("label");
        lbl.textContent = labelText;
        const controls = document.createElement("div");
        controls.className = "volume-controls";
        const input = document.createElement("input");
        input.type = "range";
        input.min = String(min);
        input.max = String(max);
        input.value = String(value);
        const valSpan = document.createElement("span");
        valSpan.className = "sound-vol-val";
        valSpan.textContent = `${value}${unit}`;
        input.addEventListener("input", (e) => {
            valSpan.textContent = `${e.target.value}${unit}`;
        });
        input.addEventListener("change", (e) => onChange(Number(e.target.value)));
        controls.append(input, valSpan);
        row.append(lbl, controls);
        return row;
    }

    function applyPreferencesToEngines() {
        if (ThemeManager) {
            ThemeManager.setConfig({
                selectedTheme: preferences.selectedTheme,
                colorMode: preferences.colorMode,
                animationsEnabled: preferences.animationsEnabled,
                particlesEnabled: preferences.particlesEnabled,
                customOverrides: preferences.customOverrides,
                customThemes: preferences.customThemes
            });
        }
        if (AudioEngine) {
            AudioEngine.setMasterVolume(preferences.masterVolume);
        }
    }

    /* =========================================================================
       LIVE POMODORO TIMER AUDIO AUTOMATION HOOKS
    ========================================================================= */

    function bindTimerAutomation() {
        const timer = global.FocusMantraTimer;
        if (!timer || typeof timer.subscribe !== "function" || !AudioEngine) return;

        let prevStatus = timer.getState().status;
        let prevMode = timer.getState().mode;

        timer.subscribe((state) => {
            const startedFocus = state.mode === "pomodoro" && state.status === "running" && prevStatus !== "running";
            const enteredBreak =
                (state.mode === "shortBreak" || state.mode === "longBreak") &&
                prevMode === "pomodoro";

            if (startedFocus) {
                const audioState = AudioEngine.getState();
                if (preferences.resumeAfterBreak && audioState.pausedByBreak && audioState.layers.length > 0) {
                    AudioEngine.resumeAll();
                } else if (preferences.autoPlay && audioState.playingCount === 0) {
                    if (audioState.layers.length > 0) {
                        AudioEngine.resumeAll();
                    } else if (preferences.defaultSoundId) {
                        AudioEngine.playSound(preferences.defaultSoundId, preferences.defaultSoundVolume).then((ok) => {
                            if (ok) recordRecentlyPlayed(preferences.defaultSoundId);
                        });
                    }
                }
            }

            if (enteredBreak && preferences.pauseDuringBreak) {
                const audioState = AudioEngine.getState();
                if (audioState.playingCount > 0) {
                    AudioEngine.pauseAll({ fade: true, reason: "break" });
                }
            }

            prevStatus = state.status;
            prevMode = state.mode;
        });
    }

    /* =========================================================================
       CLOUD SYNCHRONIZATION (PRESERVES LOCAL DATA ON ERROR)
    ========================================================================= */

    async function syncFromCloudIfAuthenticated() {
        if (!API || !API.auth || !API.focus) return;

        try {
            const me = await API.auth.me();
            if (!me || !me.success || !me.data || !me.data.user) return;
            isCloudAuth = true;

            const [prefsRes, presetsRes] = await Promise.all([
                API.focus.getPreferences(),
                API.focus.getPresets()
            ]);

            if (prefsRes && prefsRes.success && prefsRes.data && prefsRes.data.preferences) {
                const cloud = prefsRes.data.preferences;
                // Preserve local favorites / custom themes if cloud is brand new and empty
                const mergedFavs = cloud.favorites && cloud.favorites.length > 0
                    ? cloud.favorites
                    : preferences.favorites;

                preferences = mergePrefs({
                    ...cloud,
                    favorites: mergedFavs
                });
                persistLocalPrefs();
                applyPreferencesToEngines();
            }

            if (presetsRes && presetsRes.success && presetsRes.data && Array.isArray(presetsRes.data.presets)) {
                userPresets = presetsRes.data.presets;
                persistLocalPresets();
            }

            // Refresh mounted views
            if (soundLibraryView) soundLibraryView.render();
            if (soundMixerView) soundMixerView.render();
            if (themeSelectorView) themeSelectorView.render();
            if (settingsContainer) renderFocusSettings(settingsContainer);
        } catch (_err) {
            // Signed out or offline -> local preferences remain untouched
            isCloudAuth = false;
        }
    }

    /* =========================================================================
       MOUNTING & MODAL / PAGE BOOTSTRAP
    ========================================================================= */

    function switchStudioTab(tabName) {
        document.querySelectorAll("[data-fe-tab]").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.feTab === tabName);
        });
        document.querySelectorAll("[data-fe-panel]").forEach((panel) => {
            panel.classList.toggle("hidden", panel.dataset.fePanel !== tabName);
        });
    }

    function openFocusStudio(initialTab = "sounds") {
        const modal = document.getElementById("focusEnvModal");
        if (modal) {
            switchStudioTab(initialTab);
            modal.classList.add("show");
            document.body.classList.add("modal-open");
        }
    }

    async function init() {
        // Apply saved theme immediately on load (prevents flash)
        applyPreferencesToEngines();

        // Load centralized sound catalog from /api/focus/sounds (with local fallback)
        if (AudioEngine) {
            await AudioEngine.loadCatalog();
        }

        // Mount Sound Library
        const libEl = document.getElementById("feSoundLibraryPanel");
        if (libEl && global.FocusMantraSoundLibrary) {
            soundLibraryView = global.FocusMantraSoundLibrary.create(libEl, {
                getPreferences: () => preferences,
                onSoundPlayed: recordRecentlyPlayed,
                onToggleFavorite: toggleFavoriteSound
            });
        }

        // Mount Sound Mixer
        const mixerEl = document.getElementById("feSoundMixerPanel");
        if (mixerEl && global.FocusMantraSoundMixer) {
            soundMixerView = global.FocusMantraSoundMixer.create(mixerEl, {
                getUserPresets: () => userPresets,
                onMasterVolumeChange: (v) => updatePreferences({ masterVolume: v }),
                onSoundPlayed: recordRecentlyPlayed,
                onSavePreset: saveUserPreset,
                onDeletePreset: deleteUserPreset,
                onPresetLoaded: (preset) => showToast(`Loaded mix "${preset.name}".`),
                notify: showToast
            });
        }

        // Mount Theme Selector
        const themeEl = document.getElementById("feThemesPanel");
        if (themeEl && global.FocusMantraThemeSelector) {
            themeSelectorView = global.FocusMantraThemeSelector.create(themeEl, {
                onThemeChange: (themeCfg) => {
                    updatePreferences({
                        selectedTheme: themeCfg.selectedTheme,
                        colorMode: themeCfg.colorMode,
                        animationsEnabled: themeCfg.animationsEnabled,
                        particlesEnabled: themeCfg.particlesEnabled,
                        customOverrides: themeCfg.customOverrides,
                        customThemes: themeCfg.customThemes
                    });
                },
                notify: showToast
            });
        }

        // Mount Focus Environment Settings
        const settingsEl = document.getElementById("feSettingsPanel");
        if (settingsEl) {
            renderFocusSettings(settingsEl);
        }

        // Mount Floating Now-Playing Sound Player Mini-Bar
        const playerEl = document.getElementById("ambientMiniPlayerRoot");
        if (playerEl && global.FocusMantraSoundPlayer) {
            soundPlayerView = global.FocusMantraSoundPlayer.create(playerEl, {
                onMasterVolumeChange: (v) => updatePreferences({ masterVolume: v }),
                onOpenMixer: () => {
                    if (document.getElementById("focusEnvModal")) {
                        openFocusStudio("mixer");
                    } else {
                        switchStudioTab("mixer");
                    }
                }
            });
        }

        // Mount Full-Screen Distraction-Free Focus Mode
        if (global.FocusMantraFocusMode) {
            focusModeController = global.FocusMantraFocusMode.create({
                getPreferences: () => preferences,
                updatePreferences,
                onSoundPlayed: recordRecentlyPlayed
            });
        }

        // Tab buttons
        document.querySelectorAll("[data-fe-tab]").forEach((btn) => {
            btn.addEventListener("click", () => switchStudioTab(btn.dataset.feTab));
        });

        // Dashboard triggers
        const openStudioBtn = document.getElementById("focusEnvBtn");
        if (openStudioBtn) openStudioBtn.addEventListener("click", () => openFocusStudio("sounds"));

        const menuStudioBtn = document.getElementById("menuFocusEnvBtn");
        if (menuStudioBtn) menuStudioBtn.addEventListener("click", () => openFocusStudio("sounds"));

        const enterFocusBtns = document.querySelectorAll("[data-enter-focus-mode]");
        enterFocusBtns.forEach((btn) => {
            btn.addEventListener("click", () => {
                if (focusModeController) focusModeController.enter();
            });
        });

        // Hook timer automation & fetch cloud prefs
        bindTimerAutomation();
        await syncFromCloudIfAuthenticated();
    }

    global.FocusMantraEnvironment = {
        openStudio: openFocusStudio,
        enterFocusMode: () => focusModeController && focusModeController.enter(),
        exitFocusMode: () => focusModeController && focusModeController.exit(),
        getPreferences: () => ({ ...preferences }),
        updatePreferences
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(window);
