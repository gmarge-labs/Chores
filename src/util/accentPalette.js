// Canonical accent-color palette. All kid pickers + accent-rendering surfaces
// import from here so the set stays in sync. Each entry: { name, deep, light }.
export const ACCENT_PALETTE = [
  { name: "Orange",    deep: "#f07a45", light: "#ff9d57" },
  { name: "Peach",     deep: "#ff9966", light: "#ffc8a8" },
  { name: "Salmon",    deep: "#fa7e7e", light: "#ffaaa3" },
  { name: "Coral",     deep: "#e05541", light: "#ff8a73" },
  { name: "Red",       deep: "#d94545", light: "#ff7a7a" },
  { name: "Maroon",    deep: "#800020", light: "#b34050" },
  { name: "Burgundy",  deep: "#722f37", light: "#a55a64" },
  { name: "Pink",      deep: "#c22f7e", light: "#ff8db7" },
  { name: "Rose",      deep: "#d36584", light: "#f098ad" },
  { name: "Magenta",   deep: "#b54fc9", light: "#e08fff" },
  { name: "Plum",      deep: "#9d4d8e", light: "#c280b3" },
  { name: "Lavender",  deep: "#b099d8", light: "#d3c2f0" },
  { name: "Purple",    deep: "#7e60df", light: "#b99cff" },
  { name: "Indigo",    deep: "#4338a8", light: "#7a72cc" },
  { name: "Navy",      deep: "#1e3a8a", light: "#5a7ad6" },
  { name: "Blue",      deep: "#3f84db", light: "#8fc4ff" },
  { name: "Sky",       deep: "#6bbef0", light: "#a5dafa" },
  { name: "Petroleum", deep: "#1f5e7a", light: "#4f8aab" },
  { name: "Cyan",      deep: "#2ba8c0", light: "#6ad8ee" },
  { name: "Teal",      deep: "#2f9f8f", light: "#4fc7b5" },
  { name: "Mint",      deep: "#46c0a0", light: "#7be0c0" },
  { name: "Emerald",   deep: "#1b8c5a", light: "#46b07e" },
  { name: "Green",     deep: "#4fa84f", light: "#7ed87e" },
  { name: "Olive",     deep: "#6b7d2c", light: "#9aaf52" },
  { name: "Army",      deep: "#4b5320", light: "#8a9456" },
  { name: "Yellow",    deep: "#e6a800", light: "#ffd97a" },
  { name: "Mustard",   deep: "#b88300", light: "#d8a830" },
  { name: "Tan",       deep: "#a07a4e", light: "#c8a378" },
  { name: "Slate",     deep: "#5a6f8a", light: "#8aa0bb" },
  { name: "Charcoal",  deep: "#4a4a4a", light: "#7a7a7a" },
];

export const lightFor = (deep) =>
  ACCENT_PALETTE.find(c => c.deep === deep)?.light || deep;
