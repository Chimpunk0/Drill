# UI Modules

`ui.js` is the compatibility hub. It imports focused UI modules, binds DOM
events, and exposes the same functions on `window` for older parts of the app.

- `strings.js` keeps user-facing UI labels in one place.
- `shortcuts.js` owns keyboard shortcut storage and the shortcut settings modal.
- `sidebars.js` owns left/right sidebar visibility and responsive setup.
- `commandPalette.js` owns command search, rendering, and command execution.
- `treeNav.js` owns the generated quiz structure tree and scroll highlighting.
- `sectionFilter.js` owns section filtering controls.
- `markerButtons.js` owns the hand-drawn SVG marker button enhancement.
