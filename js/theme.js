// Light and dark mode, and the colour themes. The colours themselves are in css/themes.css.

const THEME_KEY = "todo-app.theme";
const systemDarkMode = window.matchMedia("(prefers-color-scheme: dark)");

const PALETTE_KEY = "todo-app.palette";
// "color" is only the small sample shown in Settings.
const PALETTES = {
  ocean: { name: "Ocean", color: "#3983f0" },
  forest: { name: "Forest", color: "#1f9d74" },
  grape: { name: "Grape", color: "#9a6be0" },
  berry: { name: "Berry", color: "#d6559c" },
  sunset: { name: "Sunset", color: "#d9702b" },
  graphite: { name: "Graphite", color: "#868a90" },
};

let palette = loadPalette();

function loadPalette() {
  try {
    const saved = localStorage.getItem(PALETTE_KEY);
    return Object.hasOwn(PALETTES, saved) ? saved : "ocean";
  } catch (error) {
    console.error("Could not load the colour theme:", error);
    return "ocean";
  }
}

function setPalette(name) {
  palette = name;
  showTheme();

  try {
    localStorage.setItem(PALETTE_KEY, name);
  } catch (error) {
    console.error("Could not save the colour theme:", error);
  }
}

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
  const root = document.documentElement;
  // This sets <html data-theme="..." data-color="...">, which the CSS uses to pick the colours.
  root.dataset.theme = theme;
  root.dataset.color = palette;

  // Phones colour the top of the browser to match. The CSS is not ready the first time.
  const pageColor = getComputedStyle(root).getPropertyValue("--color-page").trim();
  if (pageColor) document.querySelector('meta[name="theme-color"]').content = pageColor;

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
