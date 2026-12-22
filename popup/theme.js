// Apply the saved theme before the panel draws, so it never flashes the wrong colors.
// "auto" (default) follows Chrome's light or dark setting.
(function () {
  const t = localStorage.getItem("curatorTheme");
  if (t === "dark" || t === "light") document.documentElement.dataset.theme = t;
})();
