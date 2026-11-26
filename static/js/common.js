"use strict";

const TOKEN_KEY = "blog_token";
const DEFAULT_AVATAR = "/static/profile_pics/default.jpg";

let currentUser = null; // set once by the userReady promise below

const getToken = () => localStorage.getItem(TOKEN_KEY);
const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
const clearToken = () => localStorage.removeItem(TOKEN_KEY);

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// FastAPI errors: {"detail": "text"} or {"detail": [{"msg": ...}, ...]} (422)
function errorMessage(data, fallback) {
  if (!data || !data.detail) return fallback;
  if (typeof data.detail === "string") return data.detail;
  if (Array.isArray(data.detail))
    return data.detail.map((d) => d.msg).join(". ");
  return fallback;
}

// One fetch wrapper for the whole frontend.
// json -> JSON body, form -> urlencoded body (login), body -> raw (FormData upload)
async function api(
  path,
  { method = "GET", json, form, body, auth = false } = {},
) {
  const headers = {};
  let payload = body;

  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(json);
  } else if (form) {
    payload = new URLSearchParams(form); // browser sets the content-type itself
  }

  if (auth) {
    const token = getToken();
    if (!token) throw new ApiError(401, "Please log in first.");
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(path, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, "Network error. Check your connection.");
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON error body */
  }

  if (!res.ok) {
    if (res.status === 401 && auth) clearToken(); // expired or invalid token
    throw new ApiError(
      res.status,
      errorMessage(data, `Request failed (${res.status}).`),
    );
  }
  return data;
}

// Small DOM helper. Text always goes through textContent/append, so user
// content (titles, posts, usernames) can never inject HTML.
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null) continue;
    if (key === "text") node.textContent = value;
    else if (key === "class") node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

// The API returns naive UTC datetimes (SQLite drops the timezone), so add "Z"
// before parsing or JS would treat them as local time.
function parseDate(iso) {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  return new Date(hasZone ? iso : iso + "Z");
}

function formatDate(iso) {
  return parseDate(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

let toastTimer = null;
function showToast(message, isError = false) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.toggle("error-toast", isError);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3000);
}

function createPostCard(post) {
  const author = post.author;
  const excerpt =
    post.content.length > 280 ? post.content.slice(0, 280) + "…" : post.content;

  return el(
    "article",
    { class: "card post-card" },
    el(
      "a",
      { href: `/users/${author.id}/posts` },
      el("img", {
        class: "avatar avatar-sm",
        src: author.image_path || DEFAULT_AVATAR,
        alt: "",
      }),
    ),
    el(
      "div",
      { class: "post-body" },
      el(
        "div",
        { class: "post-meta" },
        el("a", {
          class: "author",
          href: `/users/${author.id}/posts`,
          text: author.username,
        }),
        el("span", { class: "muted", text: "·" }),
        el("time", {
          class: "muted",
          datetime: post.date_posted,
          text: formatDate(post.date_posted),
        }),
      ),
      el(
        "h2",
        { class: "post-title" },
        el("a", { href: `/posts/${post.id}`, text: post.title }),
      ),
      el("p", { class: "post-excerpt", text: excerpt }),
    ),
  );
}

async function loadCurrentUser() {
  if (!getToken()) return null;
  try {
    return await api("/api/users/me", { auth: true });
  } catch {
    return null;
  }
}

function renderNav() {
  const guest = document.getElementById("nav-guest");
  const user = document.getElementById("nav-user");
  if (currentUser) {
    document.getElementById("nav-name").textContent = currentUser.username;
    document.getElementById("nav-avatar").src =
      currentUser.image_path || DEFAULT_AVATAR;
    guest.hidden = true;
    user.hidden = false;
  } else {
    guest.hidden = false;
    user.hidden = true;
  }
}

document.getElementById("logout-btn").addEventListener("click", () => {
  clearToken();
  window.location.href = "/";
});

// Page scripts do `await userReady` before using currentUser.
const userReady = (async () => {
  currentUser = await loadCurrentUser();
  renderNav();
})();
