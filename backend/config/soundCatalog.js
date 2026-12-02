/**
 * FocusMantra Centralized Ambient Sound Library Configuration
 * All audio assets are original CC0/MIT synthesized loopable WAV files hosted locally under /assets/audio/.
 */

const SOUND_CATEGORIES = ["Nature", "Background Noise", "Environment", "Instrumental"];

const SOUND_CATALOG = [
    // --- NATURE ---
    {
        id: "rain",
        name: "Rain",
        category: "Nature",
        audioUrl: "/assets/audio/rain.wav",
        thumbnail: "🌧",
        description: "Steady gentle rainfall with soft droplet textures for deep focus.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 60,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "forest",
        name: "Forest",
        category: "Nature",
        audioUrl: "/assets/audio/forest.wav",
        thumbnail: "🌲",
        description: "Calm woodland breeze moving softly through pine canopy.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 55,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "ocean-waves",
        name: "Ocean Waves",
        category: "Nature",
        audioUrl: "/assets/audio/ocean-waves.wav",
        thumbnail: "🌊",
        description: "Rhythmic coastal swells and gentle foamy shoreline wash.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 60,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "waterfall",
        name: "Waterfall",
        category: "Nature",
        audioUrl: "/assets/audio/waterfall.wav",
        thumbnail: "💧",
        description: "Continuous cascading water soundscape that masks distractions.",
        duration: 6,
        isLoopable: true,
        defaultVolume: 50,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "birds",
        name: "Birds",
        category: "Nature",
        audioUrl: "/assets/audio/birds.wav",
        thumbnail: "🐦",
        description: "Light morning birdsong floating over calm outdoor air.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 45,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "thunderstorm",
        name: "Thunderstorm",
        category: "Nature",
        audioUrl: "/assets/audio/thunderstorm.wav",
        thumbnail: "⛈",
        description: "Steady rain paired with distant rolling low-frequency thunder.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 35,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },

    // --- BACKGROUND NOISE ---
    {
        id: "white-noise",
        name: "White Noise",
        category: "Background Noise",
        audioUrl: "/assets/audio/white-noise.wav",
        thumbnail: "〰",
        description: "Clean broadband acoustic masking for noisy workspaces.",
        duration: 6,
        isLoopable: true,
        defaultVolume: 35,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "pink-noise",
        name: "Pink Noise",
        category: "Background Noise",
        audioUrl: "/assets/audio/pink-noise.wav",
        thumbnail: "∿",
        description: "Warm, balanced 1/f acoustic spectrum ideal for reading & coding.",
        duration: 6,
        isLoopable: true,
        defaultVolume: 45,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "brown-noise",
        name: "Brown Noise",
        category: "Background Noise",
        audioUrl: "/assets/audio/brown-noise.wav",
        thumbnail: "≋",
        description: "Deep, soothing low-frequency rumble to calm racing thoughts.",
        duration: 6,
        isLoopable: true,
        defaultVolume: 50,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },

    // --- ENVIRONMENT ---
    {
        id: "coffee-shop",
        name: "Coffee Shop",
        category: "Environment",
        audioUrl: "/assets/audio/coffee-shop.wav",
        thumbnail: "☕",
        description: "Cozy café room ambience with warm murmur and soft ceramic clinks.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 55,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "library",
        name: "Library",
        category: "Environment",
        audioUrl: "/assets/audio/library.wav",
        thumbnail: "📚",
        description: "Hushed study hall room tone with subtle distant page turns.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 50,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "fireplace",
        name: "Fireplace",
        category: "Environment",
        audioUrl: "/assets/audio/fireplace.wav",
        thumbnail: "🔥",
        description: "Warm hearth rumble with cozy crackling timber embers.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 50,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "gentle-wind",
        name: "Gentle Wind",
        category: "Environment",
        audioUrl: "/assets/audio/gentle-wind.wav",
        thumbnail: "🌬",
        description: "Soft flowing breeze swells for tranquil mental clarity.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 45,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },

    // --- INSTRUMENTAL ---
    {
        id: "soft-piano",
        name: "Soft Piano",
        category: "Instrumental",
        audioUrl: "/assets/audio/soft-piano.wav",
        thumbnail: "🎹",
        description: "Gentle felt-piano harmonic arpeggios designed for flow states.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 50,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    },
    {
        id: "ambient-instrumental",
        name: "Ambient Instrumental",
        category: "Instrumental",
        audioUrl: "/assets/audio/ambient-instrumental.wav",
        thumbnail: "🎼",
        description: "Lush, slow-breathing synth pad harmonies for deep concentration.",
        duration: 8,
        isLoopable: true,
        defaultVolume: 45,
        license: "Original FocusMantra Audio Asset (CC0 / MIT)"
    }
];

const BUILTIN_PRESETS = [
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

const SOUND_ID_SET = new Set(SOUND_CATALOG.map((s) => s.id));

function isValidSoundId(id) {
    return typeof id === "string" && SOUND_ID_SET.has(id);
}

module.exports = {
    SOUND_CATEGORIES,
    SOUND_CATALOG,
    BUILTIN_PRESETS,
    isValidSoundId
};
