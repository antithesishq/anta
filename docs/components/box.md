# Box

Use `Box` to lay out children, make a region draggable, or track its size,
overflow, and rendering context. For custom input gestures, see [Capture](./capture.md).

## Display

Box defaults to block layout. Set `display` for flex or grid and `gap` to
space the children. Use numbers for pixels or strings for CSS lengths and
shorthand, such as `padding="8px 16px"` or `margin="0 auto"`. Use a bare
`round` for fully rounded corners.

Box defaults to `position: relative`. Set `position: static` to let another
positioned ancestor contain absolutely positioned children. Replace demo
classes like `.display-demo` with your own selectors.

```tsx
const chips = [1, 2, 3].map(key => <span key={key} className="chip" />)

<Box round={8} padding={10} className="display-demo" style={{ width: 150 }}>
  {chips}
</Box>
<Box display="flex" round={8} gap={6} padding={10} className="display-demo" style={{ width: 150 }}>
  {chips}
</Box>
<Box display="grid" round={8} gap={6} padding={10} className="display-demo"
  style={{ width: 150, gridTemplateColumns: '1fr 1fr' }}>
  {chips}
</Box>
```

```css
.display-demo { border: 1px solid var(--border-4); }
.display-demo .chip { display: block; flex: 1; width: 100%; height: 22px; border-radius: 4px; background: var(--bg-4-brand); }
.display-demo .chip + .chip { margin-top: 6px; }
.display-demo[display] .chip + .chip { margin-top: 0; }
```

## Overflow

Set `observe="overflow"` to style the difference between content that fits,
clips, or scrolls. These examples use `:state(clipped-x)` and
`:state(scrollable-y)` to change the border. Use `observe="edges"` to track
which edges hide content as the reader scrolls. `fade` keeps both sets of
states current.

```tsx
<Box observe="overflow" round={8} className="edge" style={{ width: 150 }}>Content that fits.</Box>

<Box observe="overflow" round={8} className="edge" style={{ width: 150, overflow: 'hidden', whiteSpace: 'nowrap' }}>
  A label too long for this box.
</Box>

<Box observe="overflow" round={8} className="edge" style={{ width: 150, height: 56, overflowY: 'auto' }}>
  One. Two. Three. Four. Five. Six. Seven. Eight. Nine. Ten.
</Box>
```

```css
.edge { padding: 10px; border: 1px solid var(--border-4); }
.edge:state(clipped-x) { border-color: var(--border-3-warning); }
.edge:state(scrollable-y) { border-color: var(--border-3-info); }
```

### Drag to scroll

Set `dragScroll` to drag overflow with a mouse. Box uses `overflow: auto`
and hides the scrollbars. Use CSS to constrain the scroll axes. Dragging
stops on release, and wheel and touch scrolling stay native. Add
`tabIndex={0}` to let readers focus the Box and scroll with the keyboard.

Pair `edgeScroll` with `fade` to scroll half the Box's visible width when you
click or tap a faded horizontal edge. The target extends up to 16 px into
the Box and responds only when there is more content in that direction. Press
farther inside to use a control that crosses the strip. With reduced motion,
the jump is instant.

Drag the tags or the space around the controls to scroll. Enter a search or
select a status, then select **Reset** to restore both fields.

```tsx
<form style={{ width: 'min(460px, 100%)' }}>
  <Box dragScroll edgeScroll fade display="flex" gap={12} padding={12} round={8} tabIndex={0}
    role="region" aria-label="Project filters"
    style={{ alignItems: 'end', border: '1px solid var(--border-4)' }}>
    <Button type="reset" label="Reset" style={{ flex: 'none' }} />
    <Input aria-label="Search" placeholder="Search" name="search" style={{ flex: '0 0 132px' }} />
    <Select aria-label="Status" name="status" options={['All', 'Open', 'Closed']}
      defaultValue="All" style={{ flex: '0 0 132px' }} />
    {['Frontend', 'Design systems', 'Accessibility', 'Performance'].map(label => (
      <Tag key={label} size="small" label={label} style={{ flex: 'none' }} />
    ))}
  </Box>
</form>
```

### Fading a clipped edge

Set `fade` to show where overflow continues. It measures on connection, even
off screen. Set `fadeSize` to change the depth.

```tsx
const TAGS = ['frontend', 'design-system', 'a11y', 'performance']

<Box fade fadeSize={32} round display="flex" gap={6} className="fade-demo" style={{ width: 190, overflowX: 'auto' }}>
  {TAGS.map((t) => <Tag key={t} size="small" label={t} />)}
</Box>

<Box fade fadeSize={32} round={8} className="fade-demo" style={{ width: 190, height: 56, overflowY: 'auto' }}>
  One. Two. Three. Four. Five. Six. Seven. Eight. Nine. Ten. Eleven. Twelve.
</Box>
```

```css
.fade-demo { flex-wrap: nowrap; padding: 10px; border: 1px solid var(--border-4); }
.fade-demo a-tag { flex: 0 0 auto; }
```

The mask fades the padding box and clears after the last edge is revealed.
With `dragScroll` or `edgeScroll`, keyboard focus on Box pauses the mask to
keep the focus ring visible. Reduced motion skips the fade transition.

For a custom edge indicator, select `observe="edges"` and match
`:state(hidden-start-x)`, `:state(hidden-end-x)`, `:state(hidden-start-y)`,
or `:state(hidden-end-y)`.

### Tooltip on clipped content

Place `<Tooltip truncatedOnly>` inside Box to reveal the full content when
either axis clips, including when wrapped children overflow. Tooltip checks
clipping on demand, so you can omit `observe`.

```tsx
const TAGS = ['frontend', 'design-system', 'a11y', 'performance']

<Box display="flex" round={8} gap={6} className="tag-box" style={{ width: 190, height: 34 }}>
  {TAGS.map((t) => <Tag key={t} size="small" label={t} />)}
  <Tooltip truncatedOnly>{TAGS.join(' · ')}</Tooltip>
</Box>
<Box display="flex" round={8} gap={6} className="tag-box" style={{ width: 190, height: 34 }}>
  <Tag size="small" label="frontend" />
  <Tooltip truncatedOnly>frontend</Tooltip>
</Box>
```

```css
.tag-box { flex-wrap: wrap; padding: 6px; overflow: hidden; border: 1px solid var(--border-4); }
```

## Measurements

`onMeasureChange` reports an initial snapshot, then reports when a selected
field changes. `current` contains all measurement fields, and `changed`
contains the differences since the previous event. If you omit measurement
selections, `onMeasureChange` selects `size`. `onContextChange` adds `context`.

Choose one `observe` value or combine independent triggers with an array such
as `observe={['size', 'edges']}`. See the [measurement fields](#boxmeasurement).

| Selection | Reports when |
| --- | --- |
| `width` or `height` | The corresponding border-box dimension changes. |
| `size` | Either border-box dimension changes. |
| `context` | The rendering context changes. See [Context](#context). |
| `overflow` | The viewport or content dimensions, clipping, or scrollability change. |
| `edges` | An edge starts or stops hiding content. |
| `scroll` | `scrollLeft` or `scrollTop` changes. |
| `all` | Any measurement or context field changes. |

Use `size` to track the Box itself without watching children or scroll offsets.
`overflow` watches content changes. Pick `edges` for indicators that update
only as a hidden edge changes. `scroll` and `all` can report every frame.

### Limit measurement work

Measurement reports pause off screen and resume with a fresh snapshot. Pass
`observeOffscreen` if you need reports while the Box is outside the viewport.

`throttle` sets the minimum interval in milliseconds after the first read.
A trailing read uses the latest values. The interval applies to measurements,
CSS states, and measurement events. When only `fade` watches scroll, the
default is 50 ms for scroll-triggered reads. Other reads are frame-based by
default. Pass `0` to use frame-based updates for all reads. Negative and
non-finite values also use `0`. Read `box.measurement` for a fresh snapshot.

### Measure descendants

Set `includeRectsFor` to add matching descendants to each report.
`current.rects` lists their [positions and dimensions](#boxrect) in document
order, relative to the Box's top-left border edge. `changed.rects` appears
when the list differs from the previous report. Read `box.measurement.rects`
for an on-demand result.

Keep the selector narrow, especially with `observe="scroll"`, where Box
can measure each match per frame. A longer `throttle` interval reduces
reads and delays edge updates. Resize or scroll the preview to see the
first content row's rect alongside the Box measurements.

```tsx title="measurechange"
const [measurement, setMeasurement] = useState<BoxMeasurement | null>(null)

<Box
  round={8}
  className="measure-probe-box"
  observe={['size', 'overflow', 'edges', 'scroll']}
  fade
  includeRectsFor=".measure-probe-target"
  throttle={100}
  onMeasureChange={(_, { current }) => setMeasurement(current)}
>
  <Text size="small" priority="tertiary">Resize or scroll this Box.</Text>
  <div className="measure-probe-wide measure-probe-target">wide content, so both axes overflow</div>
  <div className="measure-probe-wide">and a second line, so the vertical axis does too</div>
  <div className="measure-probe-wide">and a third</div>
</Box>

<div className="measure-probe-readout">
  {Object.entries(measurement ?? {}).map(([field, value]) => field === 'rects' && Array.isArray(value)
    ? <div key={field} className="measure-probe-rects">
        <Tag size="small" label="rects" value={`${value.length} match${value.length === 1 ? '' : 'es'}`} />
        <pre><code>{JSON.stringify(value, null, 2)}</code></pre>
      </div>
    : <Tag key={field} size="small" label={field} value={String(value)} />
  )}
</div>
```

```css
.measure-probe-box {
  resize: both;
  overflow: auto;
  inline-size: 320px;
  block-size: 132px;
  min-inline-size: 120px;
  min-block-size: 64px;
  padding: 10px;
  border: 1px solid var(--border-4);
}
.measure-probe-wide { inline-size: 520px; padding-block: 6px; }
.measure-probe-readout { display: flex; flex-wrap: wrap; gap: 6px; }
.measure-probe-rects { flex-basis: 100%; min-width: 0; }
.measure-probe-rects pre { margin: 4px 0 0; padding: 8px; border: 1px solid var(--border-4); border-radius: 4px; background: var(--bg-2); white-space: pre-wrap; overflow-wrap: anywhere; }
```

Use the kebab-case form of an overflow or edge field in CSS. For example,
`clippedX` maps to `:state(clipped-x)`.

## Context

Use `onContextChange` when JavaScript needs to react to theme, focus, or
device changes. It reports `{ changed, current }`. Use `:focus-within`,
mode classes, and media queries for CSS. See the [context fields](#boxcontext).

Switch themes to see the difference between `mode` and `globalMode`. The
`.light` Box stays light while `globalMode` follows the document. Resize or
zoom to update the readout. Browsers may freeze version numbers, so choose
behavior with `pointer`, `hover`, or a feature test.

```tsx title="contextchange"
import { useState } from 'react'
import { Box, Tag, Text, type BoxContext } from '@antadesign/anta'

function ScopedContext() {
  const [context, setContext] = useState<BoxContext | null>(null)

  return (
    <div className="light">
      <Box display="flex" round={8} gap={6} className="context-probe-box"
           onContextChange={(_, { current }) => setContext(current)}>
        <Text size="small" priority="tertiary">inside a .light scope</Text>
        <Tag size="small" tone="brand" label="mode" value={context?.mode ?? '…'} />
        <Tag size="small" label="globalMode" value={context?.globalMode ?? '…'} />
      </Box>
    </div>
  )
}
```

```css
.context-probe-box {
  flex-wrap: wrap;
  align-items: center;
  padding: 10px;
  border: 1px solid var(--border-4);
  background: var(--bg-1);
  color: var(--text-1);
}
```

<a id="canvas"></a>

### Canvas-related styles

Use `context.font` and `devicePixelRatio` to match canvas text to the DOM.
Set `ctx.font` from `font.shorthand` before setting spacing and direction.
Stretch and variant caps are separate fields. Use `context.inset` to align
coordinates with the Box's content edge.

Switch themes or zoom to compare the DOM and canvas text.

```tsx title="canvas"
const canvasRef = useRef<HTMLCanvasElement>(null)

<Box className="canvas-probe"
  onContextChange={(_, { current }) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const { font, devicePixelRatio: dpr } = current
    canvas.width = canvas.clientWidth * dpr
    canvas.height = canvas.clientHeight * dpr
    ctx.scale(dpr, dpr)

    ctx.font = font.shorthand
    ctx.letterSpacing = font.letterSpacing
    ctx.wordSpacing = font.wordSpacing
    ctx.direction = font.direction === 'rtl' ? 'rtl' : 'ltr'
    ctx.fillStyle = font.color

    ctx.fillText('Matches the DOM', 0, font.lineHeight ?? font.size)
  }}
>
  <span>Matches the DOM</span>
  <canvas ref={canvasRef} aria-label="Canvas text using the Box font and color" />
</Box>
```

```css
.canvas-probe { width: 100%; font-size: 20px; line-height: 32px; color: var(--text-1); }
.canvas-probe canvas { display: block; width: 100%; height: 48px; }
```

## Component props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `display?` | 'block' \| 'inline-block' \| 'flex' \| 'inline-flex' \| 'grid' \| 'inline-grid' | block | Layout model for the host. Sizing, alignment, mask, and shadow properties stay ordinary `className` / `style` CSS on the Box itself. |
| `dragScroll?` | boolean | — | Lets readers drag overflowing content with the primary mouse button. Defaults to `overflow: auto` and hides native scrollbars. Wheel, touch, and keyboard scrolling remain native. Set `tabIndex={0}` to make the scroll area directly reachable from the keyboard. |
| `edgeScroll?` | boolean | — | With `fade`, a click or tap on a faded horizontal edge scrolls half the Box's visible width toward it. The Box remains the keyboard target. |
| `fade?` | boolean | — | Fades out every edge that currently hides clipped content, and drops the fade from an edge once the reader scrolls to it. |
| `fadeSize?` | number \| string | 24 | Depth of the `fade` gradient. A `number` is pixels; a string is any CSS length. |
| `gap?` | number \| string | — | Gap between children, matching the CSS `gap` property. A `number` is pixels; a string is any CSS length or two-value gap (`'1rem'`, `'8px 16px'`). Applies while the Box is a flex or grid container. |
| `includeRectsFor?` | string | — | CSS selector for descendants whose border boxes are included in `measurement.rects` when Box measures. Coordinates are relative to this Box's top-left border edge; matches are in document order. Box reads and compares matching rects for each measurement event. With `observe="scroll"`, use `throttle` when the selector matches many descendants; it also delays CSS state updates after the initial read. |
| `margin?` | number \| string | — | Outer spacing, matching CSS `margin`. Numbers are pixels; strings accept CSS shorthand, `auto`, negative lengths, and custom properties. Omission adds no style. |
| `observe?` | 'width' \| 'height' \| 'size' \| 'context' \| 'overflow' \| 'edges' \| 'scroll' \| 'all' \| readonly BoxObservation[] | — | One selection or an array of selections, in any order. `'size'` watches width and height; `'context'` watches rendering context; `'overflow'` watches content dimensions and clipping. `'edges'` reports which edges hide content; `'scroll'` reports offsets, potentially every frame; `'all'` selects everything. Selections are independent: use `['size', 'edges']` to combine them. A measurement handler implies `'size'` when no measurement is selected; a context handler adds `'context'`. Size skips content and scroll observers; overflow adds content observation; hidden edges and scroll add scroll reads. Without handlers, `fade`, or `dragScroll`, omission stays idle. |
| `observeOffscreen?` | boolean | — | Keeps measurement events and CSS clipping states current outside the viewport when `observe`, `fade`, or `dragScroll` enables measurement. |
| `onContextChange?` | (event, detail) => void | — | Fired after Box's browser and local rendering context changes. `detail` contains the changed fields and a full current snapshot. |
| `onMeasureChange?` | (event, detail) => void | — | Fired when a selected measurement field changes. `detail.changed` contains fields changed since the previous event; `detail.current` includes the full snapshot with matching rects. Rect changes alone do not trigger an event. |
| `padding?` | number \| string | — | Inner spacing, matching CSS `padding`. Numbers are pixels; strings accept CSS shorthand, percentages, and custom properties. Omission adds no style. |
| `round?` | boolean \| number \| string | — | Fully-round corners (`border-radius: 999px`, clamped to the box). Pass a `number` (px) or a CSS length string (`'1rem'`) for a custom radius. Omit for square corners. |
| `throttle?` | number | 0 | Minimum interval between measurements, in milliseconds. The initial measurement runs immediately; a trailing read updates CSS states and delivers the latest event. Descendant rects are read only for emitted events. The `measurement` getter always reads fresh values. When `fade` is the only reason Box watches scroll, omission uses a 50 ms interval for scroll-triggered reads. Pass `0` for frame-based updates. |

### BoxMeasurement

| Field | Type | Default | Description |
|------|------|---------|-------------|
| `clientHeight` | number | — |  |
| `clientWidth` | number | — | Padding-box dimensions, matching the browser's `clientWidth` / `clientHeight`. |
| `clippedX` | boolean | — | The exceeded content is visually clipped on this axis. |
| `clippedY` | boolean | — |  |
| `height` | number | — |  |
| `hiddenEndX` | boolean | — |  |
| `hiddenEndY` | boolean | — |  |
| `hiddenStartX` | boolean | — | Clipped content sits past this specific edge, in logical writing-mode terms. A clipped box that has not been scrolled hides content past its end edge only; scroll it to the end and the hidden content moves to the start. These drive the `fade` mask. |
| `hiddenStartY` | boolean | — |  |
| `overflowX` | boolean | — | Content exceeds the padding box on this axis, regardless of CSS overflow. |
| `overflowY` | boolean | — |  |
| `rects` | BoxRect[] | — | Matches for `includeRectsFor`, in document order. Empty when omitted. |
| `scrollableX` | boolean | — | The exceeded content can be scrolled by the reader on this axis. |
| `scrollableY` | boolean | — |  |
| `scrollHeight` | number | — |  |
| `scrollLeft` | number | — | Current scroll offset, matching `scrollLeft` / `scrollTop`. |
| `scrollTop` | number | — |  |
| `scrollWidth` | number | — | Full scrollable-content dimensions, matching `scrollWidth` / `scrollHeight`. |
| `width` | number | — | Border-box width and height in CSS pixels. |

### BoxRect

Coordinates and dimensions of a matched descendant's border box.

| Field | Type | Default | Description |
|------|------|---------|-------------|
| `bottom` | number | — |  |
| `height` | number | — |  |
| `left` | number | — |  |
| `right` | number | — |  |
| `top` | number | — |  |
| `width` | number | — |  |

### BoxContext

| Field | Type | Default | Description |
|------|------|---------|-------------|
| `backgroundColor` | string | — | Resolved `background-color`. Needed when the box's content is drawn somewhere else — an offscreen canvas, a worker, an export — where the box's own background is not behind it. |
| `browser` | 'chrome' \| 'edge' \| 'firefox' \| 'opera' \| 'safari' \| 'unknown' | — | Browser family. |
| `browserVersion` | number | — | Browser major version, or `0` when unknown. Minor and patch digits are frozen by every engine, so only the major number is reported. |
| `devicePixelRatio` | number | — | `window.devicePixelRatio`: CSS pixels per device pixel. `1` on a standard display, `2` on most Retina screens, and a fraction under OS or browser zoom. Live — it re-reports on zoom and when the window moves to a monitor with a different density. |
| `focusWithin` | boolean | — | Whether focus is on the box or any of its descendants, read from the native `:focus-within`. For CSS, use that pseudo-class directly; this field is for logic that cannot query the DOM. |
| `font` | BoxFont | — | Resolved text style, ready to hand to a canvas 2D context. |
| `globalMode` | 'light' \| 'dark' | — | Mode on `<html>`, independent of an enclosing local scope. |
| `hover` | boolean | — | Whether ordinary hover interaction is available. |
| `inset` | BoxInset | — | Padding and border widths, for placing content inside the border box. |
| `mobile` | boolean | — | Whether the browser reports a mobile device. |
| `mode` | 'light' \| 'dark' | — | Closest scoped Anta mode. A local `.light` can override a dark document. |
| `os` | 'android' \| 'ios' \| 'linux' \| 'macos' \| 'windows' \| 'unknown' | — | Operating-system family. |
| `osVersion` | number | — | Operating-system major version, or `0` when the browser withholds it. Browsers freeze this: every engine reports macOS as `10.15.7` and Windows 11 as `10.0`, so only Android and iOS carry a real number. Treat it as a hint, never as a gate. |
| `pointer` | 'fine' \| 'coarse' \| 'none' | — | Most precise available primary pointer. |
| `reducedMotion` | boolean | — | Whether the reader asks for reduced motion. |
| `systemAppearance` | 'light' \| 'dark' | — | Browser / operating-system color preference, independent of Anta classes. |

### BoxFont

`context.font`, the resolved text style.

| Field | Type | Default | Description |
|------|------|---------|-------------|
| `color` | string | — | Resolved text color. Canvas: `ctx.fillStyle`. |
| `direction` | string | — | Canvas: `ctx.direction`. |
| `family` | string | — | Resolved family list, quoted as the engine reports it. |
| `featureSettings` | string | — | Canvas 2D consumes neither of these. They are here for text you measure or draw some other way. |
| `kerning` | string | — | Canvas: `ctx.fontKerning`. |
| `letterSpacing` | string | — | A length, never `normal` - `normal` is reported as `0px`, which is what `ctx.letterSpacing` accepts. |
| `lineHeight` | number \| null | — | Line height in CSS pixels, or `null` when it computes to `normal`. Canvas ignores line height in `ctx.font`; this is for laying text out yourself. |
| `shorthand` | string | — | CSS `font` shorthand, assembled here because every engine returns an empty string for the computed shorthand. `stretch` and `variantCaps` are left out of it deliberately: a percentage `font-stretch` makes every engine reject the whole string and fall back to `10px sans-serif`. Apply those through `ctx.fontStretch` / `ctx.fontVariantCaps` after setting `ctx.font`. |
| `size` | number | — | Font size in CSS pixels. |
| `stretch` | string | — | Computed `font-stretch`, a percentage such as `88%`. Canvas: `ctx.fontStretch`. |
| `style` | string | — | `normal`, `italic`, or an `oblique <angle>`. |
| `textRendering` | string | — | Canvas: `ctx.textRendering`, which WebKit does not implement. |
| `variantCaps` | string | — | Canvas: `ctx.fontVariantCaps`. |
| `variationSettings` | string | — |  |
| `weight` | number | — | Numeric weight, 1-1000. |
| `wordSpacing` | string | — | Same normalization as `letterSpacing`. Canvas: `ctx.wordSpacing`. |

### BoxInset

`context.inset`, the distance from the border edge to the content edge.

| Field | Type | Default | Description |
|------|------|---------|-------------|
| `borderBottom` | number | — |  |
| `borderLeft` | number | — |  |
| `borderRight` | number | — |  |
| `borderTop` | number | — |  |
| `paddingBottom` | number | — |  |
| `paddingLeft` | number | — |  |
| `paddingRight` | number | — |  |
| `paddingTop` | number | — |  |

## Web component

Import `@antadesign/anta/elements/a-box` to register `<a-box>`. Set
`observe` to start reporting. Listen for the non-bubbling `measurechange`
and `contextchange` events on the element. Their `detail` matches the JSX
callbacks.

Combine selections with spaces, such as `observe="size edges"`. A bare
`observe` selects `all`. Use `throttle="100"` for a 100 ms interval and
`observe-offscreen` to keep measuring off screen.

```html title="a-box"
<a-box display="grid" gap="8px" round="12px" observe="all"
       style="--box-gap: 8px; --box-round: 12px; padding: 12px; border: 1px solid var(--border-4)">
  <span>Summary content</span>
  <span>Observation enabled</span>
</a-box>
```

Use `drag-scroll` and `edge-scroll` for the scroll controls.
`include-rects-for=".marker"` adds matching descendants to each measurement.
Read `box.measurement`, `box.context`, or `box.isTruncated` on demand.

## Styling

Style the Box itself with `className` or `style`. The layout props set
defaults in the `anta.components` layer.

Use units for raw HTML lengths, such as `padding="16px"`. For browsers
without typed CSS `attr()`, supply the corresponding custom properties shown
in the example. The JSX wrapper sets them automatically.

```html
<a-box display="flex" gap padding margin round fade class="raw-box"
       style="--box-gap: 8px; --box-padding: 12px; --box-margin: 0 auto; --box-round: 12px; --box-fade-size: 32px">
  <span>Layout</span><span>Context</span><span>Measurements</span>
</a-box>
```

```css
.raw-box { width: 190px; overflow: auto; border: 1px solid var(--border-4); }
.raw-box span { flex: 0 0 auto; }
```
