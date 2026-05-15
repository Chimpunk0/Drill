# Marker Buttons

The marker button effect is generated in code. It does not use image assets.

Main files:

- `src/ui/markerButtons.js` controls which buttons are enhanced, the outline variants, and the marker stroke paths.
- `src/styles/style.css` controls stroke width, colors, opacity, blur, and animation timing.

## How The System Works

Each enhanced button keeps its real `<button>` element for accessibility and click behavior. JavaScript wraps the button text in a content span and injects an SVG layer behind it.

On hover or keyboard focus:

1. The script chooses a random item from `SHAPE_VARIANTS`.
2. It measures the real button width and height.
3. It generates:
   - a hand-drawn outline path,
   - a paper fill path,
   - two darker pressure strokes,
   - one or more marker highlight strokes.
4. CSS animates the marker strokes with `stroke-dashoffset`.

## Shape Variant Fields

Variants live in `SHAPE_VARIANTS` in `src/ui/markerButtons.js`.

Example:

```js
{
    top: [0.2, -1.8, 0.5],
    bottom: [-0.4, 1.4, -0.8],
    left: 0.4,
    right: -0.5,
    highlight: [0.5],
    highlightStyle: "single-swipe",
}
```

Field meanings:

- `top`: small vertical offsets for the top outline curve.
- `bottom`: small vertical offsets for the bottom outline curve.
- `left`: horizontal wobble for the left side.
- `right`: horizontal wobble for the right side.
- `highlight`: vertical marker stroke positions relative to the button center.
- `highlightStyle`: which marker stroke generator to use.

Use small numbers for outline offsets. A good range is usually `-2` to `2`.

## Marker Styles

### `single-swipe`

A single smooth highlighter pass across the button. This is the most neutral and reliable style.

Best for common actions.

### `double-swipe`

Two overlapping marker passes. The second pass sits slightly lower and starts a little earlier/later depending on the generated path.

Best when the hover should feel clearly hand-applied.

### `chunky`

A thick main stroke with a smaller secondary pass. This creates a heavy marker look.

Best for playful primary actions.

### `broken`

Three short marker segments placed close together. Each segment starts with a small delay so it reads like several quick marker touches instead of one continuous stroke.

Best for a rough, imperfect highlight.

### `diagonal`

A single slanted pass. It starts lower on the left and ends higher on the right.

Best for more energetic hover motion.

### `underline`

A marker stroke near the bottom of the button. It feels more like an underline than a full fill.

Best for smaller or quieter buttons.

### `wide`

A broad highlighter fill plus a thinner extra pass. This is the closest to a full marker fill.

Best for prominent actions where the hover effect should be obvious.

### `scribble`

Two thin, wavy strokes with larger vertical movement.

Best for an intentionally messy school-notes feel.

### `staggered`

Two strokes that start at different horizontal positions. One is thinner and one is heavier.

Best for asymmetrical, hand-drawn variety.

### `blob`

A thick, wavy, uneven pass. It is intentionally soft and patchy.

Best for the most expressive marker effect.

## Tuning Stroke Appearance

Stroke appearance is controlled in `src/styles/style.css`.

Important classes:

```css
.marker-button__highlight
.marker-button__highlight--thin
.marker-button__highlight--fat
.marker-button__highlight--wide
.marker-button__highlight--short
```

Useful properties:

- `stroke-width`: marker thickness.
- `filter: blur(...)`: soft marker edge.
- `opacity`: marker strength.
- `animation-duration`: draw speed.
- `animation-delay`: stagger between multiple strokes.

## Adding A New Marker Style

1. Add a new `highlightStyle` name in `SHAPE_VARIANTS`.
2. Add a new `case` in `buildHighlightPaths()`.
3. Return one or more `markerPath(...)` calls.

Example:

```js
case "my-style":
    return [
        markerPath(`M ${innerLeft},${firstY} C ... ${innerRight},${firstY}`, "marker-button__highlight--fat"),
    ];
```

The path commands are SVG path syntax:

- `M x,y` means move to start point.
- `C x1,y1 x2,y2 x,y` means draw a Bezier curve.

The code usually uses `width * 0.25`, `width * 0.5`, and similar values so the stroke scales with button size.
