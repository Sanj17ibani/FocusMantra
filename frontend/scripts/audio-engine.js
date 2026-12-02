/**
 * FocusMantra Web Audio API Multi-Layer Ambient Sound Engine (Feature 3 - Modules 1 & 2)
 *
 * Features:
 *  - Single shared AudioContext created lazily on explicit user interaction (autoplay-safe)
 *  - Decodes & caches local loopable WAV files from centralized sound metadata
 *  - Independent GainNode per sound layer + Master GainNode
 *  - Smooth linearRampToValueAtTime fade-in, fade-out & volume transitions
 *  - Simultaneous multi-layer playback, mute/unmute, pause/resume (for break automation), and cleanup
 *  - Graceful handling of missing or undecodable audio files
 */

(function initAudioEngine(global) {
    "use strict";

    // Offline fallback catalog (kept in sync with backend/config/soundCatalog.js)
    const FALLBACK_SOUNDS = [
        { id: "rain", name: "Rain", category: "Nature", audioUrl: "/assets/audio/rain.wav", thumbnail: "🌧", description: "Steady gentle rainfall with soft droplet textures for deep focus.", duration: 8, isLoopable: true, defaultVolume: 60 },
        { id: "forest", name: "Forest", category: "Nature", audioUrl: "/assets/audio/forest.wav", thumbnail: "🌲", description: "Calm woodland breeze moving softly through pine canopy.", duration: 8, isLoopable: true, defaultVolume: 55 },
        { id: "ocean-waves", name: "Ocean Waves", category: "Nature", audioUrl: "/assets/audio/ocean-waves.wav", thumbnail: "🌊", description: "Rhythmic coastal swells and gentle foamy shoreline wash.", duration: 8, isLoopable: true, defaultVolume: 60 },
        { id: "waterfall", name: "Waterfall", category: "Nature", audioUrl: "/assets/audio/waterfall.wav", thumbnail: "💧", description: "Continuous cascading water soundscape that masks distractions.", duration: 6, isLoopable: true, defaultVolume: 50 },
        { id: "birds", name: "Birds", category: "Nature", audioUrl: "/assets/audio/birds.wav", thumbnail: "🐦", description: "Light morning birdsong floating over calm outdoor air.", duration: 8, isLoopable: true, defaultVolume: 45 },
        { id: "thunderstorm", name: "Thunderstorm", category: "Nature", audioUrl: "/assets/audio/thunderstorm.wav", thumbnail: "⛈", description: "Steady rain paired with distant rolling low-frequency thunder.", duration: 8, isLoopable: true, defaultVolume: 35 },
        { id: "white-noise", name: "White Noise", category: "Background Noise", audioUrl: "/assets/audio/white-noise.wav", thumbnail: "〰", description: "Clean broadband acoustic masking for noisy workspaces.", duration: 6, isLoopable: true, defaultVolume: 35 },
        { id: "pink-noise", name: "Pink Noise", category: "Background Noise", audioUrl: "/assets/audio/pink-noise.wav", thumbnail: "∿", description: "Warm, balanced 1/f acoustic spectrum ideal for reading & coding.", duration: 6, isLoopable: true, defaultVolume: 45 },
        { id: "brown-noise", name: "Brown Noise", category: "Background Noise", audioUrl: "/assets/audio/brown-noise.wav", thumbnail: "≋", description: "Deep, soothing low-frequency rumble to calm racing thoughts.", duration: 6, isLoopable: true, defaultVolume: 50 },
        { id: "coffee-shop", name: "Coffee Shop", category: "Environment", audioUrl: "/assets/audio/coffee-shop.wav", thumbnail: "☕", description: "Cozy café room ambience with warm murmur and soft ceramic clinks.", duration: 8, isLoopable: true, defaultVolume: 55 },
        { id: "library", name: "Library", category: "Environment", audioUrl: "/assets/audio/library.wav", thumbnail: "📚", description: "Hushed study hall room tone with subtle distant page turns.", duration: 8, isLoopable: true, defaultVolume: 50 },
        { id: "fireplace", name: "Fireplace", category: "Environment", audioUrl: "/assets/audio/fireplace.wav", thumbnail: "🔥", description: "Warm hearth rumble with cozy crackling timber embers.", duration: 8, isLoopable: true, defaultVolume: 50 },
        { id: "gentle-wind", name: "Gentle Wind", category: "Environment", audioUrl: "/assets/audio/gentle-wind.wav", thumbnail: "🌬", description: "Soft flowing breeze swells for tranquil mental clarity.", duration: 8, isLoopable: true, defaultVolume: 45 },
        { id: "soft-piano", name: "Soft Piano", category: "Instrumental", audioUrl: "/assets/audio/soft-piano.wav", thumbnail: "🎹", description: "Gentle felt-piano harmonic arpeggios designed for flow states.", duration: 8, isLoopable: true, defaultVolume: 50 },
        { id: "ambient-instrumental", name: "Ambient Instrumental", category: "Instrumental", audioUrl: "/assets/audio/ambient-instrumental.wav", thumbnail: "🎼", description: "Lush, slow-breathing synth pad harmonies for deep concentration.", duration: 8, isLoopable: true, defaultVolume: 45 }
    ];

    const FALLBACK_BUILTIN_PRESETS = [
        {
            id: "builtin-rainy-study",
            name: "Rainy Study Session",
            description: "Cozy rain, distant thunder, and a warm crackling hearth.",
            isBuiltin: true,
            sounds: [
                { soundId: "rain", volume: 60 },
                { soundId: "thunderstorm", volume: 20 },
                { soundId: "fireplace", volume: 40 }
            ]
        },
        {
            id: "builtin-cafe-focus",
            name: "Morning Coffee Shop",
            description: "Café ambience blended with soft piano and gentle rain.",
            isBuiltin: true,
            sounds: [
                { soundId: "coffee-shop", volume: 55 },
                { soundId: "soft-piano", volume: 40 },
                { soundId: "rain", volume: 25 }
            ]
        },
        {
            id: "builtin-deep-work",
            name: "Deep Work Sanctuary",
            description: "Brown noise foundation with subtle ambient harmonic pad.",
            isBuiltin: true,
            sounds: [
                { soundId: "brown-noise", volume: 45 },
                { soundId: "ambient-instrumental", volume: 35 }
            ]
        }
    ];

    const FADE_IN_SEC = 0.45;
    const FADE_OUT_SEC = 0.4;
    const RAMP_SEC = 0.08;

    let audioCtx = null;
    let masterGain = null;
    let catalog = [...FALLBACK_SOUNDS];
    let builtinPresets = [...FALLBACK_BUILTIN_PRESETS];
    let masterVolume = 75; // 0..100
    let isMasterMuted = false;
    let isAllPaused = false;
    let pausedByBreak = false;

    const bufferCache = new Map(); // soundId -> AudioBuffer
    const loadingSet = new Set(); // soundId currently loading
    const errorMap = new Map(); // soundId -> error message
    const layers = new Map(); // soundId -> { sound, source, gainNode, volume, muted, playing }
    const listeners = new Set();

    function resolveAssetUrl(audioUrl) {
        if (!audioUrl) return "";
        if (/^https?:\/\//.test(audioUrl)) return audioUrl;
        const base = global.FocusMantraAPI && global.FocusMantraAPI.baseUrl ? global.FocusMantraAPI.baseUrl : "";
        if (base) return `${base}${audioUrl}`;
        // Support opening from /pages/focus-environment.html cleanly
        if (window.location.pathname.includes("/pages/") && audioUrl.startsWith("/assets/")) {
            return `..${audioUrl}`;
        }
        return audioUrl;
    }

    function ensureAudioContext() {
        if (!audioCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) {
                throw new Error("Web Audio API is not supported in this browser.");
            }
            audioCtx = new Ctx();
            masterGain = audioCtx.createGain();
            masterGain.gain.setValueAtTime(isMasterMuted ? 0 : masterVolume / 100, audioCtx.currentTime);
            masterGain.connect(audioCtx.destination);
        }
        if (audioCtx.state === "suspended") {
            audioCtx.resume().catch(() => {});
        }
        return audioCtx;
    }

    function emit() {
        const snapshot = getState();
        listeners.forEach((fn) => {
            try {
                fn(snapshot);
            } catch (_err) {
                // Keep engine resilient
            }
        });
    }

    async function loadCatalog() {
        try {
            if (global.FocusMantraAPI && global.FocusMantraAPI.focus) {
                const res = await global.FocusMantraAPI.focus.getSounds();
                if (res && res.success && res.data && Array.isArray(res.data.sounds) && res.data.sounds.length > 0) {
                    catalog = res.data.sounds;
                    if (Array.isArray(res.data.builtinPresets)) {
                        builtinPresets = res.data.builtinPresets;
                    }
                }
            }
        } catch (_err) {
            // Fall back cleanly to built-in catalog metadata
        }
        emit();
        return catalog;
    }

    function getSoundMeta(soundId) {
        return catalog.find((s) => s.id === soundId) || null;
    }

    async function fetchAndDecodeBuffer(sound) {
        if (bufferCache.has(sound.id)) {
            return bufferCache.get(sound.id);
        }

        loadingSet.add(sound.id);
        errorMap.delete(sound.id);
        emit();

        try {
            const ctx = ensureAudioContext();
            const url = resolveAssetUrl(sound.audioUrl);
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Audio file unavailable (${response.status})`);
            }
            const arrayBuffer = await response.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arrayBuffer);
            bufferCache.set(sound.id, decoded);
            return decoded;
        } catch (err) {
            const msg = err && err.message ? err.message : "Failed to load ambient audio.";
            errorMap.set(sound.id, msg);
            throw err;
        } finally {
            loadingSet.delete(sound.id);
            emit();
        }
    }

    function startBufferNode(layer, buffer, fadeIn = true) {
        const ctx = ensureAudioContext();
        stopBufferNodeOnly(layer);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = layer.sound.isLoopable !== false;

        const gainNode = ctx.createGain();
        const targetGain = layer.muted ? 0 : Math.max(0, Math.min(1, layer.volume / 100));
        const now = ctx.currentTime;

        if (fadeIn && targetGain > 0) {
            gainNode.gain.setValueAtTime(0.0001, now);
            gainNode.gain.linearRampToValueAtTime(targetGain, now + FADE_IN_SEC);
        } else {
            gainNode.gain.setValueAtTime(targetGain, now);
        }

        source.connect(gainNode);
        gainNode.connect(masterGain);
        source.start(0);

        layer.source = source;
        layer.gainNode = gainNode;
        layer.playing = true;
    }

    function stopBufferNodeOnly(layer, withFade = false) {
        if (!layer.source) return;
        const src = layer.source;
        const gain = layer.gainNode;
        layer.source = null;
        layer.gainNode = null;
        layer.playing = false;

        if (withFade && audioCtx && gain) {
            try {
                const now = audioCtx.currentTime;
                gain.gain.cancelScheduledValues(now);
                gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
                gain.gain.linearRampToValueAtTime(0.0001, now + FADE_OUT_SEC);
                setTimeout(() => {
                    try {
                        src.stop();
                        src.disconnect();
                        gain.disconnect();
                    } catch (_e) {
                        // Already stopped
                    }
                }, Math.round(FADE_OUT_SEC * 1000) + 40);
                return;
            } catch (_err) {
                // Fallback immediate stop
            }
        }

        try {
            src.stop();
            src.disconnect();
        } catch (_e) {
            // Ignore
        }
        if (gain) {
            try {
                gain.disconnect();
            } catch (_e) {
                // Ignore
            }
        }
    }

    /**
     * Plays (or adds & plays) an ambient sound layer without duplicating active nodes.
     */
    async function playSound(soundId, volumeOverride = null, options = {}) {
        const sound = getSoundMeta(soundId);
        if (!sound) return false;

        let layer = layers.get(soundId);
        const targetVol = volumeOverride !== null && volumeOverride !== undefined
            ? Math.max(0, Math.min(100, Math.round(Number(volumeOverride))))
            : (layer ? layer.volume : (sound.defaultVolume || 55));

        if (!layer) {
            layer = {
                sound,
                source: null,
                gainNode: null,
                volume: targetVol,
                muted: Boolean(options.muted),
                playing: false
            };
            layers.set(soundId, layer);
        } else {
            layer.volume = targetVol;
            if (options.muted !== undefined) layer.muted = Boolean(options.muted);
        }

        // Prevent duplicate playback for the same sound
        if (layer.playing && layer.source) {
            setSoundVolume(soundId, layer.volume);
            emit();
            return true;
        }

        try {
            const buffer = await fetchAndDecodeBuffer(sound);
            // Layer may have been removed while decoding
            if (!layers.has(soundId)) return false;
            isAllPaused = false;
            pausedByBreak = false;
            startBufferNode(layer, buffer, true);
            emit();
            return true;
        } catch (_err) {
            layers.delete(soundId);
            emit();
            return false;
        }
    }

    function pauseSound(soundId) {
        const layer = layers.get(soundId);
        if (!layer || !layer.playing) return;
        stopBufferNodeOnly(layer, true);
        emit();
    }

    async function resumeSound(soundId) {
        const layer = layers.get(soundId);
        if (!layer) return false;
        if (layer.playing) return true;
        return playSound(soundId, layer.volume, { muted: layer.muted });
    }

    function toggleSound(soundId, volumeOverride = null) {
        const layer = layers.get(soundId);
        if (layer && layer.playing) {
            pauseSound(soundId);
            return Promise.resolve(false);
        }
        return playSound(soundId, volumeOverride);
    }

    function removeSound(soundId, withFade = true) {
        const layer = layers.get(soundId);
        if (!layer) return;
        stopBufferNodeOnly(layer, withFade);
        layers.delete(soundId);
        if (layers.size === 0) {
            isAllPaused = false;
            pausedByBreak = false;
        }
        emit();
    }

    function setSoundVolume(soundId, volumePercent) {
        const vol = Math.max(0, Math.min(100, Math.round(Number(volumePercent) || 0)));
        const layer = layers.get(soundId);
        if (!layer) return;
        layer.volume = vol;

        if (audioCtx && layer.gainNode) {
            const now = audioCtx.currentTime;
            const gainTarget = layer.muted ? 0 : vol / 100;
            layer.gainNode.gain.cancelScheduledValues(now);
            layer.gainNode.gain.setValueAtTime(layer.gainNode.gain.value, now);
            layer.gainNode.gain.linearRampToValueAtTime(gainTarget, now + RAMP_SEC);
        }
        emit();
    }

    function toggleMuteSound(soundId) {
        const layer = layers.get(soundId);
        if (!layer) return;
        layer.muted = !layer.muted;
        setSoundVolume(soundId, layer.volume);
    }

    function setMasterVolume(volumePercent) {
        masterVolume = Math.max(0, Math.min(100, Math.round(Number(volumePercent) || 0)));
        if (audioCtx && masterGain) {
            const now = audioCtx.currentTime;
            const target = isMasterMuted ? 0 : masterVolume / 100;
            masterGain.gain.cancelScheduledValues(now);
            masterGain.gain.setValueAtTime(masterGain.gain.value, now);
            masterGain.gain.linearRampToValueAtTime(target, now + RAMP_SEC);
        }
        emit();
    }

    function toggleMasterMute() {
        isMasterMuted = !isMasterMuted;
        setMasterVolume(masterVolume);
    }

    function pauseAll(options = {}) {
        let pausedAny = false;
        layers.forEach((layer) => {
            if (layer.playing) {
                stopBufferNodeOnly(layer, options.fade !== false);
                pausedAny = true;
            }
        });
        if (pausedAny) {
            isAllPaused = true;
            if (options.reason === "break") pausedByBreak = true;
        }
        emit();
        return pausedAny;
    }

    async function resumeAll() {
        if (layers.size === 0) return false;
        isAllPaused = false;
        pausedByBreak = false;
        const tasks = [];
        layers.forEach((layer, soundId) => {
            if (!layer.playing) {
                tasks.push(playSound(soundId, layer.volume, { muted: layer.muted }));
            }
        });
        await Promise.all(tasks);
        emit();
        return true;
    }

    function stopAll(withFade = true) {
        layers.forEach((layer) => {
            stopBufferNodeOnly(layer, withFade);
        });
        layers.clear();
        isAllPaused = false;
        pausedByBreak = false;
        emit();
    }

    async function loadPreset(presetSounds) {
        if (!Array.isArray(presetSounds) || presetSounds.length === 0) return false;
        stopAll(false);
        const promises = presetSounds.map((item) =>
            playSound(item.soundId, item.volume, { muted: Boolean(item.muted) })
        );
        await Promise.all(promises);
        emit();
        return true;
    }

    function cleanup() {
        stopAll(false);
        if (audioCtx && audioCtx.state !== "closed") {
            audioCtx.close().catch(() => {});
        }
        audioCtx = null;
        masterGain = null;
    }

    function getState() {
        const activeLayers = Array.from(layers.values()).map((l) => ({
            soundId: l.sound.id,
            name: l.sound.name,
            category: l.sound.category,
            thumbnail: l.sound.thumbnail,
            volume: l.volume,
            muted: l.muted,
            playing: l.playing
        }));

        return {
            catalog,
            builtinPresets,
            layers: activeLayers,
            playingCount: activeLayers.filter((l) => l.playing).length,
            masterVolume,
            isMasterMuted,
            isAllPaused,
            pausedByBreak,
            loadingIds: Array.from(loadingSet),
            errors: Object.fromEntries(errorMap.entries())
        };
    }

    function subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
    }

    window.addEventListener("beforeunload", cleanup);

    global.FocusMantraAudioEngine = {
        loadCatalog,
        getSoundMeta,
        playSound,
        pauseSound,
        resumeSound,
        toggleSound,
        removeSound,
        setSoundVolume,
        toggleMuteSound,
        setMasterVolume,
        toggleMasterMute,
        pauseAll,
        resumeAll,
        stopAll,
        loadPreset,
        cleanup,
        getState,
        subscribe
    };
})(window);
