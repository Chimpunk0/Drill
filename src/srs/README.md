# Anki-Style Spaced Repetition Flashcards (`src/srs/`)

- `srs.js`: Pure SM-2 / V3 scheduler (learning steps, graduating & easy intervals, ease factor, deterministic fuzz, DST-safe 4:00 AM local day rollover, daily new cap, queue interleaving, content fingerprinting).
- `srsStore.js`: Per-set `localStorage` persistence (`${STORAGE_KEY}_srs`) with read-modify-write, multi-level undo, and global UI preferences (`drill_srs_prefs`).
- `srsView.js`: Desk & Sheets index-card UI supporting reveal-in-place, Anki 4-button rating, Swipe / 2-button Know/Don't-know mode, live intraday countdown & learn-ahead, cram mode (no reschedule), and keyboard shortcuts.
