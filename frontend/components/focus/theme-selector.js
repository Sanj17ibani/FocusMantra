/**
 * FocusMantra ThemeSelector & Customizer Component (Feature 3 - Module 4)
 * Displays 6 default theme previews, user custom themes, dark/light switch,
 * live color/typography/glassmorphism/animation customization, and persistence hooks.
 */

(function initThemeSelectorComponent(global) {
    "use strict";

    function createThemeSelector(container, options = {}) {
        const ThemeManager = global.FocusMantraThemeManager;

        function notifyChange() {
            if (options.onThemeChange) {
                options.onThemeChange(ThemeManager.getConfig());
            }
        }

        function render() {
            if (!container) return;
            const cfg = ThemeManager.getConfig();
            const eff = cfg.effective;
            const allThemes = ThemeManager.getAllThemes();

            container.innerHTML = "";

            // --- THEME PREVIEW CARDS ---
            const heading = document.createElement("h3");
            heading.className = "focus-subsection-title";
            heading.textContent = "Timer & Workspace Themes";

            const grid = document.createElement("div");
            grid.className = "theme-cards-grid";

            allThemes.forEach((theme) => {
                const isSelected = cfg.selectedTheme === theme.id;
                const card = document.createElement("div");
                card.className = `theme-card${isSelected ? " active" : ""}`;
                card.setAttribute("role", "button");
                card.tabIndex = 0;

                const preview = document.createElement("div");
                preview.className = "theme-swatch";
                preview.style.background = `linear-gradient(135deg, ${theme.bgPrimary}, ${theme.bgSecondary})`;
                preview.innerHTML = `
                    <span class="theme-swatch-ring" style="border-color: ${theme.ring}; box-shadow: 0 0 12px ${theme.ring};"></span>
                    <span class="theme-swatch-btn" style="background: ${theme.buttonColor || theme.accent};"></span>
                `;

                const info = document.createElement("div");
                info.className = "theme-card-info";
                const title = document.createElement("strong");
                title.textContent = theme.name;
                const desc = document.createElement("span");
                desc.textContent = theme.description || "Custom saved theme";
                info.append(title, desc);

                card.append(preview, info);

                if (theme.isCustom) {
                    const delBtn = document.createElement("button");
                    delBtn.type = "button";
                    delBtn.className = "theme-delete-btn";
                    delBtn.textContent = "×";
                    delBtn.title = "Delete custom theme";
                    delBtn.addEventListener("click", (e) => {
                        e.stopPropagation();
                        ThemeManager.deleteCustomTheme(theme.id);
                        notifyChange();
                    });
                    card.appendChild(delBtn);
                }

                const activate = () => {
                    ThemeManager.selectTheme(theme.id);
                    notifyChange();
                };
                card.addEventListener("click", activate);
                card.addEventListener("keydown", (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        activate();
                    }
                });

                grid.appendChild(card);
            });

            // --- CUSTOMIZER STUDIO ---
            const studio = document.createElement("div");
            studio.className = "theme-customizer-box";

            const studioHead = document.createElement("div");
            studioHead.className = "theme-studio-header";
            studioHead.innerHTML = `<h4>Customize Current Theme</h4>`;

            const modeToggleWrap = document.createElement("div");
            modeToggleWrap.className = "filter-pills";
            ["dark", "light"].forEach((mode) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `filter-pill${cfg.colorMode === mode ? " active" : ""}`;
                btn.textContent = mode === "dark" ? "☾ Dark Mode" : "☀ Light Mode";
                btn.addEventListener("click", () => {
                    ThemeManager.setConfig({ colorMode: mode });
                    notifyChange();
                });
                modeToggleWrap.appendChild(btn);
            });
            studioHead.appendChild(modeToggleWrap);

            // Color pickers
            const colorGrid = document.createElement("div");
            colorGrid.className = "theme-color-grid";

            const colorFields = [
                { key: "bgPrimary", label: "Background Primary", value: eff.bgPrimary },
                { key: "bgSecondary", label: "Gradient Accent", value: eff.bgSecondary },
                { key: "ring", label: "Timer Ring", value: eff.ring },
                { key: "buttonColor", label: "Button Accent", value: eff.buttonColor }
            ];

            colorFields.forEach((cf) => {
                const wrap = document.createElement("label");
                wrap.className = "color-picker-item";
                const lbl = document.createElement("span");
                lbl.textContent = cf.label;
                const input = document.createElement("input");
                input.type = "color";
                input.value = /^#[0-9a-fA-F]{6}$/.test(cf.value) ? cf.value : "#ff315f";
                input.addEventListener("input", (e) => {
                    const patch = { [cf.key]: e.target.value };
                    if (cf.key === "buttonColor") patch.accent = e.target.value;
                    ThemeManager.setConfig({ customOverrides: patch });
                });
                input.addEventListener("change", () => notifyChange());
                wrap.append(lbl, input);
                colorGrid.appendChild(wrap);
            });

            // Typography, Timer Animation, Glassmorphism slider
            const styleRow = document.createElement("div");
            styleRow.className = "form-row form-row-3";
            styleRow.style.marginTop = "14px";

            // Typography
            const fontGroup = document.createElement("div");
            fontGroup.className = "form-group";
            fontGroup.innerHTML = `<label for="themeFontSelect">Typography</label>`;
            const fontSelect = document.createElement("select");
            fontSelect.id = "themeFontSelect";
            fontSelect.className = "form-control";
            [
                { v: "system", l: "Clean Sans (Default)" },
                { v: "geometric", l: "Modern Geometric" },
                { v: "serif", l: "Editorial Serif" },
                { v: "mono", l: "Developer Mono" }
            ].forEach((o) => {
                const opt = document.createElement("option");
                opt.value = o.v;
                opt.textContent = o.l;
                if (eff.typography === o.v) opt.selected = true;
                fontSelect.appendChild(opt);
            });
            fontSelect.addEventListener("change", (e) => {
                ThemeManager.setConfig({ customOverrides: { typography: e.target.value } });
                notifyChange();
            });
            fontGroup.appendChild(fontSelect);

            // Timer animation style
            const animGroup = document.createElement("div");
            animGroup.className = "form-group";
            animGroup.innerHTML = `<label for="themeAnimStyleSelect">Timer Animation</label>`;
            const animSelect = document.createElement("select");
            animSelect.id = "themeAnimStyleSelect";
            animSelect.className = "form-control";
            [
                { v: "smooth", l: "Smooth Ring" },
                { v: "glow", l: "Radiant Glow" },
                { v: "pulse", l: "Breathing Pulse" },
                { v: "minimal", l: "Minimal Crisp" }
            ].forEach((o) => {
                const opt = document.createElement("option");
                opt.value = o.v;
                opt.textContent = o.l;
                if (eff.timerAnimStyle === o.v) opt.selected = true;
                animSelect.appendChild(opt);
            });
            animSelect.addEventListener("change", (e) => {
                ThemeManager.setConfig({ customOverrides: { timerAnimStyle: e.target.value } });
                notifyChange();
            });
            animGroup.appendChild(animSelect);

            // Glassmorphism intensity
            const glassGroup = document.createElement("div");
            glassGroup.className = "form-group";
            const glassLabel = document.createElement("label");
            glassLabel.textContent = `Glass Blur: ${eff.glassIntensity}px`;
            const glassSlider = document.createElement("input");
            glassSlider.type = "range";
            glassSlider.min = "0";
            glassSlider.max = "40";
            glassSlider.value = String(eff.glassIntensity);
            glassSlider.style.marginTop = "8px";
            glassSlider.addEventListener("input", (e) => {
                const v = Number(e.target.value);
                glassLabel.textContent = `Glass Blur: ${v}px`;
                ThemeManager.setConfig({ customOverrides: { glassIntensity: v } });
            });
            glassSlider.addEventListener("change", () => notifyChange());
            glassGroup.append(glassLabel, glassSlider);

            styleRow.append(fontGroup, animGroup, glassGroup);

            // Effects toggles
            const togglesWrap = document.createElement("div");
            togglesWrap.className = "theme-effects-toggles";
            togglesWrap.append(
                buildToggle("Background Animations", cfg.animationsEnabled, (checked) => {
                    ThemeManager.setConfig({ animationsEnabled: checked });
                    notifyChange();
                }),
                buildToggle("Floating Particle Effects", cfg.particlesEnabled, (checked) => {
                    ThemeManager.setConfig({ particlesEnabled: checked });
                    notifyChange();
                })
            );

            // Save Custom Theme + Restore Default
            const saveForm = document.createElement("form");
            saveForm.className = "mixer-save-preset-form";
            saveForm.style.marginTop = "14px";
            const customNameInput = document.createElement("input");
            customNameInput.type = "text";
            customNameInput.className = "form-control";
            customNameInput.maxLength = 50;
            customNameInput.placeholder = "Save current customization as theme (e.g., Sunset Focus)...";

            const saveThemeBtn = document.createElement("button");
            saveThemeBtn.type = "submit";
            saveThemeBtn.className = "btn-primary";
            saveThemeBtn.textContent = "Save Theme";

            const restoreBtn = document.createElement("button");
            restoreBtn.type = "button";
            restoreBtn.className = "btn-ghost";
            restoreBtn.textContent = "Restore Default";
            restoreBtn.addEventListener("click", () => {
                ThemeManager.resetToDefault();
                notifyChange();
                if (options.notify) options.notify("Restored default Crimson Focus theme.");
            });

            saveForm.addEventListener("submit", (e) => {
                e.preventDefault();
                const name = customNameInput.value.trim();
                if (!name) {
                    if (options.notify) options.notify("Enter a name for your custom theme.");
                    return;
                }
                const saved = ThemeManager.saveCustomTheme(name);
                if (saved) {
                    customNameInput.value = "";
                    notifyChange();
                    if (options.notify) options.notify(`Saved custom theme "${saved.name}".`);
                }
            });

            saveForm.append(customNameInput, saveThemeBtn, restoreBtn);
            studio.append(studioHead, colorGrid, styleRow, togglesWrap, saveForm);

            container.append(heading, grid, studio);
        }

        function buildToggle(labelText, checked, onChange) {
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

        const unsub = ThemeManager.subscribe(render);
        render();

        return {
            render,
            destroy() {
                unsub();
            }
        };
    }

    global.FocusMantraThemeSelector = { create: createThemeSelector };
})(window);
