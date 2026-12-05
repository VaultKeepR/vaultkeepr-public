

(function () {
  try {
    var theme = localStorage.getItem("vaultkeeper_theme") || "dark";
    document.documentElement.setAttribute("data-theme", theme);
    var bg = theme === "light" ? "#faf7f5" : "#080505";
    if (
    theme === "system" &&
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: light)").matches)
    {
      bg = "#faf7f5";
    }
    document.documentElement.style.backgroundColor = bg;
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "dark");
  }
})();