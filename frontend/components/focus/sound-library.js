/**
 * FocusMantra SoundLibrary Component (Feature 3 - Module 1)
 * Displays categorized ambient sound cards with search, filters, favorites,
 * recently played, play/pause/stop, add-to-mixer, volume slider, loading & error states.
 */

(function initSoundLibraryComponent(global) {
    "use strict";

    function createSoundLibrary(container, options = {}) {
        const AudioEngine = global.FocusMantraAudioEngine;
        const state = {
            category: "All",
            search: ""
        };

        const CATEGORIES = ["All", "Nature", "Background Noise", "Environment", "Instrumental", "Favorites", "Recent"];

        function getPrefs() {
            return options.getPreferences ? options.getPreferences() : { favorites: [], recentlyPlayed: [] };
        }

        function onSelectSoundPlayed(soundId) {
            if (options.onSoundPlayed) options.onSoundPlayed(soundId);
        }

        function onToggleFavorite(soundId) {
            if (options.onToggleFavorite) options.onToggleFavorite(soundId);
        }

        function render() {
            if (!container) return;
            const audio = AudioEngine.getState();
            const prefs = getPrefs();
            const favSet = new Set(prefs.favorites || []);
            const recentIds = (prefs.recentlyPlayed || []).map((r) => (typeof r === "string" ? r : r.soundId));
            const layerMap = new Map(audio.layers.map((l) => [l.soundId, l]));

            // Build shell once to keep search input focus intact
            let grid = container.querySelector(".sound-cards-grid");
            let tabsBar = container.querySelector(".sound-category-tabs");
            let playingSummary = container.querySelector(".sound-library-playing-banner");

            if (!grid) {
                container.innerHTML = "";

                const controls = document.createElement("div");
                controls.className = "sound-library-controls";

                const searchWrap = document.createElement("div");
                searchWrap.className = "task-search-box";
                searchWrap.innerHTML = `<span class="search-icon" aria-hidden="true">⌕</span>`;
                const searchInput = document.createElement("input");
                searchInput.type = "search";
                searchInput.className = "task-search-input";
                searchInput.placeholder = "Search ambient sounds (e.g., Rain, Fireplace, Piano)...";
                searchInput.setAttribute("aria-label", "Search ambient sounds");
                searchInput.value = state.search;
                searchInput.addEventListener("input", (e) => {
                    state.search = e.target.value;
                    render();
                });
                searchWrap.appendChild(searchInput);

                tabsBar = document.createElement("div");
                tabsBar.className = "sound-category-tabs";
                tabsBar.setAttribute("role", "tablist");

                playingSummary = document.createElement("div");
                playingSummary.className = "sound-library-playing-banner hidden";

                grid = document.createElement("div");
                grid.className = "sound-cards-grid";

                controls.append(searchWrap, tabsBar);
                container.append(controls, playingSummary, grid);
            }

            // Update category pills
            tabsBar.innerHTML = "";
            CATEGORIES.forEach((cat) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `filter-pill${state.category === cat ? " active" : ""}`;
                btn.textContent = cat;
                if (cat === "Favorites" && favSet.size > 0) {
                    const count = document.createElement("span");
                    count.className = "pill-count";
                    count.textContent = String(favSet.size);
                    btn.appendChild(count);
                }
                btn.addEventListener("click", () => {
                    state.category = cat;
                    render();
                });
                tabsBar.appendChild(btn);
            });

            // Currently playing summary
            const activePlaying = audio.layers.filter((l) => l.playing);
            if (activePlaying.length > 0) {
                playingSummary.classList.remove("hidden");
                playingSummary.innerHTML = "";
                const label = document.createElement("span");
                label.textContent = `♪ Now Playing: ${activePlaying.map((l) => l.name).join(" + ")}`;
                const stopBtn = document.createElement("button");
                stopBtn.type = "button";
                stopBtn.className = "btn-ghost-sm";
                stopBtn.textContent = "Stop All";
                stopBtn.addEventListener("click", () => AudioEngine.stopAll(true));
                playingSummary.append(label, stopBtn);
            } else {
                playingSummary.classList.add("hidden");
            }

            // Filter catalog
            const query = state.search.trim().toLowerCase();
            let items = [...audio.catalog];

            if (state.category === "Favorites") {
                items = items.filter((s) => favSet.has(s.id));
            } else if (state.category === "Recent") {
                const byId = new Map(items.map((s) => [s.id, s]));
                items = recentIds.map((id) => byId.get(id)).filter(Boolean);
            } else if (state.category !== "All") {
                items = items.filter((s) => s.category === state.category);
            }

            if (query) {
                items = items.filter((s) =>
                    `${s.name} ${s.category} ${s.description}`.toLowerCase().includes(query)
                );
            }

            grid.innerHTML = "";
            if (items.length === 0) {
                const empty = document.createElement("div");
                empty.className = "empty-state";
                empty.style.gridColumn = "1 / -1";
                empty.innerHTML = `
                    <div class="empty-state-icon">♪</div>
                    <h3>No sounds found</h3>
                    <p>${
                        state.category === "Favorites"
                            ? "Tap the ★ icon on any ambient sound card to save your favorites."
                            : state.category === "Recent"
                                ? "Play any ambient sound and it will appear in your recently played list."
                                : "Try a different search term or category."
                    }</p>
                `;
                grid.appendChild(empty);
                return;
            }

            const fragment = document.createDocumentFragment();
            items.forEach((sound) => {
                const layer = layerMap.get(sound.id);
                const isPlaying = Boolean(layer && layer.playing);
                const isPausedInMixer = Boolean(layer && !layer.playing);
                const isLoading = audio.loadingIds.includes(sound.id);
                const errorMsg = audio.errors[sound.id];
                const isFav = favSet.has(sound.id);
                const volumeVal = layer ? layer.volume : (sound.defaultVolume || 55);

                const card = document.createElement("div");
                card.className = `sound-card${isPlaying ? " is-playing" : ""}${isPausedInMixer ? " is-loaded" : ""}`;

                const head = document.createElement("div");
                head.className = "sound-card-head";

                const thumb = document.createElement("div");
                thumb.className = "sound-thumb";
                thumb.textContent = sound.thumbnail;

                const meta = document.createElement("div");
                meta.className = "sound-card-meta";
                const title = document.createElement("h4");
                title.textContent = sound.name;
                const catTag = document.createElement("span");
                catTag.className = "sound-category-pill";
                catTag.textContent = sound.category;
                meta.append(title, catTag);

                const favBtn = document.createElement("button");
                favBtn.type = "button";
                favBtn.className = `sound-fav-btn${isFav ? " active" : ""}`;
                favBtn.textContent = isFav ? "★" : "☆";
                favBtn.title = isFav ? "Remove from favorites" : "Add to favorites";
                favBtn.setAttribute("aria-label", favBtn.title);
                favBtn.addEventListener("click", () => onToggleFavorite(sound.id));

                head.append(thumb, meta, favBtn);

                const desc = document.createElement("p");
                desc.className = "sound-card-desc";
                desc.textContent = sound.description;

                const controlsRow = document.createElement("div");
                controlsRow.className = "sound-card-actions";

                const playBtn = document.createElement("button");
                playBtn.type = "button";
                playBtn.className = `sound-play-btn${isPlaying ? " active" : ""}`;
                playBtn.disabled = isLoading;
                playBtn.textContent = isLoading
                    ? "Loading..."
                    : isPlaying
                        ? "⏸ Pause"
                        : isPausedInMixer
                            ? "▶ Resume"
                            : "▶ Play";
                playBtn.addEventListener("click", async () => {
                    if (isPlaying) {
                        AudioEngine.pauseSound(sound.id);
                    } else {
                        const ok = await AudioEngine.playSound(sound.id, volumeVal);
                        if (ok) onSelectSoundPlayed(sound.id);
                    }
                });

                const stopBtn = document.createElement("button");
                stopBtn.type = "button";
                stopBtn.className = "btn-ghost-sm";
                stopBtn.textContent = "■";
                stopBtn.title = "Stop and remove from mixer";
                stopBtn.disabled = !layer;
                stopBtn.addEventListener("click", () => AudioEngine.removeSound(sound.id, true));

                controlsRow.append(playBtn, stopBtn);

                const volRow = document.createElement("div");
                volRow.className = "sound-vol-row";
                const volSlider = document.createElement("input");
                volSlider.type = "range";
                volSlider.min = "0";
                volSlider.max = "100";
                volSlider.value = String(volumeVal);
                volSlider.setAttribute("aria-label", `${sound.name} volume`);
                const volValue = document.createElement("span");
                volValue.className = "sound-vol-val";
                volValue.textContent = `${volumeVal}%`;

                volSlider.addEventListener("input", (e) => {
                    const v = Number(e.target.value);
                    volValue.textContent = `${v}%`;
                    if (layer) {
                        AudioEngine.setSoundVolume(sound.id, v);
                    } else {
                        sound.defaultVolume = v;
                    }
                });
                volRow.append(volSlider, volValue);

                card.append(head, desc, controlsRow, volRow);

                if (errorMsg) {
                    const errEl = document.createElement("div");
                    errEl.className = "sound-error-msg";
                    errEl.textContent = `⚠ ${errorMsg}`;
                    card.appendChild(errEl);
                }

                fragment.appendChild(card);
            });

            grid.appendChild(fragment);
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

    global.FocusMantraSoundLibrary = { create: createSoundLibrary };
})(window);
