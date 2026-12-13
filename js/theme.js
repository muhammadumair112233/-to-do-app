// Light and dark mode. The colours themselves are at the top of css/style.css.

const THEME_KEY = "todo-app.theme";
const systemDarkMode = window.matchMedia("(prefers-color-scheme: dark)");

// "light" or "dark" if the user chose one, or "system" to follow the device.
let themeChoice = loadTheme();

function loadTheme() {
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    return savedTheme === "light" || savedTheme === "dark" ? savedTheme : "system";
  } catch (error) {
    console.error("Could not load the theme:", error);
    return "system";
  }
}

function getTheme() {
  if (themeChoice !== "system") return themeChoice;
  return systemDarkMode.matches ? "dark" : "light";
}

function showTheme() {
  const theme = getTheme();
  // This sets <html data-theme="...">, which the CSS uses to pick the colours.
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content =
    theme === "dark" ? "#101513" : "#f3f5f4";

  // The button does not exist yet the first time this runs.
  const label = document.querySelector("#theme-button-label");
  if (label) label.textContent = theme === "dark" ? "Light mode" : "Dark mode";
}

function setTheme(choice) {
  themeChoice = choice;
  showTheme();

  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch (error) {
    // The theme still changes, but it will not be remembered.
    console.error("Could not save the theme:", error);
  }
}

showTheme();

document.addEventListener("DOMContentLoaded", showTheme);

// Follow the device if it switches between light and dark.
systemDarkMode.addEventListener("change", showTheme);
