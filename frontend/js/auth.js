/**
 * FocusMantra Authentication & Profile Pages Controller (Phase 2)
 * Powers login.html, register.html, forgot-password.html, reset-password.html, and profile.html.
 */

(function initAuthPages() {
    "use strict";

    const API = window.FocusMantraAPI;
    const toastContainer = document.getElementById("toastContainer");

    function showToast(message) {
        if (!toastContainer) return;
        const toast = document.createElement("div");
        toast.className = "toast";
        toast.textContent = message;
        toastContainer.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = "0";
            toast.style.transition = "opacity 0.25s ease";
            setTimeout(() => toast.remove(), 260);
        }, 3400);
    }

    function setAlert(el, message, type = "error") {
        if (!el) return;
        if (!message) {
            el.textContent = "";
            el.className = "auth-alert hidden";
            return;
        }
        el.textContent = message;
        el.className = `auth-alert ${type}`;
    }

    function setButtonLoading(btn, loading, loadingText) {
        if (!btn) return;
        if (loading) {
            btn.dataset.originalText = btn.textContent;
            btn.textContent = loadingText || "Please wait...";
            btn.disabled = true;
        } else {
            btn.textContent = btn.dataset.originalText || btn.textContent;
            btn.disabled = false;
        }
    }

    function isStrongPassword(pw) {
        return pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw);
    }

    function evaluatePasswordStrength(pw) {
        let score = 0;
        if (pw.length >= 8) score++;
        if (/[A-Z]/.test(pw)) score++;
        if (/[a-z]/.test(pw)) score++;
        if (/\d/.test(pw)) score++;
        if (/[^A-Za-z0-9]/.test(pw)) score++;
        if (pw.length >= 12) score++;
        return Math.min(4, Math.ceil((score / 6) * 4));
    }

    /* =========================================================================
       PRESERVED FOCUSMANTRA BACKGROUND PARALLAX & PARTICLES
    ========================================================================= */
    function initBackground() {
        const spheres = document.querySelectorAll(".gradient-sphere");
        const container = document.getElementById("particles-container");

        document.addEventListener("mousemove", (event) => {
            const x = event.clientX / window.innerWidth - 0.5;
            const y = event.clientY / window.innerHeight - 0.5;
            if (spheres[0]) spheres[0].style.transform = `translate(${x * 35}px, ${y * 35}px)`;
            if (spheres[1]) spheres[1].style.transform = `translate(${x * -45}px, ${y * -45}px)`;
            if (spheres[2]) spheres[2].style.transform = `translate(${x * 25}px, ${y * 25}px)`;
        });

        if (!container) return;
        for (let i = 0; i < 40; i++) {
            const p = document.createElement("div");
            p.className = "particle";
            const size = Math.random() * 3 + 1;
            p.style.width = `${size}px`;
            p.style.height = `${size}px`;
            p.style.left = `${Math.random() * 100}%`;
            p.style.top = `${Math.random() * 100}%`;
            container.appendChild(p);
            animateParticle(p);
        }
    }

    function animateParticle(p) {
        if (!p.isConnected) return;
        const duration = (Math.random() * 10 + 8) * 1000;
        const sx = parseFloat(p.style.left);
        const sy = parseFloat(p.style.top);
        const ex = sx + (Math.random() * 20 - 10);
        const ey = sy - (Math.random() * 30 + 10);

        p.animate(
            [
                { left: `${sx}%`, top: `${sy}%`, opacity: 0 },
                { left: `${ex}%`, top: `${ey}%`, opacity: Math.random() * 0.4 + 0.15 },
                { left: `${ex}%`, top: `${ey}%`, opacity: 0 }
            ],
            { duration, easing: "ease-in-out", iterations: 1 }
        ).finished.then(() => {
            p.style.left = `${Math.random() * 100}%`;
            p.style.top = `${Math.random() * 100}%`;
            animateParticle(p);
        }).catch(() => {});
    }

    /* =========================================================================
       LOGIN PAGE
    ========================================================================= */
    function initLoginPage() {
        const form = document.getElementById("loginForm");
        if (!form) return;

        const alertEl = document.getElementById("authAlert");
        const submitBtn = document.getElementById("loginSubmitBtn");

        // Redirect already signed-in users to dashboard
        API.auth.me().then(() => {
            window.location.replace("../index.html");
        }).catch(() => {});

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");

            const email = document.getElementById("loginEmail").value.trim();
            const password = document.getElementById("loginPassword").value;

            if (!email || !password) {
                setAlert(alertEl, "Please enter both your email address and password.");
                return;
            }

            setButtonLoading(submitBtn, true, "Signing in...");
            try {
                await API.auth.login({ email, password });
                setAlert(alertEl, "Signed in! Redirecting to your Focus Dashboard...", "success");
                setTimeout(() => {
                    window.location.href = "../index.html";
                }, 400);
            } catch (err) {
                setAlert(alertEl, err.message || "Unable to sign in.");
                setButtonLoading(submitBtn, false);
            }
        });
    }

    /* =========================================================================
       REGISTER PAGE
    ========================================================================= */
    function initRegisterPage() {
        const form = document.getElementById("registerForm");
        if (!form) return;

        const alertEl = document.getElementById("authAlert");
        const submitBtn = document.getElementById("registerSubmitBtn");
        const pwInput = document.getElementById("registerPassword");
        const strengthBar = document.getElementById("passwordStrengthFill");
        const strengthText = document.getElementById("passwordStrengthText");

        API.auth.me().then(() => {
            window.location.replace("../index.html");
        }).catch(() => {});

        if (pwInput && strengthBar && strengthText) {
            pwInput.addEventListener("input", () => {
                const val = pwInput.value;
                if (!val) {
                    strengthBar.style.width = "0%";
                    strengthText.textContent = "Use 8+ chars with uppercase, lowercase, and a number.";
                    return;
                }
                const level = evaluatePasswordStrength(val);
                const labels = ["Weak", "Fair", "Good", "Strong"];
                const widths = ["25%", "50%", "75%", "100%"];
                strengthBar.style.width = widths[level - 1] || "25%";
                strengthBar.dataset.level = String(level);
                strengthText.textContent = `Strength: ${labels[level - 1] || "Weak"}`;
            });
        }

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");

            const name = document.getElementById("registerName").value.trim();
            const email = document.getElementById("registerEmail").value.trim();
            const password = pwInput.value;
            const confirmPassword = document.getElementById("registerConfirmPassword").value;

            if (name.length < 2) {
                setAlert(alertEl, "Please enter your full name (at least 2 characters).");
                return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
                setAlert(alertEl, "Please enter a valid email address.");
                return;
            }
            if (!isStrongPassword(password)) {
                setAlert(alertEl, "Password must be at least 8 characters and include uppercase, lowercase, and a number.");
                return;
            }
            if (password !== confirmPassword) {
                setAlert(alertEl, "Passwords do not match.");
                return;
            }

            setButtonLoading(submitBtn, true, "Creating account...");
            try {
                await API.auth.register({ name, email, password, confirmPassword });
                setAlert(alertEl, "Account created! Redirecting to your Focus Dashboard...", "success");
                setTimeout(() => {
                    window.location.href = "../index.html";
                }, 500);
            } catch (err) {
                setAlert(alertEl, err.message || "Registration failed.");
                setButtonLoading(submitBtn, false);
            }
        });
    }

    /* =========================================================================
       FORGOT PASSWORD PAGE
    ========================================================================= */
    function initForgotPasswordPage() {
        const form = document.getElementById("forgotForm");
        if (!form) return;

        const alertEl = document.getElementById("authAlert");
        const submitBtn = document.getElementById("forgotSubmitBtn");
        const devBox = document.getElementById("devResetBox");
        const devLink = document.getElementById("devResetLink");

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");
            if (devBox) devBox.classList.add("hidden");

            const email = document.getElementById("forgotEmail").value.trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
                setAlert(alertEl, "Please enter a valid email address.");
                return;
            }

            setButtonLoading(submitBtn, true, "Sending...");
            try {
                const res = await API.auth.forgotPassword(email);
                setAlert(alertEl, res.message, "success");

                if (res.data && res.data.devResetToken && devBox && devLink) {
                    devLink.href = `reset-password.html?token=${encodeURIComponent(res.data.devResetToken)}`;
                    devLink.textContent = "Open Local Dev Reset Link →";
                    devBox.classList.remove("hidden");
                }
            } catch (err) {
                setAlert(alertEl, err.message || "Unable to process password reset request.");
            } finally {
                setButtonLoading(submitBtn, false);
            }
        });
    }

    /* =========================================================================
       RESET PASSWORD PAGE
    ========================================================================= */
    function initResetPasswordPage() {
        const form = document.getElementById("resetForm");
        if (!form) return;

        const alertEl = document.getElementById("authAlert");
        const submitBtn = document.getElementById("resetSubmitBtn");
        const tokenInput = document.getElementById("resetToken");

        const params = new URLSearchParams(window.location.search);
        const urlToken = params.get("token");
        if (urlToken && tokenInput) {
            tokenInput.value = urlToken;
        }

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");

            const token = tokenInput.value.trim();
            const password = document.getElementById("resetNewPassword").value;
            const confirmPassword = document.getElementById("resetConfirmPassword").value;

            if (!token) {
                setAlert(alertEl, "Reset token is missing. Request a new password reset link.");
                return;
            }
            if (!isStrongPassword(password)) {
                setAlert(alertEl, "Password must be at least 8 characters and include uppercase, lowercase, and a number.");
                return;
            }
            if (password !== confirmPassword) {
                setAlert(alertEl, "Passwords do not match.");
                return;
            }

            setButtonLoading(submitBtn, true, "Updating password...");
            try {
                const res = await API.auth.resetPassword({ token, password, confirmPassword });
                setAlert(alertEl, res.message, "success");
                form.reset();
                setTimeout(() => {
                    window.location.href = "login.html";
                }, 1400);
            } catch (err) {
                setAlert(alertEl, err.message || "Unable to reset password.");
                setButtonLoading(submitBtn, false);
            }
        });
    }

    /* =========================================================================
       PROFILE MANAGEMENT PAGE
    ========================================================================= */
    async function initProfilePage() {
        const profileRoot = document.getElementById("profilePageRoot");
        if (!profileRoot) return;

        const alertEl = document.getElementById("profileAlert");
        const nameDisplay = document.getElementById("profileHeaderName");
        const emailDisplay = document.getElementById("profileHeaderEmail");
        const joinedDisplay = document.getElementById("profileJoinedDate");
        const avatarInitial = document.getElementById("profileAvatarInitial");
        const statTasks = document.getElementById("profileTotalTasks");
        const statSessions = document.getElementById("profileTotalSessions");
        const statAchievements = document.getElementById("profileTotalAchievements");
        const achievementsGrid = document.getElementById("achievementsGrid");

        const nameInput = document.getElementById("profileNameInput");
        const dailyTargetInput = document.getElementById("goalDailyInput");
        const weeklyTargetInput = document.getElementById("goalWeeklyInput");

        async function loadProfile() {
            try {
                const [meRes, goalsRes] = await Promise.all([API.auth.me(), API.goals.get()]);
                const user = meRes.data.user;
                const summary = meRes.data.summary;
                const achievements = meRes.data.achievements || [];
                const goal = goalsRes.data.goal;

                nameDisplay.textContent = user.name;
                emailDisplay.textContent = user.email;
                avatarInitial.textContent = (user.name || "F").charAt(0).toUpperCase();
                joinedDisplay.textContent = `Member since ${new Date(user.createdAt).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "long",
                    day: "numeric"
                })}`;

                nameInput.value = user.name;
                statTasks.textContent = String(summary.totalTasks || 0);
                statSessions.textContent = String(summary.totalCompletedSessions || 0);
                statAchievements.textContent = String(summary.achievementsCount || 0);

                if (goal) {
                    dailyTargetInput.value = String(goal.dailyFocusTarget);
                    weeklyTargetInput.value = String(goal.weeklyFocusTarget);
                }

                achievementsGrid.innerHTML = "";
                if (achievements.length === 0) {
                    achievementsGrid.innerHTML = `<p class="muted-note">Complete focus sessions and tasks to unlock achievements.</p>`;
                } else {
                    achievements.forEach((a) => {
                        const card = document.createElement("div");
                        card.className = "achievement-card";
                        const title = document.createElement("strong");
                        title.textContent = `★ ${a.title}`;
                        const desc = document.createElement("p");
                        desc.textContent = a.description;
                        card.append(title, desc);
                        achievementsGrid.appendChild(card);
                    });
                }
            } catch (err) {
                if (err.status === 401) {
                    window.location.replace("login.html");
                    return;
                }
                setAlert(alertEl, err.message || "Failed to load profile.");
            }
        }

        await loadProfile();

        // Update display name
        document.getElementById("updateProfileForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");
            const btn = document.getElementById("saveProfileBtn");
            setButtonLoading(btn, true, "Saving...");
            try {
                const res = await API.auth.updateProfile({ name: nameInput.value.trim() });
                nameDisplay.textContent = res.data.user.name;
                avatarInitial.textContent = res.data.user.name.charAt(0).toUpperCase();
                showToast("Profile updated.");
            } catch (err) {
                setAlert(alertEl, err.message);
            } finally {
                setButtonLoading(btn, false);
            }
        });

        // Update focus goals
        document.getElementById("updateGoalsForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");
            const btn = document.getElementById("saveGoalsBtn");
            setButtonLoading(btn, true, "Saving...");
            try {
                await API.goals.update({
                    dailyFocusTarget: Number(dailyTargetInput.value),
                    weeklyFocusTarget: Number(weeklyTargetInput.value)
                });
                showToast("Focus goals saved.");
            } catch (err) {
                setAlert(alertEl, err.message);
            } finally {
                setButtonLoading(btn, false);
            }
        });

        // Request email change
        const verifyEmailSection = document.getElementById("verifyEmailSection");
        const devEmailTokenHint = document.getElementById("devEmailTokenHint");

        document.getElementById("requestEmailForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");
            const btn = document.getElementById("requestEmailBtn");
            const newEmail = document.getElementById("newEmailInput").value.trim();
            const currentPassword = document.getElementById("emailChangePassword").value;

            setButtonLoading(btn, true, "Requesting...");
            try {
                const res = await API.auth.requestEmailChange({ newEmail, currentPassword });
                verifyEmailSection.classList.remove("hidden");
                if (res.data && res.data.devVerificationToken) {
                    devEmailTokenHint.textContent = `Dev verification token: ${res.data.devVerificationToken}`;
                    devEmailTokenHint.classList.remove("hidden");
                }
                showToast("Verification token generated.");
            } catch (err) {
                setAlert(alertEl, err.message);
            } finally {
                setButtonLoading(btn, false);
            }
        });

        // Verify email change
        document.getElementById("verifyEmailForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");
            const token = document.getElementById("emailVerifyTokenInput").value.trim();
            try {
                const res = await API.auth.verifyEmailChange(token);
                emailDisplay.textContent = res.data.user.email;
                verifyEmailSection.classList.add("hidden");
                document.getElementById("requestEmailForm").reset();
                document.getElementById("verifyEmailForm").reset();
                showToast("Email updated successfully.");
            } catch (err) {
                setAlert(alertEl, err.message);
            }
        });

        // Change password
        document.getElementById("changePasswordForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");
            const currentPassword = document.getElementById("currentPasswordInput").value;
            const newPassword = document.getElementById("newPasswordInput").value;
            const confirmNew = document.getElementById("confirmNewPasswordInput").value;

            if (!isStrongPassword(newPassword)) {
                setAlert(alertEl, "New password must be 8+ characters with uppercase, lowercase, and a number.");
                return;
            }
            if (newPassword !== confirmNew) {
                setAlert(alertEl, "New passwords do not match.");
                return;
            }

            const btn = document.getElementById("changePasswordBtn");
            setButtonLoading(btn, true, "Updating...");
            try {
                await API.auth.changePassword({ currentPassword, newPassword });
                document.getElementById("changePasswordForm").reset();
                showToast("Password changed successfully.");
            } catch (err) {
                setAlert(alertEl, err.message);
            } finally {
                setButtonLoading(btn, false);
            }
        });

        // Logout
        document.getElementById("profileLogoutBtn").addEventListener("click", async () => {
            try {
                await API.auth.logout();
            } catch (_err) {
                // Proceed to login even if already expired
            }
            window.location.href = "login.html";
        });

        // Secure Account Deletion
        document.getElementById("deleteAccountForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            setAlert(alertEl, "");
            const password = document.getElementById("deleteAccountPassword").value;
            if (!password) {
                setAlert(alertEl, "Enter your password to confirm account deletion.");
                return;
            }
            const confirmed = window.confirm(
                "This will permanently delete your account, tasks, focus sessions, and settings. Continue?"
            );
            if (!confirmed) return;

            const btn = document.getElementById("deleteAccountBtn");
            setButtonLoading(btn, true, "Deleting...");
            try {
                await API.auth.deleteAccount(password);
                window.location.replace("register.html");
            } catch (err) {
                setAlert(alertEl, err.message);
                setButtonLoading(btn, false);
            }
        });
    }

    initBackground();
    initLoginPage();
    initRegisterPage();
    initForgotPasswordPage();
    initResetPasswordPage();
    initProfilePage();
})();
