# Theming

Anta works without a theme. Customize individual components through their props
or with classes in your application CSS.

When an application needs many customizations or a global change to Anta's look
and feel, add a theme stylesheet. Import one theme after the package styles:

```ts
import '@antadesign/anta/theme-antune.css' // Choose one theme included in the package.
```

Antune and the default styles are MIT licensed. The Antithesis theme
(`@antadesign/anta/theme-antithesis.css`) is copyright Antithesis Operations LLC
and has a [separate noncommercial license](https://github.com/antithesishq/anta/blob/main/theme-antithesis-license.md).
Commercial use of that theme requires prior written permission through the
[Antithesis contact page](https://antithesis.com/company/contact/). You can use
Anta commercially under MIT with the default styles, Antune, or your own theme.

<a id="fonts-in-a-theme"></a>

## Font family

Anta's themes do not load fonts. `tokens.css` defines three system font stacks,
which the optional themes preserve:

```css
:root, .light {
  --sans-serif: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
    Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif;
  --serif: ui-serif, Georgia, Cambria, "Times New Roman", Times, serif;
  --monospace: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Monaco,
    Consolas, "Liberation Mono", monospace;
}
```

Components and theme rules choose which variable to use. For example, body text
can use `--sans-serif` while a particular title style uses `--serif`. Package
styles do not force font-specific stylistic sets or variable-font axes.

Host your font files in your application and register them in a separate
stylesheet such as `fonts.css`. Load it after Anta's styles and optional theme:

```css
/* fonts.css */
@font-face {
  font-family: "App Sans";
  src: url("/fonts/app-sans.woff2") format("woff2");
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
}

:root {
  --sans-serif: "App Sans", system-ui, sans-serif;
  --serif: Georgia, serif;
  --monospace: ui-monospace, monospace;
}
```

Alternatively, use the [Google Fonts CSS API](https://developers.google.com/fonts/docs/css2)
to load your chosen families. This example includes regular and italic styles:

```css
/* fonts.css: place @import before other rules. */
@import url("https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,600;1,400;1,600&family=JetBrains+Mono:ital,wght@0,400;0,600;1,400;1,600&family=Source+Serif+4:ital,wght@0,400;0,600;1,400;1,600&display=swap");

:root {
  --sans-serif: "Inter", sans-serif;
  --serif: "Source Serif 4", serif;
  --monospace: "JetBrains Mono", monospace;
}
```

Choose the styles and weights your app uses. Loading Google Fonts makes requests
to Google's servers; self-host font files when you need all assets on your own
origin.

The anta.design website loads its reference fonts through separate
[Antune font CSS](https://anta.design/themes/fonts-antune.css) and
[Antithesis font CSS](https://anta.design/themes/fonts-antithesis.css). These
site stylesheets show the website's font-face declarations, font stacks, and
font-specific axis settings. They are examples of application font setup and
are not imported by the published themes. Use your own font stylesheet and
font sources in your application.

<a id="text-and-hint-sizes"></a>

## Font sizes

Font sizes are CSS lengths. Line heights are unitless ratios that scale with
nested font sizes. For example, `calc(22 / 15)` gives 15px text a 22px line height.

### Main text

Use `--font-size-SIZE` and `--line-height-SIZE` for each size below.

| Size | Font size | Line height |
| --- | --- | --- |
| Micro | 11px | `calc(15 / 11)` |
| Tiny | 12px | `calc(16 / 12)` |
| Small | 13px | `calc(18 / 13)` |
| Medium | 15px | `calc(22 / 15)` |
| Large | 17px | `calc(26 / 17)` |

### Hints

Hints have an independent scale through `--font-size-hint-SIZE` and
`--line-height-hint-SIZE`.

| Size | Font size | Line height |
| --- | --- | --- |
| Small | 12px | `calc(16 / 12)` |
| Medium | 14px | `calc(20 / 14)` |
| Large | 16px | `calc(24 / 16)` |

### Heading sizes

Title, Expander summaries, native disclosure summaries, and raw headings share
six heading levels. Dialog headers use level 4. Each level uses
`--font-size-heading-N` and `--line-height-heading-N`, where `N` is 1 through 6.

| Level | Font size | Line height |
| --- | --- | --- |
| 1 | 28px | `calc(34 / 28)` |
| 2 | 24px | `calc(30 / 24)` |
| 3 | 20px | `calc(26 / 20)` |
| 4 | 17px | `calc(24 / 17)` |
| 5 | 15px | `calc(22 / 15)` |
| 6 | 13px | `calc(18 / 13)` |

### Menu labels

Menu labels use `--font-size-menu-medium`, independently of the field size.

| Size | Font size | Line height |
| --- | --- | --- |
| Medium | 14px | `calc(20 / 14)` |

### Menu hints

Menu hints use `--font-size-menu-hint-medium`.

| Size | Font size | Line height |
| --- | --- | --- |
| Medium | 12px | `calc(16 / 12)` |

### Code blocks

Code blocks use `--font-size-code-block-medium` and
`--line-height-code-block-medium`.

| Size | Font size | Line height |
| --- | --- | --- |
| Medium | 13px | `calc(20 / 13)` |

### Customize sizes

Override font-size tokens with lengths and line-height tokens with unitless
values. To give medium text a 24px line height at its default 15px font size:

```css
:root {
  --line-height-medium: calc(24 / 15);
}
```

For an individual component, set `font-size` and `line-height` on its styled
element or exposed part.

### Text compensation

Button and Tabs share label bottom-padding compensation through
`--text-compensation-small` (0.5px), `--text-compensation-medium` (1px), and
`--text-compensation-large` (1.5px). Their outer padding absorbs this amount to
retain control heights. Buttons inside field action slots disable compensation.

<a id="color-seeds"></a>

## Color seeds

In your custom theme, override any of Anta's six seed color tokens to recolor
components. These overrides can live in any application stylesheet:

- `--anta-seed-neutral`
- `--anta-seed-brand`
- `--anta-seed-info`
- `--anta-seed-success`
- `--anta-seed-warning`
- `--anta-seed-critical`

```css
:root {
  --anta-seed-brand: #0f766e; /* a teal brand; every brand token follows */
}
```

Toned text, backgrounds, and borders take the seed's hue and chroma at a fixed
lightness, so they stay readable on the page.

Neutral text, backgrounds, borders, and components take the neutral seed's hue
and chroma up to a low cap, so a grey `--anta-seed-neutral` gives a grey
interface.

### Colored fills

Button, Checkbox, Radio, Switch, and Tag fills use a colored seed's own
lightness and chroma, within fixed limits that keep the fill visible on the
page: an OKLCH lightness of at most 0.85 in light mode and at least 0.38 in
dark mode.

The label or mark on a fill is white on a darker fill and dark on a lighter
one. It changes at an OKLCH lightness of 0.566, set by
`--anta-fill-fg-threshold`, and compares the limited fill, not the seed. At
this value, labels and marks on the default fills meet the WCAG 2 AA ratio of
4.5:1. A custom seed with a lightness near the threshold can fall slightly below
4.5:1. When you need AA, check the label and mark contrast for your seed, and
adjust the seed's lightness or the threshold.

A bright mid-tone brand color, such as the teal `#099da2` at lightness 0.633,
gets a dark label, because white on it is 3.3:1. To keep white labels on it,
raise the threshold above the fill's lightness. Those labels no longer meet
WCAG 2 AA. Lower the threshold for more dark labels.

The native checkbox draws a white check mark, so its fill also stays at or below
the threshold.

```css
:root {
  --anta-fill-fg-threshold: 0.64; /* fills darker than 0.64 get a white foreground */
}
```

For more control, customize the `--text-*`, `--bg-*`, and `--border-*` tokens
separately for light and dark modes.

Anta's styles use ordered child layers inside `@layer anta`. Your regular
unlayered CSS overrides them without `!important`.

<a id="theme-configurator"></a>

## Theme configurator

Set a brand color and a few controls. Every component updates as you go.
View CSS gives you a theme file to load after Anta's styles.
