/**
 * FocusMantra SoundMixer & SoundPresetManager Component (Feature 3 - Module 2)
 * Multi-layer ambient mixing deck with master volume, per-layer gain & mute,
 * quick sound addition, built-in presets, and user-saved cloud/local presets.
 */

(function initSoundMixerComponent(global) {
    "use strict";

    function createSoundMixer(container, options = {}) {
        const AudioEngine = global.FocusMantraAudioEngine;

        function getUserPresets() {
            return options.getUserPresets ? options.getUserPresets() : [];
        }

        function render() {
            if (!container) return;
            const audio = AudioEngine.getState();
            const userPresets = getUserPresets();
            const activeIds = new Set(audio.layers.map((l) => l.soundId));
            const availableToAdd = audio.catalog.filter((s) => !activeIds.has(s.id));

            container.innerHTML = "";

            // --- MASTER CONTROL BAR ---
            const masterBox = document.createElement("div");
            masterBox.className = "mixer-master-bar";

            const masterLeft = document.createElement("div");
            masterLeft.className = "mixer-master-left";
            const masterMuteBtn = document.createElement("button");
            masterMuteBtn.type = "button";
            masterMuteBtn.className = `btn-ghost-sm${audio.isMasterMuted ? " danger-text" : ""}`;
            masterMuteBtn.textContent = audio.isMasterMuted ? "🔇 Muted" : "🔊 Master";
            masterMuteBtn.addEventListener("click", () => AudioEngine.toggleMasterMute());

            const masterSlider = document.createElement("input");
            masterSlider.type = "range";
            masterSlider.min = "0";
            masterSlider.max = "100";
            masterSlider.value = String(audio.masterVolume);
            masterSlider.setAttribute("aria-label", "Master volume");
            const masterVal = document.createElement("span");
            masterVal.className = "sound-vol-val";
            masterVal.textContent = `${audio.masterVolume}%`;
            masterSlider.addEventListener("input", (e) => {
                const v = Number(e.target.value);
                masterVal.textContent = `${v}%`;
                AudioEngine.setMasterVolume(v);
                if (options.onMasterVolumeChange) options.onMasterVolumeChange(v);
            });
            masterLeft.append(masterMuteBtn, masterSlider, masterVal);

            const masterRight = document.createElement("div");
            masterRight.className = "mixer-master-actions";

            const pauseResumeBtn = document.createElement("button");
            pauseResumeBtn.type = "button";
            pauseResumeBtn.className = "btn-secondary";
            pauseResumeBtn.disabled = audio.layers.length === 0;
            pauseResumeBtn.textContent = audio.playingCount > 0 ? "⏸ Pause All" : "▶ Resume All";
            pauseResumeBtn.addEventListener("click", () => {
                if (audio.playingCount > 0) AudioEngine.pauseAll({ fade: true });
                else AudioEngine.resumeAll();
            });

            const resetBtn = document.createElement("button");
            resetBtn.type = "button";
            resetBtn.className = "btn-ghost";
            resetBtn.textContent = "Reset Mixer";
            resetBtn.addEventListener("click", () => {
                AudioEngine.stopAll(true);
                AudioEngine.setMasterVolume(75);
                if (options.onMasterVolumeChange) options.onMasterVolumeChange(75);
                if (options.notify) options.notify("Mixer reset to default.");
            });

            const stopAllBtn = document.createElement("button");
            stopAllBtn.type = "button";
            stopAllBtn.className = "btn-ghost danger-text";
            stopAllBtn.disabled = audio.layers.length === 0;
            stopAllBtn.textContent = "■ Stop All";
            stopAllBtn.addEventListener("click", () => AudioEngine.stopAll(true));

            masterRight.append(pauseResumeBtn, resetBtn, stopAllBtn);
            masterBox.append(masterLeft, masterRight);

            // --- ADD LAYER ROW ---
            const addRow = document.createElement("div");
            addRow.className = "mixer-add-row";
            const select = document.createElement("select");
            select.className = "form-control";
            select.setAttribute("aria-label", "Choose sound to add to mixer");
            if (availableToAdd.length === 0) {
                const opt = document.createElement("option");
                opt.value = "";
                opt.textContent = "All ambient sounds are already in the mixer";
                select.appendChild(opt);
                select.disabled = true;
            } else {
                availableToAdd.forEach((s) => {
                    const opt = document.createElement("option");
                    opt.value = s.id;
                    opt.textContent = `${s.thumbnail} ${s.name} (${s.category})`;
                    select.appendChild(opt);
                });
            }
            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "btn-primary";
            addBtn.textContent = "+ Add Layer";
            addBtn.disabled = availableToAdd.length === 0;
            addBtn.addEventListener("click", async () => {
                if (!select.value) return;
                const ok = await AudioEngine.playSound(select.value);
                if (ok && options.onSoundPlayed) options.onSoundPlayed(select.value);
            });
            addRow.append(select, addBtn);

            // --- ACTIVE SOUND LAYERS ---
            const layersSection = document.createElement("div");
            layersSection.className = "mixer-layers-list";

            if (audio.layers.length === 0) {
                layersSection.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-icon">🎚</div>
                        <h3>No active sound layers</h3>
                        <p>Add sounds above, play cards from the Sound Library, or load a preset like <strong>Rainy Study Session</strong> below.</p>
                    </div>
                `;
            } else {
                audio.layers.forEach((layer) => {
                    const row = document.createElement("div");
                    row.className = `mixer-layer-row${layer.playing ? " playing" : ""}`;

                    const titleCol = document.createElement("div");
                    titleCol.className = "mixer-layer-info";
                    const nameEl = document.createElement("strong");
                    nameEl.textContent = `${layer.thumbnail} ${layer.name}`;
                    const catEl = document.createElement("span");
                    catEl.textContent = layer.playing ? "Playing • Loop" : "Paused";
                    titleCol.append(nameEl, catEl);

                    const sliderWrap = document.createElement("div");
                    sliderWrap.className = "mixer-layer-slider";
                    const slider = document.createElement("input");
                    slider.type = "range";
                    slider.min = "0";
                    slider.max = "100";
                    slider.value = String(layer.volume);
                    slider.setAttribute("aria-label", `${layer.name} mix level`);
                    const pct = document.createElement("span");
                    pct.className = "sound-vol-val";
                    pct.textContent = `${layer.volume}%`;
                    slider.addEventListener("input", (e) => {
                        const v = Number(e.target.value);
                        pct.textContent = `${v}%`;
                        AudioEngine.setSoundVolume(layer.soundId, v);
                    });
                    sliderWrap.append(slider, pct);

                    const btns = document.createElement("div");
                    btns.className = "mixer-layer-actions";

                    const playPauseBtn = document.createElement("button");
                    playPauseBtn.type = "button";
                    playPauseBtn.className = "task-action-btn";
                    playPauseBtn.textContent = layer.playing ? "⏸" : "▶";
                    playPauseBtn.title = layer.playing ? "Pause layer" : "Resume layer";
                    playPauseBtn.addEventListener("click", () => {
                        if (layer.playing) AudioEngine.pauseSound(layer.soundId);
                        else AudioEngine.resumeSound(layer.soundId);
                    });

                    const muteBtn = document.createElement("button");
                    muteBtn.type = "button";
                    muteBtn.className = `task-action-btn${layer.muted ? " is-active" : ""}`;
                    muteBtn.textContent = layer.muted ? "🔇" : "🔊";
                    muteBtn.title = layer.muted ? "Unmute layer" : "Mute layer";
                    muteBtn.addEventListener("click", () => AudioEngine.toggleMuteSound(layer.soundId));

                    const removeBtn = document.createElement("button");
                    removeBtn.type = "button";
                    removeBtn.className = "task-action-btn delete-btn";
                    removeBtn.textContent = "×";
                    removeBtn.title = "Remove from mixer";
                    removeBtn.addEventListener("click", () => AudioEngine.removeSound(layer.soundId, true));

                    btns.append(playPauseBtn, muteBtn, removeBtn);
                    row.append(titleCol, sliderWrap, btns);
                    layersSection.appendChild(row);
                });
            }

            // --- SAVE CURRENT MIX AS PRESET ---
            const saveForm = document.createElement("form");
            saveForm.className = "mixer-save-preset-form";
            const nameInput = document.createElement("input");
            nameInput.type = "text";
            nameInput.className = "form-control";
            nameInput.maxLength = 60;
            nameInput.placeholder = "Save current mix as preset (e.g., Late Night Coding)...";
            nameInput.disabled = audio.layers.length === 0;

            const saveBtn = document.createElement("button");
            saveBtn.type = "submit";
            saveBtn.className = "btn-primary";
            saveBtn.textContent = "Save Preset";
            saveBtn.disabled = audio.layers.length === 0;

            saveForm.addEventListener("submit", async (e) => {
                e.preventDefault();
                const name = nameInput.value.trim();
                if (!name) {
                    if (options.notify) options.notify("Please enter a preset name.");
                    return;
                }
                const sounds = AudioEngine.getState().layers.map((l) => ({
                    soundId: l.soundId,
                    volume: l.volume,
                    muted: l.muted
                }));
                if (sounds.length === 0) return;

                saveBtn.disabled = true;
                saveBtn.textContent = "Saving...";
                try {
                    if (options.onSavePreset) {
                        await options.onSavePreset({ name, description: `${sounds.length} mixed layer(s)`, sounds });
                    }
                    nameInput.value = "";
                } finally {
                    saveBtn.disabled = false;
                    saveBtn.textContent = "Save Preset";
                }
            });
            saveForm.append(nameInput, saveBtn);

            // --- PRESETS GRID (BUILT-IN + USER SAVED) ---
            const presetsHeading = document.createElement("h3");
            presetsHeading.className = "focus-subsection-title";
            presetsHeading.textContent = "Soundscape Presets";

            const presetsGrid = document.createElement("div");
            presetsGrid.className = "presets-grid";

            const allPresets = [
                ...audio.builtinPresets.map((p) => ({ ...p, isBuiltin: true })),
                ...userPresets.map((p) => ({ ...p, isBuiltin: false }))
            ];

            allPresets.forEach((preset) => {
                const card = document.createElement("div");
                card.className = "preset-card";

                const top = document.createElement("div");
                top.className = "preset-card-top";
                const title = document.createElement("strong");
                title.textContent = preset.name;
                const badge = document.createElement("span");
                badge.className = "sound-category-pill";
                badge.textContent = preset.isBuiltin ? "Starter" : "Saved";
                top.append(title, badge);

                const layersSummary = document.createElement("p");
                layersSummary.className = "preset-card-layers";
                layersSummary.textContent = (preset.sounds || [])
                    .map((item) => {
                        const meta = AudioEngine.getSoundMeta(item.soundId);
                        return `${meta ? meta.name : item.soundId}: ${item.volume}%`;
                    })
                    .join(" • ");

                const actions = document.createElement("div");
                actions.className = "preset-card-actions";

                const loadBtn = document.createElement("button");
                loadBtn.type = "button";
                loadBtn.className = "btn-primary btn-sm";
                loadBtn.textContent = "▶ Load Mix";
                loadBtn.addEventListener("click", async () => {
                    await AudioEngine.loadPreset(preset.sounds || []);
                    if (options.onPresetLoaded) options.onPresetLoaded(preset);
                });
                actions.appendChild(loadBtn);

                if (!preset.isBuiltin) {
                    const delBtn = document.createElement("button");
                    delBtn.type = "button";
                    delBtn.className = "btn-ghost-sm danger-text";
                    delBtn.textContent = "Delete";
                    delBtn.addEventListener("click", async () => {
                        if (!window.confirm(`Delete preset "${preset.name}"?`)) return;
                        if (options.onDeletePreset) await options.onDeletePreset(preset.id);
                    });
                    actions.appendChild(delBtn);
                }

                card.append(top, layersSummary, actions);
                presetsGrid.appendChild(card);
            });

            container.append(masterBox, addRow, layersSection, saveForm, presetsHeading, presetsGrid);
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

    global.FocusMantraSoundMixer = { create: createSoundMixer };
})(window);
