"use strict";
/* Single post page: owner-only edit / delete */
(() => {
  const post = document.getElementById("post");
  if (!post) return;

  const postId = post.dataset.postId;
  const authorId = Number(post.dataset.authorId);

  const viewMode = document.getElementById("view-mode");
  const titleEl = document.getElementById("post-title");
  const contentEl = document.getElementById("post-content");
  const ownerActions = document.getElementById("owner-actions");
  const editForm = document.getElementById("edit-form");
  const editTitle = document.getElementById("edit-title");
  const editContent = document.getElementById("edit-content");
  const errEl = document.getElementById("post-error");
  const saveBtn = editForm.querySelector("button[type=submit]");

  // UI hint only: the API enforces ownership with a 403
  App.ready.then((u) => {
    ownerActions.hidden = !(u && u.id === authorId);
  });

  function toggleEdit(on) {
    viewMode.hidden = on;
    editForm.hidden = !on;
    setMsg(errEl, "");
    if (on) {
      editTitle.value = titleEl.textContent;
      editContent.value = contentEl.textContent;
      editTitle.focus();
    }
  }

  document
    .getElementById("edit-btn")
    .addEventListener("click", () => toggleEdit(true));
  document
    .getElementById("cancel-edit")
    .addEventListener("click", () => toggleEdit(false));

  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg(errEl, "");
    const title = editTitle.value.trim();
    const content = editContent.value.trim();
    if (!title || !content)
      return setMsg(errEl, "Title and content can't be empty.");

    saveBtn.disabled = true;
    try {
      const updated = await api(`/api/posts/${postId}`, {
        method: "PATCH",
        json: { title, content },
      });
      titleEl.textContent = updated.title;
      contentEl.textContent = updated.content;
      document.title = `${updated.title.slice(0, 50)} | FastAPI Blog`;
      toggleEdit(false);
      showToast("Changes saved.");
    } catch (err) {
      setMsg(errEl, err.message);
    } finally {
      saveBtn.disabled = false;
    }
  });

  document.getElementById("delete-btn").addEventListener("click", async () => {
    if (!confirm("Delete this post? This can't be undone.")) return;
    setMsg(errEl, "");
    try {
      await api(`/api/posts/${postId}`, { method: "DELETE" });
      location.href = "/";
    } catch (err) {
      setMsg(errEl, err.message);
    }
  });
})();
