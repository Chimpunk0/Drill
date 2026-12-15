# Drill design language: "Desk & Sheets"

This file describes how Drill looks and moves, so that anyone (people or
LLMs) adding UI keeps it consistent. Read it before changing styles or adding
a component. The tokens live in `src/styles/style.css`; this file explains
how to use them.

## 1. The idea in one paragraph

Drill is a tidy study desk. The **top bar and sidebars** are paper strips
pinned to the edges of a light grey **desk**. Quiz content is **loose sheets
of paper** resting on the desk, each held down with a strip of **washi tape**.
The person studying works like they would on paper: one **yellow
highlighter** marks what is chosen or active, and grading is done with a
teacher's **green and red pens** (highlight what is right, strike through
what is wrong, tick the finished sheet). It should feel **clean and calm
first, playful second**: playfulness comes from small, meaningful details,
never from noise.

## 2. Principles

1. **The question is the hero.** Content (questions, answers, explanations)
   is always the loudest thing on screen. Chrome, titles and decoration step
   back.
2. **One accent, used sparingly.** Highlighter yellow (`--hl`) is only for:
   the active item (current mode, current quiz set, pressed toggle), the
   chosen answer, and primary actions. If a screen has more than a few yellow
   spots, remove some.
3. **Every mark means something.** Tape, ticks, stamps, strikes and swipes
   each carry information (a sheet, a finished section, a verdict, a wrong
   answer, a selection). Don't add decoration that doesn't mean anything.
4. **Paper physics.** Things are sheets, cards, strips and notes. They have
   soft shadows from a top-left light, a slight tilt, and they move like
   paper (are dealt, tossed, dropped, slid under). Nothing glows, nothing has
   neon gradients, no glassmorphism.
5. **Hand-drawn, not messy.** Hand lettering, wobbly outlines and marker
   strokes are used on a clean grid with generous whitespace. Alignment stays
   precise even when shapes are wobbly.
6. **Fast for repeated use.** People answer hundreds of questions in a row.
   Animations are short, never block input, and never repeat something the
   user has to wait for. Reduced motion turns them off.
7. **Never colour alone.** Right and wrong are always also a symbol (✓ / ✗),
   a strike-through, or text.

## 3. Surfaces and layers

| Layer | Token | What it is |
| --- | --- | --- |
| Desk | `--desk` | Page background, with a faint paper-fibre texture. |
| Chrome | `--chrome` + `--shadow-chrome` | Top bar and left sidebar: pinned paper strips. |
| Sheet | `--sheet` + `--shadow-sheet` | Quiz sections, flashcards, result card. |
| Sunk | `--sheet-sunk` | Inset areas on a sheet: pills, inputs, the mode-switch track. |
| Float | `--shadow-float` | Modals, popovers, sticky dock, toasts (lifted off the desk). |
| Overlay | `--overlay-bg` + blur | Behind modals and the mobile drawer. |

Sheet rules:

- The paper of a sheet is drawn on `::before` with `transform: skewY(var(--tilt))`
  (tilts between about -0.3° and +0.35°, cycling per sheet), so the text stays
  crisp and never rotates. `::after` draws a lifted-corner shadow.
- Each sheet has a strip of washi tape at the top (`.section-title::before`),
  zig-zag cut ends, colour cycling `--tape-1…4` per sheet.
- Corners are almost square (2–6px). Sheets are paper, not cards with big
  radii.

## 4. Colour

Light and dark themes are both first-class. Always use tokens, never raw hex
values in components (the dark theme only works through tokens).

| Role | Tokens |
| --- | --- |
| Text | `--ink` (main), `--ink-2` (secondary), `--ink-3` (hints, labels; still ≥4.5:1 on the sheet) |
| Lines | `--line` (hairlines, dashed separators), `--line-strong` (outlines, chips) |
| Accent | `--hl` (highlighter), `--hl-soft` (tints, hover, selection band), `--hl-ink` (text on yellow) |
| Right | `--pen-green` (ink, chips), `--hl-green` (highlighter swipe) |
| Wrong | `--pen-red` (ink, strike), `--hl-red` (tint) |
| On pens | `--on-pen` (text on a filled green/red chip; white in light, near-black in dark) |
| Other pens | `--pen-amber` (warnings), `--pen-blue` (info, links) |
| Index cards | `--rule-blue` (ruled lines), `--rule-red` (margin/header rule) |
| Tape | `--tape-1` yellow, `--tape-2` mint, `--tape-3` pink, `--tape-4` blue |

Contrast rules: normal text ≥ 4.5:1, outlines and chips ≥ 3:1. Translucent
colours over dark backgrounds turn muddy, so dark-theme tape and highlights
are more opaque than in light.

## 5. Typography

| Use | Font | Notes |
| --- | --- | --- |
| Reading content (questions, answers, explanations) | `--font-body` (system sans) | 1–1.08rem, line-height ~1.45–1.6. |
| Voice of the app: brand, headings, section titles, buttons, labels, stamps, chips | `--font-hand` (Shantell Sans) | Weight 600–800. |
| Code | `--font-mono` | Dark code blocks; inline code as a small sunk pill. |

- Hand lettering is the app's voice, the body font is the content. Never
  set long reading text in the hand font.
- Page title (`h1`) is moderate (`clamp(1.45rem, 2.1vw, 1.95rem)`), so the
  first question stays visible above the fold.
- Small uppercase labels (sidebar group headers) use the hand font with
  letter spacing.
- When two fonts share a row (e.g. kicker label + meta pills), align them on
  the text baseline and check visually; Shantell has much taller ascenders.

## 6. Shape, spacing, sizing

- Radii: `--radius-sm` 6px, `--radius` 10px, `--radius-lg` 14px; pills are
  999px. Hand-drawn things use uneven radii
  (e.g. `50% 46% 52% 48%`, `6px 7px 5px 7px`).
- Content column: max `--sheet-width` (880px). Sheet padding ~2.6rem
  desktop, ~1.15rem mobile.
- Separate questions with dashed hairlines (`1.5px dashed var(--line)`), not
  boxes.
- Touch targets ≥ 44px on phones; icon buttons are 40px (44px on mobile).

## 7. Component patterns

**Marker buttons** (`src/ui/markerButtons.js`, `marker-buttons.css`, see also
`docs/marker-buttons.md`). Buttons get an injected SVG: a wobbly hand-drawn
outline, a paper fill, and highlighter strokes that draw on hover. Variants:
- *Default*: outlined paper button; the highlighter swipe draws on hover.
- *Primary* (`.btn-primary`, `.fo-btn-next`, `.sr-btn-primary`, …): filled with `--hl`. **No
  extra marker swipe**: the fill already is the highlighter, so hover just
  deepens the yellow.
- *Ghost* (`.top-bar-btn`, `.action-btn`): no outline or fill, only the
  highlighter swipe on hover. `aria-pressed="true"` keeps the swipe on.

**Highlighter marks.** The accent is applied as a marker *stroke*, not a flat
fill: several overlapping rounded strokes (`stroke-linecap: round`,
opacity ~0.7–0.8). Examples: the quiz/focus/flashcards mode switch, the active
quiz set, toolbar swipes. Each mode in the switch owns its own three strokes:
hovering (or keyboard focus) draws them in faintly (opacity ~0.3, staggered
`stroke-dashoffset` 1→0), selecting the mode (`aria-pressed="true"`) darkens
the same strokes to full ink (~0.78, dark ~0.94), and they stay while that mode
is active. The strokes never slide between modes. Hover-faint / selected-full
is the general rule for any "pick one" control.

**Answer options.** Written straight onto the sheet: no box per row. A
lettered chip (round = one answer, square = several) and the answer text.
Rows hang slightly into the margin so chips line up with the question text.
- Hover: faint `--hl` tint on the row.
- Selected: an `--hl-soft` band swipes across the row from the left, and the
  chip turns ink.
- Graded: the chip becomes ✓ (green fill) or ✗ (red fill); a missed correct
  answer gets a dashed green ✓. Correct text gets a green highlighter swipe,
  wrong text a red pen strike. Marks are drawn on the inline `.answer-ink`
  span with `box-decoration-break: clone`, so **each wrapped line gets its
  own mark**.

**Text answers.** Written on a ruled line (bottom border only), hand font;
focus adds a highlighter band behind the text.

**Feedback.** A margin note: tinted paper with a coloured left rule, title in
the hand font ("✓ Correct." / "✗ Incorrect."), explanation in body text.

**Stamps and ticks.** Rubber stamps (uppercase hand font, thick
`currentColor` border, slight rotation, `stamp-in` animation) give verdicts:
"NAILED IT" / "AGAIN" on the flashcard feedback note, a grade message on the
result card. A green hand-drawn tick appears in a sheet's corner (and next to
its sidebar entry) once every question on it is answered.

**Result card.** A sheet with the score circled in pen (SVG path drawn with
`stroke-dashoffset`), the percentage counting up, and a stamp. The colour
follows the grade tier (`data-tier`: great / good / ok / low).

**Focus cards & Flashcards.** Both sit on a ruled index card (blue ruled lines,
red header rule) over a small stack of cards beneath it.
- *Focus mode* (`#focus-view`, `src/styles/focus.css`) shows one interactive
  question at a time with the same option/grading marks as quiz mode and
  "NAILED IT" / "AGAIN" stamps.
- *Flashcards mode* (`#srs-view`, `src/styles/flashcards.css`) is Anki-style
  spaced repetition: question on front, answer revealed in place below a dashed
  divider, labelled count pills (new / learning / review), and a toggle between
  4-button Anki intervals (only `Good` wears `--hl` yellow; `Again` uses
  `--pen-red` text) and 2-way Swipe / Know-Don't-know controls with dragged
  rubber-stamp overlays.

**Progress.** A dashed pencil track; the filled part is pencil grey with a
small pencil riding its tip, which wiggles when an answer lands.

**Pills and chips.** Small rounded labels on `--sheet-sunk` or a translucent
sheet with a hairline ring; body font for data (counts), hand font for
status words.

**Sidebars.** Quiz sets have coloured index tabs; the active set gets a
highlighter band. Section filters use hand-drawn checkboxes (ink tick on
paper, no yellow). "Apply filter" stays plain until the selection changes,
then becomes primary with a small nudge.

**Toasts.** Sticky notes with tape that drop in.

**Icons.** Simple 1.6–2px stroke icons, round caps, slightly hand-drawn
paths, `currentColor`. No filled or multicolour icons.

## 8. Motion

| Token | Use |
| --- | --- |
| `--ease-out` `cubic-bezier(0.2, 0.8, 0.2, 1)` | Most transitions: slides, swipes, fades. |
| `--ease-spring` `cubic-bezier(0.34, 1.4, 0.5, 1)` | Small pops: chips, ticks, stamps, nudges. |

- Durations: 150–250ms for hover and state changes, 300–550ms for
  marks being drawn (highlight swipe, strike, circle), at most ~0.6s for
  page-level entrances (sheets fading in).
- Motion should mimic the physical action: highlighting swipes left to right,
  strikes are drawn, stamps press in, cards are dealt and tossed, notes drop.
- Repeated actions stay short (flashcard toss ~0.26s). Don't animate things
  that change on every click into long journeys; the mode switch, for
  example, never slides its strokes across; the chosen mode just darkens the
  strokes the hover already drew.
- Bigger moments get one signature effect each: the circular "lamp" reveal
  when switching themes (View Transitions), the card toss, the result
  circle and stamp.
- `prefers-reduced-motion: reduce` disables animations, transitions and View
  Transitions; the end state must still be correct without them.

## 9. Accessibility

- Keep native controls (inputs stay in the DOM, visually replaced).
- Every interactive element has a visible `:focus-visible` ring
  (2px ink, offset), including ghost buttons.
- Right and wrong are never colour-only (✓ / ✗, strike-through, labels).
- Check contrast in both themes (text ≥ 4.5:1, UI ≥ 3:1).
- Toggles expose state (`aria-pressed`, `aria-expanded`, `aria-current`).

## 10. Do / Don't

Do:
- Reuse tokens and existing patterns before inventing new ones.
- Put new content on a sheet; put new controls in the chrome, the dock or a
  float.
- Give each new mark a meaning, and a non-colour cue if it signals state.
- Check long real content (Czech text, code, multi-line answers), dark mode
  and a 390px-wide phone.

Don't:
- Add a second accent colour, gradients, glows or glass blur on content.
- Put a box/outline around every item; use spacing and hairlines.
- Use the hand font for paragraphs, or the body font for buttons.
- Use raw hex colours in components or `#fff` text on pen colours (use
  `--on-pen`).
- Add marker swipes on top of already-yellow surfaces.
- Add long or blocking animations to frequent actions.

## 11. Where things live

| File | Contents |
| --- | --- |
| `src/styles/style.css` | Tokens (light + dark), layout shell, top bar, mode switch, headings, result card, toasts, keyframes, responsive and reduced-motion rules. |
| `src/styles/quiz.css` | Sheets, tape, questions, options, grading marks, feedback, dock, code blocks, cloze and word-order. |
| `src/styles/focus.css` | Focus mode: ruled index card, stack, interactive options, stamps, card transitions. |
| `src/styles/flashcards.css` | Flashcards mode (Anki SRS): ruled index card, reveal-in-place answer, rating bar, swipe stamps, waiting/done screens. |
| `src/styles/sidebars.css` | Sidebars, structure tree, shortcut modal, command palette. |
| `src/styles/filters.css` | Quiz-set list, section checkboxes, Apply filter. |
| `src/styles/marker-buttons.css` + `src/ui/markerButtons.js` | Hand-drawn button system. |

## 12. Checking your work

Styles are written without seeing them, so always render and look. Take
screenshots of the hard states, not only the happy path: selected, graded
(right, wrong, missed), multi-line answers, code blocks, empty states, dark
theme, mobile (390px) and the narrow-desktop layout (~1280px with Structure
open). Compare before and after side by side.
