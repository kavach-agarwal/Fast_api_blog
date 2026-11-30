"use strict";
/* Login + register pages */
(() => {
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const errorEl = document.getElementById("form-error");
  const submitBtn = document.getElementById("submit-btn");
  const params = new URLSearchParams(location.search);

  // only allow same-site relative redirects (blocks open-redirect via ?next=//evil.com)
  function nextUrl() {
    const n = params.get("next");
    return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
  }

  // already logged in -> nothing to do here
  App.ready.then((u) => {
    if (u) location.replace("/");
  });

  function busy(on, label) {
    submitBtn.disabled = on;
    submitBtn.textContent = label;
  }

  if (loginForm) {
    if (params.get("registered"))
      document.getElementById("form-notice").hidden = false;

    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setMsg(errorEl, "");
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      if (!email || !password)
        return setMsg(errorEl, "Enter your email and password.");

      busy(true, "Logging in…");
      try {
        // OAuth2PasswordRequestForm expects form-encoded `username` (= email here) + `password`
        const data = await api("/api/users/token", {
          method: "POST",
          form: new URLSearchParams({ username: email, password }),
          auth: false,
        });
        App.setToken(data.access_token);
        location.href = nextUrl();
      } catch (err) {
        setMsg(errorEl, err.message);
        busy(false, "Log in");
      }
    });
  }

  if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setMsg(errorEl, "");
      const username = document.getElementById("username").value.trim();
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      const confirm = document.getElementById("confirm").value;

      if (!username || !email || !password)
        return setMsg(errorEl, "Fill in all fields.");
      if (password.length < 8)
        return setMsg(errorEl, "Password must be at least 8 characters.");
      if (password !== confirm)
        return setMsg(errorEl, "Passwords do not match.");

      busy(true, "Creating account…");
      try {
        await api("/api/users", {
          method: "POST",
          json: { username, email, password },
          auth: false,
        });
        location.href = "/login?registered=1";
      } catch (err) {
        setMsg(errorEl, err.message);
        busy(false, "Create account");
      }
    });
  }
})();
