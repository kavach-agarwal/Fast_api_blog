"use strict";

// Used by login.html and register.html
(async function () {
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const errorBox = document.getElementById("form-error");

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  await userReady;
  if (currentUser) {
    window.location.replace("/"); // already logged in
    return;
  }

  if (loginForm) {
    if (new URLSearchParams(window.location.search).has("registered")) {
      document.getElementById("form-notice").hidden = false;
    }

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      errorBox.hidden = true;

      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      if (!email || !password)
        return showError("Enter your email and password.");

      const button = loginForm.querySelector("button[type=submit]");
      button.disabled = true;
      try {
        // OAuth2PasswordRequestForm: the "username" field carries the email
        const data = await api("/api/users/token", {
          method: "POST",
          form: { username: email, password },
        });
        setToken(data.access_token);
        window.location.href = "/";
      } catch (err) {
        showError(err.message);
        button.disabled = false;
      }
    });
  }

  if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      errorBox.hidden = true;

      const username = document.getElementById("username").value.trim();
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      const confirm = document.getElementById("confirm").value;

      if (!username || !email)
        return showError("Username and email are required.");
      if (password.length < 8)
        return showError("Password must be at least 8 characters.");
      if (password !== confirm) return showError("Passwords do not match.");

      const button = registerForm.querySelector("button[type=submit]");
      button.disabled = true;
      try {
        await api("/api/users", {
          method: "POST",
          json: { username, email, password },
        });
        window.location.href = "/login?registered=1";
      } catch (err) {
        showError(err.message);
        button.disabled = false;
      }
    });
  }
})();
