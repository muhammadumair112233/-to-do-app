// Light and dark mode. The colours themselves are at the top of css/style.css.

const THEME_KEY = "todo-app.theme";
const systemDarkMode = window.matchMedia("(prefers-color-scheme: dark)");

// "light" or "dark" if the user pressed the button, or null to follow the device.
let chosenTheme = loadTheme();

function loadTheme() {
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    return savedTheme === "light" || savedTheme === "dark" ? savedTheme : null;
  } catch (error) {
    console.error("Could not load the theme:", error);
    return null;
  }
}

function getTheme() {
  return chosenTheme ?? (systemDarkMode.matches ? "dark" : "light");
}

function showTheme() {
  const theme = getTheme();
  // This sets <html data-theme="...">, which the CSS uses to pick the colours.
  document.documentElement.dataset.theme = theme;

  // The button does not exist yet the first time this runs.
  const button = document.querySelector("#theme-button");
  if (button) button.textContent = theme === "dark" ? "Light mode" : "Dark mode";
}

function toggleTheme() {
  chosenTheme = getTheme() === "dark" ? "light" : "dark";
  showTheme();

  try {
    localStorage.setItem(THEME_KEY, chosenTheme);
  } catch (error) {
    // The theme still changes, but it will not be remembered.
    console.error("Could not save the theme:", error);
  }
}

showTheme();

document.addEventListener("DOMContentLoaded", () => {
  showTheme();
  document.querySelector("#theme-button").addEventListener("click", toggleTheme);
});

// Follow the device if it switches between light and dark.
systemDarkMode.addEventListener("change", showTheme);

// Follow a change made in another tab.
window.addEventListener("storage", (event) => {
  if (event.key !== THEME_KEY && event.key !== null) return;

  chosenTheme = loadTheme();
  showTheme();
});
