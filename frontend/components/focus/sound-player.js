/**
 * FocusMantra SoundPlayer Mini-Bar Component (Feature 3 - Module 1 & 2)
 * Docked floating ambient audio controller visible whenever sound layers are loaded.
 */

(function initSoundPlayerComponent(global) {
    "use strict";

    function createSoundPlayer(container, options = {}) {
        const AudioEngine = global.FocusMantraAudioEngine;

        function render() {
            if (!container) return;
            const state = AudioEngine.getState();

            if (state.layers.length === 0) {
                container.classList.add("hidden");
                container.innerHTML = "";
                return;
            }

            container.classList.remove("hidden");
            const activeNames = state.layers
                .map((l) => `${l.thumbnail} ${l.name}${l.muted ? " (Muted)" : ""}`)
                .join("  •  ");
            const anyPlaying = state.playingCount > 0;

            container.innerHTML = "";

            const bar = document.createElement("div");
            bar.className = "ambient-mini-bar";

            const info = document.createElement("div");
            info.className = "ambient-mini-info";
            const pulse = document.createElement("span");
            pulse.className = `ambient-mini-dot${anyPlaying ? " live" : ""}`;
            const text = document.createElement("span");
            text.className = "ambient-mini-text";
            text.textContent = activeNames;
            text.title = activeNames;
            info.append(pulse, text);

            const controls = document.createElement("div");
            controls.className = "ambient-mini-controls";

            const toggleBtn = document.createElement("button");
            toggleBtn.type = "button";
            toggleBtn.className = "btn-ghost-sm";
            toggleBtn.textContent = anyPlaying ? "⏸ Pause" : "▶ Resume";
            toggleBtn.addEventListener("click", () => {
                if (anyPlaying) AudioEngine.pauseAll({ fade: true });
                else AudioEngine.resumeAll();
            });

            const muteBtn = document.createElement("button");
            muteBtn.type = "button";
            muteBtn.className = "btn-ghost-sm";
            muteBtn.textContent = state.isMasterMuted ? "🔇" : "🔊";
            muteBtn.title = state.isMasterMuted ? "Unmute master volume" : "Mute master volume";
            muteBtn.addEventListener("click", () => AudioEngine.toggleMasterMute());

            const volSlider = document.createElement("input");
            volSlider.type = "range";
            volSlider.className = "ambient-mini-slider";
            volSlider.min = "0";
            volSlider.max = "100";
            volSlider.value = String(state.masterVolume);
            volSlider.setAttribute("aria-label", "Master ambient volume");
            volSlider.addEventListener("input", (e) => {
                const v = Number(e.target.value);
                AudioEngine.setMasterVolume(v);
                if (options.onMasterVolumeChange) options.onMasterVolumeChange(v);
            });

            const openMixerBtn = document.createElement("button");
            openMixerBtn.type = "button";
            openMixerBtn.className = "btn-ghost-sm";
            openMixerBtn.textContent = "Mixer";
            openMixerBtn.addEventListener("click", () => {
                if (options.onOpenMixer) options.onOpenMixer();
            });

            const stopBtn = document.createElement("button");
            stopBtn.type = "button";
            stopBtn.className = "btn-ghost-sm danger-text";
            stopBtn.textContent = "■";
            stopBtn.title = "Stop all ambient sounds";
            stopBtn.addEventListener("click", () => AudioEngine.stopAll(true));

            controls.append(toggleBtn, muteBtn, volSlider, openMixerBtn, stopBtn);
            bar.append(info, controls);
            container.appendChild(bar);
        }

        const unsub = AudioEngine.subscribe(render);
        render();

        return {
            render,
            destroy() {
                unsub();
            }
        };
    }

    global.FocusMantraSoundPlayer = { create: createSoundPlayer };
})(window);
