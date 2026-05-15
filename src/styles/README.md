# Style Modules

`index.html` loads the CSS files in this order:

1. `style.css` - global tokens, page shell, top toolbar, shared buttons, errors, animations, and theme toggle.
2. `sidebars.css` - sidebars, tree navigation, shortcut settings, and command palette.
3. `editor.css` - quiz editor modal and form controls.
4. `filters.css` - section filter and quiz set selector controls.
5. `quiz.css` - standard quiz sections, answer rows, text inputs, and feedback panels.
6. `flashcards.css` - flashcard mode and the legal-pad theme.
7. `marker-buttons.css` - reusable hand-drawn SVG marker button styling.

Keep order-sensitive overrides near the end of the feature file that owns them.
