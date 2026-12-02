/**
 * FocusMantra Frontend API Client (Phase 2)
 * Handles cookie-based JWT auth, automatic token refresh, double-submit CSRF tokens,
 * consistent error responses, and network-error handling.
 */

(function initFocusMantraAPI(global) {
    "use strict";

    /**
     * Resolves backend API base URL:
     * - Same origin when served via Express (http://localhost:5000)
     * - Falls back to http://localhost:5000 when opened via Live Server / file://
     */
    function resolveApiBaseUrl() {
        if (typeof window === "undefined") return "";
        if (window.FOCUSMANTRA_API_URL) {
            return String(window.FOCUSMANTRA_API_URL).replace(/\/$/, "");
        }
        const { protocol, hostname, port } = window.location;
        if (protocol === "file:") {
            return "http://localhost:5000";
        }
        if ((hostname === "localhost" || hostname === "127.0.0.1") && port && port !== "5000") {
            return `http://${hostname}:5000`;
        }
        return "";
    }

    const API_BASE = resolveApiBaseUrl();
    let cachedCsrfToken = null;
    let refreshInFlight = null;

    function getCookie(name) {
        const prefix = `${name}=`;
        const parts = document.cookie ? document.cookie.split(";") : [];
        for (const raw of parts) {
            const trimmed = raw.trim();
            if (trimmed.startsWith(prefix)) {
                return decodeURIComponent(trimmed.slice(prefix.length));
            }
        }
        return null;
    }

    async function ensureCsrfToken() {
        const fromCookie = getCookie("fm_csrf_token");
        if (fromCookie) {
            cachedCsrfToken = fromCookie;
            return fromCookie;
        }
        if (cachedCsrfToken) {
            return cachedCsrfToken;
        }
        try {
            const res = await fetch(`${API_BASE}/api/auth/csrf-token`, {
                method: "GET",
                credentials: "include"
            });
            const json = await res.json().catch(() => ({}));
            if (json && json.data && json.data.csrfToken) {
                cachedCsrfToken = json.data.csrfToken;
                return cachedCsrfToken;
            }
        } catch (_err) {
            // Network unavailable; caller will surface clean network error
        }
        return getCookie("fm_csrf_token");
    }

    function createApiError(message, status, code, details = null, isNetworkError = false) {
        const err = new Error(message || "Request failed.");
        err.status = status;
        err.code = code || null;
        err.details = details;
        err.isNetworkError = isNetworkError;
        return err;
    }

    async function refreshAuthSession() {
        if (refreshInFlight) {
            return refreshInFlight;
        }
        refreshInFlight = (async () => {
            try {
                const res = await fetch(`${API_BASE}/api/auth/refresh`, {
                    method: "POST",
                    credentials: "include",
                    headers: { "Content-Type": "application/json" }
                });
                const json = await res.json().catch(() => ({}));
                if (res.ok && json.success) {
                    if (json.data && json.data.csrfToken) {
                        cachedCsrfToken = json.data.csrfToken;
                    }
                    return true;
                }
                return false;
            } catch (_err) {
                return false;
            } finally {
                refreshInFlight = null;
            }
        })();
        return refreshInFlight;
    }

    /**
     * Core fetch wrapper with automatic CSRF header + single silent refresh retry.
     */
    async function request(endpoint, options = {}, _retried = false) {
        const method = (options.method || "GET").toUpperCase();
        const headers = {
            Accept: "application/json",
            ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(options.headers || {})
        };

        const isMutation = !["GET", "HEAD", "OPTIONS"].includes(method);
        if (isMutation && !options.skipCsrf) {
            const csrf = await ensureCsrfToken();
            if (csrf) {
                headers["X-CSRF-Token"] = csrf;
            }
        }

        let response;
        try {
            response = await fetch(`${API_BASE}${endpoint}`, {
                method,
                credentials: "include",
                headers,
                body: options.body !== undefined ? JSON.stringify(options.body) : undefined
            });
        } catch (_networkErr) {
            throw createApiError(
                "Unable to reach the FocusMantra server. Please check your connection.",
                0,
                "NETWORK_ERROR",
                null,
                true
            );
        }

        const payload = await response.json().catch(() => ({}));

        // Update cached CSRF token whenever returned
        if (payload && payload.data && payload.data.csrfToken) {
            cachedCsrfToken = payload.data.csrfToken;
        }

        // Handle expired access token transparently via refresh cookie
        if (
            response.status === 401 &&
            !_retried &&
            !options.skipRefresh &&
            (payload.code === "TOKEN_EXPIRED" || payload.code === "AUTH_REQUIRED")
        ) {
            const refreshed = await refreshAuthSession();
            if (refreshed) {
                return request(endpoint, options, true);
            }
        }

        if (!response.ok || payload.success === false) {
            throw createApiError(
                payload.message || `Request failed (${response.status}).`,
                response.status,
                payload.code || null,
                payload.errors || null,
                false
            );
        }

        return payload;
    }

    function getTzQuery() {
        return `tzOffsetMinutes=${encodeURIComponent(new Date().getTimezoneOffset())}`;
    }

    const FocusMantraAPI = {
        baseUrl: API_BASE,
        request,
        refreshAuthSession,

        // Auth
        auth: {
            register(data) {
                return request("/api/auth/register", { method: "POST", body: data, skipCsrf: true, skipRefresh: true });
            },
            login(data) {
                return request("/api/auth/login", { method: "POST", body: data, skipCsrf: true, skipRefresh: true });
            },
            logout() {
                return request("/api/auth/logout", { method: "POST", skipRefresh: true });
            },
            me() {
                return request("/api/auth/me", { method: "GET" });
            },
            forgotPassword(email) {
                return request("/api/auth/forgot-password", {
                    method: "POST",
                    body: { email },
                    skipCsrf: true,
                    skipRefresh: true
                });
            },
            resetPassword(data) {
                return request("/api/auth/reset-password", {
                    method: "POST",
                    body: data,
                    skipCsrf: true,
                    skipRefresh: true
                });
            },
            updateProfile(data) {
                return request("/api/auth/profile", { method: "PUT", body: data });
            },
            requestEmailChange(data) {
                return request("/api/auth/email/request-change", { method: "POST", body: data });
            },
            verifyEmailChange(token) {
                return request("/api/auth/email/verify-change", { method: "POST", body: { token } });
            },
            changePassword(data) {
                return request("/api/auth/change-password", { method: "PUT", body: data });
            },
            deleteAccount(password) {
                return request("/api/auth/account", { method: "DELETE", body: { password } });
            }
        },

        // Tasks
        tasks: {
            list(params = {}) {
                const qs = new URLSearchParams();
                if (params.status) qs.set("status", params.status);
                if (params.priority) qs.set("priority", params.priority);
                if (params.search) qs.set("search", params.search);
                if (params.sort) qs.set("sort", params.sort);
                const query = qs.toString();
                return request(`/api/tasks${query ? `?${query}` : ""}`, { method: "GET" });
            },
            create(data) {
                return request("/api/tasks", { method: "POST", body: data });
            },
            get(id) {
                return request(`/api/tasks/${encodeURIComponent(id)}`, { method: "GET" });
            },
            update(id, data) {
                return request(`/api/tasks/${encodeURIComponent(id)}`, { method: "PUT", body: data });
            },
            updateStatus(id, status) {
                return request(`/api/tasks/${encodeURIComponent(id)}/status`, {
                    method: "PATCH",
                    body: { status, tzOffsetMinutes: new Date().getTimezoneOffset() }
                });
            },
            remove(id) {
                return request(`/api/tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
            }
        },

        // Sessions
        sessions: {
            create(data) {
                return request("/api/sessions", {
                    method: "POST",
                    body: { ...data, tzOffsetMinutes: new Date().getTimezoneOffset() }
                });
            },
            list(params = {}) {
                const qs = new URLSearchParams();
                if (params.limit) qs.set("limit", String(params.limit));
                if (params.page) qs.set("page", String(params.page));
                if (params.mode) qs.set("mode", params.mode);
                if (params.status) qs.set("status", params.status);
                const query = qs.toString();
                return request(`/api/sessions${query ? `?${query}` : ""}`, { method: "GET" });
            },
            interrupt(id, endTime) {
                return request(`/api/sessions/${encodeURIComponent(id)}/interrupt`, {
                    method: "PATCH",
                    body: { endTime }
                });
            }
        },

        // Settings
        settings: {
            get() {
                return request("/api/settings", { method: "GET" });
            },
            update(data) {
                return request("/api/settings", { method: "PUT", body: data });
            }
        },

        // Goals
        goals: {
            get() {
                return request("/api/goals", { method: "GET" });
            },
            create(data) {
                return request("/api/goals", { method: "POST", body: data });
            },
            update(data) {
                return request("/api/goals", { method: "PUT", body: data });
            }
        },

        // Reports
        reports: {
            daily() {
                return request(`/api/reports/daily?${getTzQuery()}`, { method: "GET" });
            },
            weekly() {
                return request(`/api/reports/weekly?${getTzQuery()}`, { method: "GET" });
            },
            monthly() {
                return request(`/api/reports/monthly?${getTzQuery()}`, { method: "GET" });
            },
            history(params = {}) {
                const qs = new URLSearchParams();
                if (params.page) qs.set("page", String(params.page));
                if (params.limit) qs.set("limit", String(params.limit));
                if (params.mode) qs.set("mode", params.mode);
                if (params.status) qs.set("status", params.status);
                const query = qs.toString();
                return request(`/api/reports/history${query ? `?${query}` : ""}`, { method: "GET" });
            }
        },

        // Migration
        migration: {
            importLocal(payload) {
                return request("/api/migration/local-import", {
                    method: "POST",
                    body: { ...payload, tzOffsetMinutes: new Date().getTimezoneOffset() }
                });
            }
        },

        // Focus Environment (Feature 3)
        focus: {
            getSounds() {
                return request("/api/focus/sounds", { method: "GET", skipRefresh: true });
            },
            getPreferences() {
                return request("/api/focus/preferences", { method: "GET" });
            },
            updatePreferences(data) {
                return request("/api/focus/preferences", { method: "PUT", body: data });
            },
            getFavorites() {
                return request("/api/focus/favorites", { method: "GET" });
            },
            updateFavorites(favorites) {
                return request("/api/focus/favorites", { method: "PUT", body: { favorites } });
            },
            getPresets() {
                return request("/api/focus/presets", { method: "GET" });
            },
            createPreset(data) {
                return request("/api/focus/presets", { method: "POST", body: data });
            },
            updatePreset(id, data) {
                return request(`/api/focus/presets/${encodeURIComponent(id)}`, { method: "PUT", body: data });
            },
            deletePreset(id) {
                return request(`/api/focus/presets/${encodeURIComponent(id)}`, { method: "DELETE" });
            }
        }
    };

    global.FocusMantraAPI = FocusMantraAPI;
})(window);
