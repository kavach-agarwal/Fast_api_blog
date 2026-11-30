"use strict";
/* Account page: picture, details, delete account */
(() => {
  const el = (id) => document.getElementById(id);
  const avatar = el("acc-avatar");
  const fileInput = el("picture-input");
  const uploadBtn = el("upload-btn");
  const removeBtn = el("remove-picture-btn");
  const profileForm = el("profile-form");
  const inUsername = el("input-username");
  const inEmail = el("input-email");
  const picErr = el("picture-error");
  const profErr = el("profile-error");
  const delErr = el("delete-error");

  let me = null;
  let previewUrl = null;

  function fill() {
    setAvatar(avatar, me.image_path);
    el("acc-username").textContent = me.username;
    el("acc-email").textContent = me.email;
    inUsername.value = me.username;
    inEmail.value = me.email;
    removeBtn.disabled = me.image_file === null; // null => no custom picture
    App.user = me;
    App.applyAuth(me); // refresh navbar avatar + name
  }

  (async () => {
    const user = await App.ready;
    if (!user) {
      location.replace("/login?next=/account");
      return;
    }
    me = user;
    fill();
  })();

  // preview before upload
  fileInput.addEventListener("change", () => {
    setMsg(picErr, "");
    const f = fileInput.files[0];
    uploadBtn.disabled = !f;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (f) {
      previewUrl = URL.createObjectURL(f);
      avatar.src = previewUrl;
    } else if (me) {
      setAvatar(avatar, me.image_path);
    }
  });

  uploadBtn.addEventListener("click", async () => {
    const f = fileInput.files[0];
    if (!f) return;
    setMsg(picErr, "");
    uploadBtn.disabled = true;
    uploadBtn.textContent = "Uploading…";
    try {
      const form = new FormData();
      form.append("file", f); // field name must match the endpoint's `file` parameter
      me = await api(`/api/users/${me.id}/picture`, { method: "PATCH", form });
      fileInput.value = "";
      fill();
      showToast("Profile picture updated.");
    } catch (err) {
      setMsg(picErr, err.message);
      uploadBtn.disabled = false;
    } finally {
      uploadBtn.textContent = "Upload picture";
    }
  });

  removeBtn.addEventListener("click", async () => {
    setMsg(picErr, "");
    removeBtn.disabled = true;
    try {
      me = await api(`/api/users/${me.id}/picture`, { method: "DELETE" });
      fileInput.value = "";
      uploadBtn.disabled = true;
      fill();
      showToast("Profile picture removed.");
    } catch (err) {
      setMsg(picErr, err.message);
      removeBtn.disabled = false;
    }
  });

  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg(profErr, "");
    const username = inUsername.value.trim();
    const email = inEmail.value.trim();
    if (!username || !email)
      return setMsg(profErr, "Username and email can't be empty.");

    const changes = {};
    if (username !== me.username) changes.username = username;
    if (email.toLowerCase() !== me.email.toLowerCase()) changes.email = email;
    if (!Object.keys(changes).length) return showToast("Nothing to save.");

    const btn = profileForm.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      me = await api(`/api/users/${me.id}`, { method: "PATCH", json: changes });
      fill();
      showToast("Changes saved.");
    } catch (err) {
      setMsg(profErr, err.message);
    } finally {
      btn.disabled = false;
    }
  });

  el("delete-account-btn").addEventListener("click", async () => {
    if (
      !confirm("Delete your account and all your posts? This can't be undone.")
    )
      return;
    setMsg(delErr, "");
    try {
      await api(`/api/users/${me.id}`, { method: "DELETE" });
      App.clearToken();
      location.href = "/";
    } catch (err) {
      setMsg(delErr, err.message);
    }
  });
})();
