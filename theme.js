(() => {
  const media = matchMedia("(prefers-color-scheme: dark)");
  let mode = "auto";
  try {
    mode = localStorage.getItem("wz-theme") || mode;
  } catch {}
  function apply() {
    const dark = mode === "dark" || (mode === "auto" && media.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector("meta[name=theme-color]").content = dark
      ? "#101723"
      : "#f3f5f9";
  }
  apply();
  media.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    const select = document.getElementById("theme");
    select.value = mode;
    select.onchange = () => {
      mode = select.value;
      apply();
      try {
        localStorage.setItem("wz-theme", mode);
      } catch {}
    };
  });
})();
