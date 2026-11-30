"use strict";
/* Cursor-paginated feed (home + user posts) and the "new post" form on home */
(() => {
  const root = document.getElementById("feed");
  if (!root) return;

  const endpoint = root.dataset.endpoint;
  const list = document.getElementById("feed-list");
  const statusEl = document.getElementById("feed-status");
  const moreBtn = document.getElementById("load-more");
  const PAGE = 10;
  const EXCERPT = 260;

  let cursor = null; // { id, date_posted } from the previous page
  let loading = false;
  let done = false;
  let emptyEl = null;

  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text; // textContent => no XSS
    return e;
  }

  function postCard(post) {
    const author = post.author || {};
    const art = h("article", "post");

    const avatarLink = h("a", "post-avatar");
    avatarLink.href = `/users/${author.id}/posts`;
    const img = h("img", "avatar avatar-md");
    img.alt = "";
    setAvatar(img, author.image_path);
    avatarLink.appendChild(img);

    const main = h("div", "post-main");

    const meta = h("div", "post-meta");
    const who = h("a", "author", author.username || "Unknown");
    who.href = `/users/${author.id}/posts`;
    const time = h("time", "", formatDate(post.date_posted));
    time.dateTime = post.date_posted;
    meta.append(who, time);

    const title = h("h2", "post-title");
    const titleLink = h("a", "", post.title);
    titleLink.href = `/posts/${post.id}`;
    title.appendChild(titleLink);

    const flat = (post.content || "").replace(/\s+/g, " ").trim();
    const cut = flat.length > EXCERPT;
    const excerpt = h(
      "p",
      "post-excerpt",
      cut ? flat.slice(0, EXCERPT).trimEnd() + "… " : flat,
    );
    if (cut) {
      const more = h("a", "read-more", "Read more");
      more.href = `/posts/${post.id}`;
      excerpt.appendChild(more);
    }

    main.append(meta, title, excerpt);
    art.append(avatarLink, main);
    return art;
  }

  function clearEmpty() {
    if (emptyEl) {
      emptyEl.remove();
      emptyEl = null;
    }
  }

  async function load() {
    if (loading || done) return;
    loading = true;
    moreBtn.disabled = true;
    statusEl.textContent = list.children.length ? "Loading…" : "Loading posts…";

    const params = new URLSearchParams({ limit: String(PAGE) });
    if (cursor) {
      params.set("id", cursor.id);
      params.set("date_posted", cursor.date_posted); // URLSearchParams encodes "+" / ":" safely
    }

    try {
      const data = await api(`${endpoint}?${params}`, { auth: false });
      data.posts.forEach((p) => list.appendChild(postCard(p)));

      if (!list.children.length) {
        emptyEl = h("div", "empty", "No posts yet.");
        list.appendChild(emptyEl);
      }

      cursor = data.next_cursor;
      done = !data.has_more;
      moreBtn.hidden = done;
      statusEl.textContent =
        done && list.children.length > PAGE ? "You've reached the end." : "";
    } catch (err) {
      statusEl.textContent = err.message;
      moreBtn.textContent = "Try again";
      moreBtn.hidden = false;
    } finally {
      loading = false;
      moreBtn.disabled = false;
    }
  }

  moreBtn.addEventListener("click", () => {
    moreBtn.textContent = "Load more";
    load();
  });

  // auto-load when the button scrolls into view; the button stays as a fallback
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      (entries) => {
        if (
          entries.some((e) => e.isIntersecting) &&
          !moreBtn.hidden &&
          !loading
        )
          load();
      },
      { rootMargin: "300px" },
    ).observe(moreBtn);
  }

  load();

  // ---- new post form (home only) ----
  const npSection = document.getElementById("new-post");
  if (npSection) {
    const form = document.getElementById("new-post-form");
    const titleIn = document.getElementById("np-title");
    const contentIn = document.getElementById("np-content");
    const errEl = document.getElementById("new-post-error");
    const btn = form.querySelector("button[type=submit]");

    App.ready.then((u) => {
      npSection.hidden = !u;
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setMsg(errEl, "");
      const title = titleIn.value.trim();
      const content = contentIn.value.trim();
      if (!title || !content)
        return setMsg(errEl, "Add a title and some content.");

      btn.disabled = true;
      btn.textContent = "Publishing…";
      try {
        const post = await api("/api/posts", {
          method: "POST",
          json: { title, content },
        });
        clearEmpty();
        list.prepend(postCard(post));
        form.reset();
        showToast("Published.");
      } catch (err) {
        setMsg(errEl, err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "Publish";
      }
    });
  }
})();
