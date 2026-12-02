/**
 * FocusMantra Centralized Theme Manager (Feature 3 - Module 4)
 * Uses CSS custom properties (--focus-*) so zero duplicate theme stylesheets are needed.
 */

(function initThemeManager(global) {
    "use strict";

    const FONT_STACKS = {
        system: "Arial, Helvetica, sans-serif",
        geometric: "'Segoe UI', 'Trebuchet MS', Arial, sans-serif",
        serif: "Georgia, 'Times New Roman', serif",
        mono: "'Consolas', 'Courier New', monospace"
    };

    const DEFAULT_THEMES = [
        {
            id: "crimson",
            name: "Crimson Focus",
            description: "Signature FocusMantra dark-crimson glassmorphism.",
            colorMode: "dark",
            bgPrimary: "#030003",
            bgSecondary: "#420517",
            bgTertiary: "#170006",
            accent: "#ff315f",
            accentDark: "#bd1247",
            ring: "#ff3d70",
            buttonColor: "#ff315f",
            sphere1: "rgba(255, 0, 80, 0.65)",
            sphere2: "rgba(190, 0, 65, 0.55)",
            sphere3: "rgba(255, 40, 110, 0.35)",
            glow: "rgba(255, 20, 80, 0.20)"
        },
        {
            id: "midnight",
            name: "Midnight",
            description: "Deep obsidian black with electric sapphire blue.",
            colorMode: "dark",
            bgPrimary: "#020510",
            bgSecondary: "#0c1d4a",
            bgTertiary: "#071029",
            accent: "#3b82f6",
            accentDark: "#1d4ed8",
            ring: "#60a5fa",
            buttonColor: "#3b82f6",
            sphere1: "rgba(59, 130, 246, 0.58)",
            sphere2: "rgba(30, 64, 175, 0.50)",
            sphere3: "rgba(96, 165, 250, 0.30)",
            glow: "rgba(59, 130, 246, 0.18)"
        },
        {
            id: "forest",
            name: "Forest",
            description: "Calm pine-emerald sanctuary inspired by nature.",
            colorMode: "dark",
            bgPrimary: "#020b06",
            bgSecondary: "#0a3320",
            bgTertiary: "#051a10",
            accent: "#10b981",
            accentDark: "#047857",
            ring: "#34d399",
            buttonColor: "#10b981",
            sphere1: "rgba(16, 185, 129, 0.55)",
            sphere2: "rgba(4, 120, 87, 0.48)",
            sphere3: "rgba(52, 211, 153, 0.28)",
            glow: "rgba(16, 185, 129, 0.18)"
        },
        {
            id: "lavender",
            name: "Lavender",
            description: "Soft twilight violet & dreamy lavender glow.",
            colorMode: "dark",
            bgPrimary: "#080312",
            bgSecondary: "#2c1252",
            bgTertiary: "#150829",
            accent: "#a855f7",
            accentDark: "#7e22ce",
            ring: "#c084fc",
            buttonColor: "#a855f7",
            sphere1: "rgba(168, 85, 247, 0.58)",
            sphere2: "rgba(126, 34, 206, 0.48)",
            sphere3: "rgba(192, 132, 252, 0.30)",
            glow: "rgba(168, 85, 247, 0.18)"
        },
        {
            id: "minimal",
            name: "Minimal",
            description: "Clean monochrome slate for zero visual clutter.",
            colorMode: "dark",
            bgPrimary: "#0a0a0c",
            bgSecondary: "#232329",
            bgTertiary: "#141418",
            accent: "#e4e4e7",
            accentDark: "#71717a",
            ring: "#f4f4f5",
            buttonColor: "#52525b",
            sphere1: "rgba(255, 255, 255, 0.14)",
            sphere2: "rgba(161, 161, 170, 0.12)",
            sphere3: "rgba(212, 212, 216, 0.08)",
            glow: "rgba(255, 255, 255, 0.07)"
        },
        {
            id: "ocean",
            name: "Ocean",
            description: "Deep marine teal & luminous cyan wave gradients.",
            colorMode: "dark",
            bgPrimary: "#010d14",
            bgSecondary: "#063b52",
            bgTertiary: "#031e2c",
            accent: "#06b6d4",
            accentDark: "#0e7490",
            ring: "#22d3ee",
            buttonColor: "#06b6d4",
            sphere1: "rgba(6, 182, 212, 0.56)",
            sphere2: "rgba(14, 116, 144, 0.48)",
            sphere3: "rgba(34, 211, 238, 0.30)",
            glow: "rgba(6, 182, 212, 0.18)"
        }
    ];

    function hexToRgba(hex, alpha) {
        if (!/^#[0-9a-fA-F]{6}$/.test(hex || "")) {
            return `rgba(255, 49, 95, ${alpha})`;
        }
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function darkenHex(hex, factor = 0.72) {
        if (!/^#[0-9a-fA-F]{6}$/.test(hex || "")) return "#bd1247";
        const r = Math.max(0, Math.round(parseInt(hex.slice(1, 3), 16) * factor));
        const g = Math.max(0, Math.round(parseInt(hex.slice(3, 5), 16) * factor));
        const b = Math.max(0, Math.round(parseInt(hex.slice(5, 7), 16) * factor));
        return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
    }

    const listeners = new Set();

    let currentConfig = {
        selectedTheme: "crimson",
        colorMode: "dark",
        animationsEnabled: true,
        particlesEnabled: true,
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
        customThemes: []
    };

    function getAllThemes() {
        return [...DEFAULT_THEMES, ...(currentConfig.customThemes || [])];
    }

    function findThemeById(themeId) {
        return getAllThemes().find((t) => t.id === themeId) || DEFAULT_THEMES[0];
    }

    function getEffectiveTheme() {
        const base = findThemeById(currentConfig.selectedTheme);
        const ov = currentConfig.customOverrides || {};
        const colorMode = currentConfig.colorMode || base.colorMode || "dark";
        const accent = ov.accent || base.accent;
        const ring = ov.ring || base.ring || accent;
        const buttonColor = ov.buttonColor || base.buttonColor || accent;
        const bgPrimary = ov.bgPrimary || (colorMode === "light" ? "#f6f2f5" : base.bgPrimary);
        const bgSecondary = ov.bgSecondary || (colorMode === "light" ? "#ffe4ec" : base.bgSecondary);

        return {
            ...base,
            colorMode,
            bgPrimary,
            bgSecondary,
            bgTertiary: colorMode === "light" ? "#efe6ec" : base.bgTertiary || bgPrimary,
            accent,
            accentDark: ov.accent ? darkenHex(ov.accent, 0.72) : base.accentDark || darkenHex(accent, 0.72),
            ring,
            buttonColor,
            buttonDark: darkenHex(buttonColor, 0.72),
            sphere1: ov.accent ? hexToRgba(ov.accent, colorMode === "light" ? 0.25 : 0.6) : base.sphere1 || hexToRgba(accent, 0.55),
            sphere2: ov.bgSecondary ? hexToRgba(ov.bgSecondary, colorMode === "light" ? 0.32 : 0.52) : base.sphere2 || hexToRgba(bgSecondary, 0.48),
            sphere3: ov.ring ? hexToRgba(ov.ring, colorMode === "light" ? 0.2 : 0.34) : base.sphere3 || hexToRgba(ring, 0.32),
            glow: hexToRgba(accent, colorMode === "light" ? 0.14 : 0.20),
            typography: ov.typography || base.typography || "system",
            glassIntensity: ov.glassIntensity !== undefined ? Number(ov.glassIntensity) : (base.glassIntensity ?? 25),
            timerAnimStyle: ov.timerAnimStyle || base.timerAnimStyle || "smooth"
        };
    }

    function applyToDOM() {
        const root = document.documentElement;
        const t = getEffectiveTheme();
        const isLight = t.colorMode === "light";

        root.style.setProperty("--focus-bg-primary", t.bgPrimary);
        root.style.setProperty("--focus-bg-secondary", t.bgSecondary);
        root.style.setProperty("--focus-bg-tertiary", t.bgTertiary);
        root.style.setProperty("--focus-accent", t.accent);
        root.style.setProperty("--focus-accent-dark", t.accentDark);
        root.style.setProperty("--focus-accent-soft", hexToRgba(t.accent, isLight ? 0.16 : 0.22));
        root.style.setProperty("--focus-accent-glow", hexToRgba(t.accent, 0.45));
        root.style.setProperty("--focus-ring", t.ring);
        root.style.setProperty("--focus-ring-glow", hexToRgba(t.ring, 0.75));
        root.style.setProperty("--focus-btn", t.buttonColor);
        root.style.setProperty("--focus-btn-dark", t.buttonDark);
        root.style.setProperty("--focus-text", isLight ? "#1b1016" : "#ffffff");
        root.style.setProperty("--focus-text-muted", isLight ? "rgba(27, 16, 22, 0.68)" : "rgba(255, 255, 255, 0.65)");
        root.style.setProperty("--focus-card", isLight ? "rgba(255, 255, 255, 0.72)" : "rgba(255, 255, 255, 0.08)");
        root.style.setProperty("--focus-card-strong", isLight ? "rgba(255, 255, 255, 0.88)" : "rgba(255, 255, 255, 0.11)");
        root.style.setProperty("--focus-border", isLight ? "rgba(27, 16, 22, 0.14)" : "rgba(255, 255, 255, 0.18)");
        root.style.setProperty("--focus-blur", `${Math.max(0, Math.min(40, t.glassIntensity))}px`);
        root.style.setProperty("--focus-font", FONT_STACKS[t.typography] || FONT_STACKS.system);
        root.style.setProperty("--focus-sphere-1", t.sphere1);
        root.style.setProperty("--focus-sphere-2", t.sphere2);
        root.style.setProperty("--focus-sphere-3", t.sphere3);
        root.style.setProperty("--focus-glow", t.glow);

        document.body.classList.toggle("theme-light", isLight);
        document.body.classList.toggle("animations-disabled", !currentConfig.animationsEnabled);
        document.body.classList.toggle("particles-disabled", !currentConfig.particlesEnabled);
        document.body.dataset.timerAnim = t.timerAnimStyle;
        document.body.dataset.themeId = t.id;

        notify();
    }

    function notify() {
        const snapshot = getConfig();
        listeners.forEach((fn) => {
            try {
                fn(snapshot);
            } catch (_err) {
                // Ignore listener error
            }
        });
    }

    function setConfig(partial) {
        if (!partial || typeof partial !== "object") return;
        currentConfig = {
            ...currentConfig,
            ...partial,
            customOverrides: {
                ...currentConfig.customOverrides,
                ...(partial.customOverrides || {})
            },
            customThemes: Array.isArray(partial.customThemes) ? partial.customThemes : currentConfig.customThemes
        };
        applyToDOM();
    }

    function selectTheme(themeId) {
        const found = findThemeById(themeId);
        currentConfig.selectedTheme = found.id;
        currentConfig.colorMode = found.colorMode || "dark";
        currentConfig.customOverrides = {
            bgPrimary: "",
            bgSecondary: "",
            accent: "",
            ring: "",
            buttonColor: "",
            typography: found.typography || "system",
            glassIntensity: found.glassIntensity !== undefined ? found.glassIntensity : 25,
            timerAnimStyle: found.timerAnimStyle || "smooth"
        };
        applyToDOM();
        return getConfig();
    }

    function saveCustomTheme(name) {
        const trimmed = String(name || "").trim().slice(0, 50);
        if (!trimmed) return null;

        const eff = getEffectiveTheme();
        const custom = {
            id: `custom-${Date.now()}`,
            name: trimmed,
            description: "User-created FocusMantra theme",
            isCustom: true,
            colorMode: eff.colorMode,
            bgPrimary: eff.bgPrimary,
            bgSecondary: eff.bgSecondary,
            accent: eff.accent,
            ring: eff.ring,
            buttonColor: eff.buttonColor,
            typography: eff.typography,
            glassIntensity: eff.glassIntensity,
            timerAnimStyle: eff.timerAnimStyle
        };

        currentConfig.customThemes = [custom, ...(currentConfig.customThemes || [])].slice(0, 20);
        currentConfig.selectedTheme = custom.id;
        applyToDOM();
        return custom;
    }

    function deleteCustomTheme(themeId) {
        currentConfig.customThemes = (currentConfig.customThemes || []).filter((t) => t.id !== themeId);
        if (currentConfig.selectedTheme === themeId) {
            selectTheme("crimson");
        } else {
            applyToDOM();
        }
    }

    function resetToDefault() {
        currentConfig.selectedTheme = "crimson";
        currentConfig.colorMode = "dark";
        currentConfig.animationsEnabled = true;
        currentConfig.particlesEnabled = true;
        currentConfig.customOverrides = {
            bgPrimary: "",
            bgSecondary: "",
            accent: "",
            ring: "",
            buttonColor: "",
            typography: "system",
            glassIntensity: 25,
            timerAnimStyle: "smooth"
        };
        applyToDOM();
        return getConfig();
    }

    function getConfig() {
        return {
            selectedTheme: currentConfig.selectedTheme,
            colorMode: currentConfig.colorMode,
            animationsEnabled: currentConfig.animationsEnabled,
            particlesEnabled: currentConfig.particlesEnabled,
            customOverrides: { ...currentConfig.customOverrides },
            customThemes: [...(currentConfig.customThemes || [])],
            effective: getEffectiveTheme()
        };
    }

    function subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
    }

    global.FocusMantraThemeManager = {
        DEFAULT_THEMES,
        FONT_STACKS,
        getAllThemes,
        findThemeById,
        getEffectiveTheme,
        getConfig,
        setConfig,
        selectTheme,
        saveCustomTheme,
        deleteCustomTheme,
        resetToDefault,
        applyToDOM,
        subscribe
    };
})(window);
