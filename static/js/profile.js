"use strict";
/* Author page: follow / unfollow button */
(() => {
  const box = document.getElementById("profile");
  if (!box) return;

  const uid = Number(box.dataset.userId);
  const btn = document.getElementById("follow-btn");
  const editLink = document.getElementById("edit-profile-link");
  let following = false;

  function render() {
    btn.textContent = following ? "Following" : "Follow";
    btn.title = following ? "Click to unfollow" : "";
    btn.classList.toggle("primary", !following);
    btn.setAttribute("aria-pressed", String(following));
  }

  (async () => {
    const me = await App.ready;

    if (me && me.id === uid) {
      editLink.hidden = false;
      return;
    } // own profile

    btn.hidden = false;
    if (!me) {
      render();
      btn.addEventListener("click", () => {
        location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
      });
      return;
    }

    try {
      const profile = await api(`/api/users/${uid}`); // includes is_following for logged-in viewers
      following = !!profile.is_following;
    } catch {}
    render();

    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        if (following) {
          await api(`/api/users/follow/${uid}`, { method: "DELETE" });
          following = false;
        } else {
          try {
            await api(`/api/users/follow/${uid}`, { method: "POST" });
          } catch (err) {
            if (err.status !== 409) throw err; // 409 = already following -> state is just stale
          }
          following = true;
        }
        render();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        btn.disabled = false;
      }
    });
  })();
})();
