/**
 * FocusMantra Full-Screen Distraction-Free Focus Mode (Feature 3 - Module 3)
 *
 * Integrates DIRECTLY with the existing window.FocusMantraTimer engine — ZERO separate timer!
 * Preserves exact timestamp accuracy across tab switching and entry/exit transitions.
 * Uses Fullscreen API with automatic CSS full-viewport fallback if fullscreen is unavailable.
 */

(function initFocusModeComponent(global) {
    "use strict";

    const MOTIVATIONAL_QUOTES = [
        "Deep focus turns ordinary hours into extraordinary results.",
        "One block of undivided attention beats a day of distraction.",
        "Discipline keeps promises; motivation forgets.",
        "Stay with the task. Let everything else wait.",
        "Small focused sessions compound into mastery.",
        "Calm mind, clear intention, steady progress."
    ];

    const RING_RADIUS = 170;
    const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

    function createFocusMode(options = {}) {
        const AudioEngine = global.FocusMantraAudioEngine;
        const ThemeManager = global.FocusMantraThemeManager;

        let isOpen = false;
        let soundPanelOpen = false;
        let clockInterval = null;
        let quoteIndex = 0;
        let lastRenderedMode = null;
        let overlayEl = null;

        function getPrefs() {
            return options.getPreferences
                ? options.getPreferences()
                : {
                      clockEnabled: true,
                      animationsEnabled: true,
                      motivationalMessagesEnabled: true,
                      dimScreenEnabled: false,
                      dimLevel: 25,
                      fadeOutOnExit: true
                  };
        }

        function updatePrefs(patch) {
            if (options.updatePreferences) options.updatePreferences(patch);
        }

        function getTimerBridge() {
            return global.FocusMantraTimer || null;
        }

        function ensureOverlayDOM() {
            if (overlayEl) return overlayEl;

            overlayEl = document.createElement("div");
            overlayEl.id = "focusModeOverlay";
            overlayEl.className = "focus-mode-overlay hidden";
            overlayEl.setAttribute("role", "dialog");
            overlayEl.setAttribute("aria-modal", "true");
            overlayEl.setAttribute("aria-label", "Distraction-Free Focus Mode");

            overlayEl.innerHTML = `
                <div class="focus-mode-dimmer" id="fmDimmer"></div>

                <header class="focus-mode-topbar">
                    <div class="focus-mode-top-left">
                        <span class="focus-mode-pill" id="fmSessionType">Pomodoro</span>
                        <span class="focus-mode-clock" id="fmLiveClock"></span>
                    </div>

                    <div class="focus-mode-top-right">
                        <button type="button" class="fm-icon-btn" id="fmToggleSoundPanel" title="Toggle Ambient Sound Controls">♪ Sounds</button>
                        <button type="button" class="fm-icon-btn" id="fmToggleClock" title="Toggle Clock">◷ Clock</button>
                        <button type="button" class="fm-icon-btn" id="fmToggleAnim" title="Toggle Background Animations">✦ Anim</button>
                        <button type="button" class="fm-icon-btn" id="fmToggleDim" title="Toggle Screen Dimming">◐ Dim</button>
                        <button type="button" class="fm-icon-btn fm-exit-btn" id="fmExitBtn" title="Exit Focus Mode (Esc)">✕ Exit</button>
                    </div>
                </header>

                <div class="focus-mode-center">
                    <div class="focus-mode-modes" role="tablist" aria-label="Switch timer mode">
                        <button type="button" class="mode" data-fm-mode="pomodoro">Pomodoro</button>
                        <button type="button" class="mode" data-fm-mode="shortBreak">Short Break</button>
                        <button type="button" class="mode" data-fm-mode="longBreak">Long Break</button>
                    </div>

                    <div class="focus-mode-ring-wrap">
                        <svg class="focus-mode-svg" viewBox="0 0 380 380" width="380" height="380" aria-hidden="true">
                            <circle class="progress-bg" cx="190" cy="190" r="${RING_RADIUS}"></circle>
                            <circle class="progress" id="fmProgressCircle" cx="190" cy="190" r="${RING_RADIUS}"></circle>
                        </svg>
                        <div class="focus-mode-time" id="fmTimerText">25:00</div>
                    </div>

                    <div class="focus-mode-controls">
                        <button type="button" class="reset-btn" id="fmResetBtn" title="Reset Timer (R)" aria-label="Reset timer">↻</button>
                        <button type="button" class="start-btn" id="fmStartBtn"><span>▶</span> START</button>
                        <button type="button" class="skip-btn" id="fmSkipBtn" title="Skip Session" aria-label="Skip session">⏭</button>
                    </div>

                    <div class="focus-mode-meta">
                        <div class="cycle-row">
                            <span class="session-badge" id="fmSessionBadge">#1</span>
                            <div class="cycle-dots" id="fmCycleDots"></div>
                        </div>
                        <div class="focus-mode-task" id="fmActiveTask">General Focus Session</div>
                        <p class="focus-mode-quote" id="fmMotivationalQuote"></p>
                    </div>
                </div>

                <aside class="focus-mode-sound-drawer hidden" id="fmSoundDrawer">
                    <div class="fm-sound-drawer-head">
                        <strong>Ambient Sound Controls</strong>
                        <button type="button" class="modal-close-btn" id="fmCloseSoundDrawer" aria-label="Close sound controls">×</button>
                    </div>
                    <div class="fm-sound-drawer-body" id="fmSoundDrawerBody"></div>
                </aside>
            `;

            document.body.appendChild(overlayEl);

            const circle = overlayEl.querySelector("#fmProgressCircle");
            circle.style.strokeDasharray = String(RING_CIRCUMFERENCE);
            circle.style.strokeDashoffset = "0";

            bindOverlayEvents();
            return overlayEl;
        }

        function bindOverlayEvents() {
            overlayEl.querySelector("#fmStartBtn").addEventListener("click", () => {
                const t = getTimerBridge();
                if (t) t.toggle();
            });

            overlayEl.querySelector("#fmResetBtn").addEventListener("click", () => {
                const t = getTimerBridge();
                if (t) t.reset();
            });

            overlayEl.querySelector("#fmSkipBtn").addEventListener("click", () => {
                const t = getTimerBridge();
                if (t) t.skip();
            });

            overlayEl.querySelectorAll("[data-fm-mode]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const t = getTimerBridge();
                    if (t) t.switchMode(btn.dataset.fmMode);
                });
            });

            overlayEl.querySelector("#fmExitBtn").addEventListener("click", () => exit());

            overlayEl.querySelector("#fmToggleSoundPanel").addEventListener("click", () => {
                soundPanelOpen = !soundPanelOpen;
                overlayEl.querySelector("#fmSoundDrawer").classList.toggle("hidden", !soundPanelOpen);
                if (soundPanelOpen) renderSoundDrawer();
            });

            overlayEl.querySelector("#fmCloseSoundDrawer").addEventListener("click", () => {
                soundPanelOpen = false;
                overlayEl.querySelector("#fmSoundDrawer").classList.add("hidden");
            });

            overlayEl.querySelector("#fmToggleClock").addEventListener("click", () => {
                const prefs = getPrefs();
                updatePrefs({ clockEnabled: !prefs.clockEnabled });
                syncAppearancePrefs();
            });

            overlayEl.querySelector("#fmToggleAnim").addEventListener("click", () => {
                const prefs = getPrefs();
                const next = !prefs.animationsEnabled;
                updatePrefs({ animationsEnabled: next });
                if (ThemeManager) ThemeManager.setConfig({ animationsEnabled: next });
                syncAppearancePrefs();
            });

            overlayEl.querySelector("#fmToggleDim").addEventListener("click", () => {
                const prefs = getPrefs();
                updatePrefs({ dimScreenEnabled: !prefs.dimScreenEnabled });
                syncAppearancePrefs();
            });
        }

        function renderSoundDrawer() {
            if (!overlayEl || !AudioEngine) return;
            const body = overlayEl.querySelector("#fmSoundDrawerBody");
            const audio = AudioEngine.getState();
            body.innerHTML = "";

            // Master volume row
            const masterRow = document.createElement("div");
            masterRow.className = "fm-sound-row";
            masterRow.innerHTML = `<span>Master Volume (${audio.masterVolume}%)</span>`;
            const masterRange = document.createElement("input");
            masterRange.type = "range";
            masterRange.min = "0";
            masterRange.max = "100";
            masterRange.value = String(audio.masterVolume);
            masterRange.addEventListener("input", (e) => {
                const v = Number(e.target.value);
                AudioEngine.setMasterVolume(v);
                updatePrefs({ masterVolume: v });
            });
            masterRow.appendChild(masterRange);
            body.appendChild(masterRow);

            // Quick ambient chips
            const chips = document.createElement("div");
            chips.className = "fm-sound-chips";
            const activeMap = new Map(audio.layers.map((l) => [l.soundId, l]));

            audio.catalog.slice(0, 8).forEach((s) => {
                const layer = activeMap.get(s.id);
                const playing = Boolean(layer && layer.playing);
                const chip = document.createElement("button");
                chip.type = "button";
                chip.className = `filter-pill${playing ? " active" : ""}`;
                chip.textContent = `${s.thumbnail} ${s.name}`;
                chip.addEventListener("click", async () => {
                    await AudioEngine.toggleSound(s.id);
                    if (options.onSoundPlayed && !playing) options.onSoundPlayed(s.id);
                });
                chips.appendChild(chip);
            });
            body.appendChild(chips);

            // Active layers individual sliders
            if (audio.layers.length > 0) {
                const list = document.createElement("div");
                list.className = "fm-active-layers";
                audio.layers.forEach((l) => {
                    const row = document.createElement("div");
                    row.className = "fm-sound-row";
                    const name = document.createElement("span");
                    name.textContent = `${l.thumbnail} ${l.name} (${l.volume}%)`;
                    const slider = document.createElement("input");
                    slider.type = "range";
                    slider.min = "0";
                    slider.max = "100";
                    slider.value = String(l.volume);
                    slider.addEventListener("input", (e) => AudioEngine.setSoundVolume(l.soundId, Number(e.target.value)));
                    row.append(name, slider);
                    list.appendChild(row);
                });

                const stopBtn = document.createElement("button");
                stopBtn.type = "button";
                stopBtn.className = "btn-ghost-sm danger-text";
                stopBtn.style.marginTop = "8px";
                stopBtn.textContent = "■ Stop All Sounds";
                stopBtn.addEventListener("click", () => AudioEngine.stopAll(true));
                body.append(list, stopBtn);
            }
        }

        function updateClock() {
            if (!overlayEl) return;
            const clockEl = overlayEl.querySelector("#fmLiveClock");
            const now = new Date();
            clockEl.textContent = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
        }

        function syncAppearancePrefs() {
            if (!overlayEl) return;
            const prefs = getPrefs();

            const clockEl = overlayEl.querySelector("#fmLiveClock");
            clockEl.classList.toggle("hidden", !prefs.clockEnabled);
            overlayEl.querySelector("#fmToggleClock").classList.toggle("active", Boolean(prefs.clockEnabled));
            overlayEl.querySelector("#fmToggleAnim").classList.toggle("active", Boolean(prefs.animationsEnabled));
            overlayEl.querySelector("#fmToggleDim").classList.toggle("active", Boolean(prefs.dimScreenEnabled));

            const dimmer = overlayEl.querySelector("#fmDimmer");
            const dimOpacity = prefs.dimScreenEnabled ? Math.max(0.15, Math.min(0.75, (prefs.dimLevel || 30) / 100)) : 0;
            dimmer.style.opacity = String(dimOpacity);

            const quoteEl = overlayEl.querySelector("#fmMotivationalQuote");
            quoteEl.classList.toggle("hidden", !prefs.motivationalMessagesEnabled);
        }

        function syncWithTimer(timerState) {
            if (!overlayEl || !timerState) return;

            const maxSeconds = Math.round(timerState.totalMs / 1000);
            const remainingSeconds = Math.max(0, Math.min(maxSeconds, Math.ceil(timerState.remainingMs / 1000)));
            const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
            const secs = String(remainingSeconds % 60).padStart(2, "0");

            overlayEl.querySelector("#fmTimerText").textContent = `${mins}:${secs}`;

            // Progress ring
            const circle = overlayEl.querySelector("#fmProgressCircle");
            const fraction = Math.max(0, Math.min(1, timerState.remainingMs / Math.max(1000, timerState.totalMs)));
            const offset = RING_CIRCUMFERENCE * (1 - fraction);
            circle.style.strokeDashoffset = String(offset);

            // Start / Pause / Resume label
            const startBtn = overlayEl.querySelector("#fmStartBtn");
            if (timerState.status === "running") {
                startBtn.innerHTML = "<span>⏸</span> PAUSE";
            } else if (timerState.status === "paused") {
                startBtn.innerHTML = "<span>▶</span> RESUME";
            } else {
                startBtn.innerHTML = "<span>▶</span> START";
            }

            // Mode label & transition animation
            const modeLabels = { pomodoro: "Focus Session", shortBreak: "Short Break", longBreak: "Long Break" };
            overlayEl.querySelector("#fmSessionType").textContent = modeLabels[timerState.mode] || "Focus Session";
            overlayEl.querySelectorAll("[data-fm-mode]").forEach((btn) => {
                btn.classList.toggle("active", btn.dataset.fmMode === timerState.mode);
            });

            if (lastRenderedMode && lastRenderedMode !== timerState.mode && isOpen) {
                overlayEl.classList.remove("mode-transition-flash");
                overlayEl.getBoundingClientRect();
                overlayEl.classList.add("mode-transition-flash");
            }
            lastRenderedMode = timerState.mode;

            // Session number & cycle dots
            overlayEl.querySelector("#fmSessionBadge").textContent = `#${(timerState.todaySessions || 0) + 1}`;
            const dotsEl = overlayEl.querySelector("#fmCycleDots");
            dotsEl.innerHTML = "";
            const interval = timerState.longBreakInterval || 4;
            for (let i = 0; i < interval; i++) {
                const dot = document.createElement("span");
                dot.className = `cycle-dot${i < (timerState.cycleCount || 0) ? " completed" : ""}`;
                dotsEl.appendChild(dot);
            }

            // Active task
            const taskEl = overlayEl.querySelector("#fmActiveTask");
            taskEl.textContent = timerState.activeTask
                ? `Working on: ${timerState.activeTask.title}`
                : timerState.mode === "pomodoro"
                    ? "General Focus Session"
                    : "Recharge & stretch your eyes";
        }

        function handleKeyDown(e) {
            if (!isOpen) return;
            if (e.key === "Escape") {
                e.preventDefault();
                exit();
            } else if (e.code === "Space" && e.target.tagName !== "BUTTON" && e.target.tagName !== "INPUT") {
                e.preventDefault();
                const t = getTimerBridge();
                if (t) t.toggle();
            } else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey && e.target.tagName !== "INPUT") {
                e.preventDefault();
                const t = getTimerBridge();
                if (t) t.reset();
            }
        }

        function enter() {
            const el = ensureOverlayDOM();
            isOpen = true;
            quoteIndex = (quoteIndex + 1) % MOTIVATIONAL_QUOTES.length;
            el.querySelector("#fmMotivationalQuote").textContent = `“${MOTIVATIONAL_QUOTES[quoteIndex]}”`;

            el.classList.remove("hidden");
            document.body.classList.add("focus-mode-active");

            const t = getTimerBridge();
            if (t) syncWithTimer(t.getState());
            syncAppearancePrefs();
            updateClock();

            clearInterval(clockInterval);
            clockInterval = setInterval(updateClock, 15000);

            // Request native Fullscreen API; CSS fixed overlay acts as seamless fallback if unavailable/denied
            if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
                document.documentElement.requestFullscreen().catch(() => {
                    // CSS distraction-free overlay remains active cleanly
                });
            }
        }

        function exit() {
            if (!isOpen) return;
            isOpen = false;
            soundPanelOpen = false;

            if (overlayEl) {
                overlayEl.classList.add("hidden");
                overlayEl.querySelector("#fmSoundDrawer").classList.add("hidden");
            }
            document.body.classList.remove("focus-mode-active");
            clearInterval(clockInterval);
            clockInterval = null;

            // Optional fade-out ambient audio when exiting focus mode (never interrupts timer!)
            const prefs = getPrefs();
            if (prefs.fadeOutOnExit && AudioEngine && AudioEngine.getState().playingCount > 0) {
                AudioEngine.pauseAll({ fade: true });
            }

            if (document.fullscreenElement && document.exitFullscreen) {
                document.exitFullscreen().catch(() => {});
            }
        }

        // Subscribe to live timer & audio updates
        const timerBridge = getTimerBridge();
        if (timerBridge && typeof timerBridge.subscribe === "function") {
            timerBridge.subscribe((timerState) => {
                if (isOpen) syncWithTimer(timerState);
            });
        }

        if (AudioEngine) {
            AudioEngine.subscribe(() => {
                if (isOpen && soundPanelOpen) renderSoundDrawer();
            });
        }

        document.addEventListener("keydown", handleKeyDown);

        return {
            enter,
            exit,
            isOpen: () => isOpen,
            syncWithTimer,
            syncAppearancePrefs
        };
    }

    global.FocusMantraFocusMode = { create: createFocusMode };
})(window);
