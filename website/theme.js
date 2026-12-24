// Light or dark: the visitor's saved choice, or their system's. Loaded in <head>, before the page
// is drawn, so a saved theme never flashes the other one first.
(() => {
  const KEY = "agentpaw-theme", root = document.documentElement, system = matchMedia("(prefers-color-scheme: dark)");
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* storage blocked: follow the system */ }
  if (saved === "light" || saved === "dark") root.dataset.theme = saved;
  const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : system.matches);

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme");
    const label = () => {
      const name = isDark() ? "Use light theme" : "Use dark theme";
      button.setAttribute("aria-label", name);
      button.title = name;
    };
    button.hidden = false;
    label();
    system.addEventListener("change", label);
    button.addEventListener("click", () => {
      root.dataset.theme = isDark() ? "light" : "dark";
      try { localStorage.setItem(KEY, root.dataset.theme); } catch { /* lasts for this page only */ }
      label();
    });
  });
})();
