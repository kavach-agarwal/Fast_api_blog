"use strict";

// Used by home.html and user_posts.html. Loads posts with cursor pagination:
// GET {endpoint}?limit=10&id=<last id>&date_posted=<last date>
(async function () {
  const feed = document.getElementById("feed");
  if (!feed) return;

  const endpoint = feed.dataset.endpoint;
  const list = document.getElementById("feed-list");
  const status = document.getElementById("feed-status");
  const loadMore = document.getElementById("load-more");
  const PAGE_SIZE = 10;

  let cursor = null;
  let loading = false;

  async function loadPage() {
    if (loading) return;
    loading = true;
    loadMore.disabled = true;
    status.textContent = list.children.length ? "" : "Loading…";

    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (cursor) {
        params.set("id", cursor.id);
        params.set("date_posted", cursor.date_posted); // sent back exactly as received
      }
      const data = await api(`${endpoint}?${params}`);

      data.posts.forEach((post) => list.appendChild(createPostCard(post)));
      cursor = data.next_cursor;
      loadMore.hidden = !data.has_more;
      status.textContent = list.children.length ? "" : "No posts yet.";
    } catch (err) {
      status.textContent = err.message;
    } finally {
      loading = false;
      loadMore.disabled = false;
    }
  }

  loadMore.addEventListener("click", loadPage);
  loadPage();

  // ---- New post form (home page only) ----
  const newPost = document.getElementById("new-post");
  if (!newPost) return;

  await userReady;
  if (!currentUser) return;
  newPost.hidden = false;

  const form = document.getElementById("new-post-form");
  const errorBox = document.getElementById("new-post-error");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.hidden = true;

    const title = document.getElementById("np-title").value.trim();
    const content = document.getElementById("np-content").value.trim();
    if (!title || !content) {
      errorBox.textContent = "Title and content are required.";
      errorBox.hidden = false;
      return;
    }

    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const post = await api("/api/posts", {
        method: "POST",
        json: { title, content },
        auth: true,
      });
      list.prepend(createPostCard(post));
      status.textContent = "";
      form.reset();
      showToast("Post published");
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
})();
