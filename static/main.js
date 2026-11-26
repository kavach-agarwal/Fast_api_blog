(() => {
  const html = document.documentElement;
  const icon = document.getElementById("themeIcon");
  const text = document.getElementById("themeText");

  function setTheme(t) {
    html.setAttribute("data-bs-theme", t);
    localStorage.setItem("theme", t);
    icon.className = t === "dark" ? "bi bi-moon-stars-fill" : "bi bi-sun-fill";
    text.textContent = t === "dark" ? "Dark" : "Light";
  }

  document.getElementById("themeBtn").addEventListener("click", () => {
    setTheme(html.getAttribute("data-bs-theme") === "dark" ? "light" : "dark");
  });

  setTheme(localStorage.getItem("theme") || "dark");
})();
