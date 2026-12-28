// Light, unless the visitor chose dark. Loaded in <head>, before the page is drawn, so a saved theme
// never flashes the other one first.
(() => {
  const KEY = "agentpaw-theme", root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* storage blocked: stay light */ }
  if (saved === "light" || saved === "dark") root.dataset.theme = saved;
  const isDark = () => root.dataset.theme === "dark";

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme");
    const label = () => {
      const name = isDark() ? "Use light theme" : "Use dark theme";
      button.setAttribute("aria-label", name);
      button.title = name;
    };
    button.hidden = false;
    label();
    button.addEventListener("click", () => {
      root.dataset.theme = isDark() ? "light" : "dark";
      try { localStorage.setItem(KEY, root.dataset.theme); } catch { /* lasts for this page only */ }
      label();
    });
  });
})();
