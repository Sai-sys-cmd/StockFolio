export const THEMES = { system: "Match device", light: "Light", dark: "Dark" };

export const getTheme = () => document.documentElement.dataset.theme || "system";

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("theme", theme);
}
