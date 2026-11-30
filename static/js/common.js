"use strict";
/* Shared helpers: api(), App (auth state), setMsg, showToast, formatDate, setAvatar */
(() => {
  const TOKEN_KEY = "access_token";
  const DEFAULT_AVATAR = "/static/profile_pics/default.jpg";

  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
    }
  }

  const getToken = () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  };
  const setToken = (t) => {
    try {
      localStorage.setItem(TOKEN_KEY, t);
    } catch {}
  };
  const clearToken = () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {}
  };

  // FastAPI `detail` is a string (HTTPException) or a list (validation errors)
  function errorMessage(data, status) {
    const d = data && data.detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d)) {
      return d
        .map((e) => {
          const field =
            e.loc && e.loc.length > 1 ? `${e.loc[e.loc.length - 1]}: ` : "";
          return field + String(e.msg).replace(/^Value error, /, "");
        })
        .join("\n");
    }
    return `Something went wrong (${status}). Try again.`;
  }

  /**
   * api(path, { method, json, form, auth })
   *  json: object -> JSON body | form: FormData / URLSearchParams | auth: send Bearer token (default true)
   *  returns parsed JSON, or null for 204. Throws ApiError(message, status).
   */
  async function api(path, { method = "GET", json, form, auth = true } = {}) {
    const headers = {};
    const opts = { method, headers };
    const token = auth ? getToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;
    if (json !== undefined) {
      headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(json);
    } else if (form) {
      opts.body = form; // browser sets the right Content-Type (+ boundary)
    }

    let res;
    try {
      res = await fetch(path, opts);
    } catch {
      throw new ApiError(
        "Network error. Check your connection and try again.",
        0,
      );
    }
    if (res.status === 204) return null;

    let data = null;
    try {
      data = await res.json();
    } catch {}

    if (!res.ok) {
      if (res.status === 401 && token) {
        clearToken();
        App.user = null;
        throw new ApiError("Your session expired. Log in again.", 401);
      }
      throw new ApiError(errorMessage(data, res.status), res.status);
    }
    return data;
  }

  function setMsg(el, text) {
    if (!el) return;
    if (text) {
      el.textContent = text;
      el.hidden = false;
    } else {
      el.textContent = "";
      el.hidden = true;
    }
  }

  let toastTimer;
  function showToast(message, isError = false) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = message;
    t.classList.toggle("error-toast", isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.hidden = true;
    }, 3500);
  }

  // API datetimes are often naive UTC; without "Z" the browser would read them as local time
  function formatDate(iso) {
    if (!iso) return "";
    const s = /([zZ]|[+-]\d\d:?\d\d)$/.test(iso) ? iso : `${iso}Z`;
    const d = new Date(s);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function setAvatar(img, url) {
    if (!img) return;
    img.onerror = () => {
      img.onerror = null;
      img.src = DEFAULT_AVATAR;
    };
    img.src = url || DEFAULT_AVATAR;
  }

  const App = { user: null, ready: null, getToken, setToken, clearToken };

  function applyAuth(user) {
    document.querySelectorAll('[data-auth="user"]').forEach((el) => {
      el.hidden = !user;
    });
    document.querySelectorAll('[data-auth="guest"]').forEach((el) => {
      el.hidden = !!user;
    });
    if (user) {
      setAvatar(document.getElementById("nav-avatar"), user.image_path);
      const name = document.getElementById("nav-name");
      if (name) name.textContent = user.username;
    }
  }
  App.applyAuth = applyAuth;

  App.ready = (async () => {
    if (!getToken()) {
      applyAuth(null);
      return null;
    }
    try {
      App.user = await api("/api/users/me");
    } catch {
      App.user = null;
    }
    applyAuth(App.user);
    return App.user;
  })();

  // logout
  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      clearToken();
      location.href = "/";
    });
  }

  // theme (Auto / Light / Dark)
  const themeSelect = document.getElementById("theme-select");
  if (themeSelect) {
    let saved = "auto";
    try {
      saved = localStorage.getItem("blog_theme") || "auto";
    } catch {}
    themeSelect.value = saved;
    themeSelect.addEventListener("change", () => {
      const v = themeSelect.value;
      try {
        localStorage.setItem("blog_theme", v);
      } catch {}
      if (v === "auto") document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", v);
    });
  }

  Object.assign(window, {
    api,
    App,
    ApiError,
    setMsg,
    showToast,
    formatDate,
    setAvatar,
  });
})();
