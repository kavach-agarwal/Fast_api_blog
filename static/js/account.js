"use strict";

(async function () {
  await userReady;
  if (!currentUser) {
    window.location.replace("/login");
    return;
  }

  const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // keep in sync with max_upload_size_bytes
  const errorBox = document.getElementById("account-error");
  const avatar = document.getElementById("acc-avatar");
  const usernameInput = document.getElementById("input-username");
  const emailInput = document.getElementById("input-email");

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function render() {
    document.getElementById("acc-username").textContent = currentUser.username;
    document.getElementById("acc-email").textContent = currentUser.email;
    avatar.src = currentUser.image_path || DEFAULT_AVATAR;
    usernameInput.value = currentUser.username;
    emailInput.value = currentUser.email;
    renderNav();
  }

  function setUser(user) {
    currentUser = user;
    render();
  }

  render();

  // ---- profile details ----
  document
    .getElementById("profile-form")
    .addEventListener("submit", async (event) => {
      event.preventDefault();
      errorBox.hidden = true;

      const username = usernameInput.value.trim();
      const email = emailInput.value.trim();
      if (!username || !email)
        return showError("Username and email are required.");

      const button = event.target.querySelector("button[type=submit]");
      button.disabled = true;
      try {
        const user = await api(`/api/users/${currentUser.id}`, {
          method: "PATCH",
          json: { username, email },
          auth: true,
        });
        setUser(user);
        showToast("Profile updated");
      } catch (err) {
        showError(err.message);
      } finally {
        button.disabled = false;
      }
    });

  // ---- profile picture ----
  const pictureInput = document.getElementById("picture-input");
  const uploadBtn = document.getElementById("upload-btn");

  uploadBtn.addEventListener("click", async () => {
    errorBox.hidden = true;
    const file = pictureInput.files[0];
    if (!file) return showError("Choose an image first.");
    if (file.size > MAX_UPLOAD_BYTES)
      return showError("File too large. Maximum size is 5MB.");

    const body = new FormData();
    body.append("file", file); // field name must be "file"

    uploadBtn.disabled = true;
    try {
      const user = await api(`/api/users/${currentUser.id}/picture`, {
        method: "PATCH",
        body,
        auth: true,
      });
      setUser(user);
      pictureInput.value = "";
      showToast("Picture updated");
    } catch (err) {
      showError(err.message);
    } finally {
      uploadBtn.disabled = false;
    }
  });

  document
    .getElementById("remove-picture-btn")
    .addEventListener("click", async () => {
      errorBox.hidden = true;
      try {
        const user = await api(`/api/users/${currentUser.id}/picture`, {
          method: "DELETE",
          auth: true,
        });
        setUser(user);
        showToast("Picture removed");
      } catch (err) {
        showError(err.message);
      }
    });

  // ---- delete account ----
  document
    .getElementById("delete-account-btn")
    .addEventListener("click", async () => {
      errorBox.hidden = true;
      if (
        !confirm(
          "Delete your account and all your posts? This cannot be undone.",
        )
      )
        return;
      try {
        await api(`/api/users/${currentUser.id}`, {
          method: "DELETE",
          auth: true,
        });
        clearToken();
        window.location.href = "/";
      } catch (err) {
        showError(err.message);
      }
    });
})();
