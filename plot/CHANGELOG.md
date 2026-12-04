# Changelog

## Unreleased

- PlotSurface preserves server-rendered hosts during hydration and transfers its canvases once its JSX recipient is ready. React SSR consumers can enable native events with Anta’s `hydratingEvents` option. Requires Anta 0.3.40 or later.

## 0.2.0

- **Breaking:** Load `@antadesign/plot/plot.css` for [JSX plots, surfaces, and standalone charts](https://anta.design/plot/#styling). Every chart host requires this stylesheet, replacing per-instance injected styles.
- JSX `Plot` applies dimension and `style` props after commit through CSSOM, so they work under strict CSP after hydration. Use external CSS to reserve space before hydration.
- Plot uses fallback selection and keyboard focus colors when Anta tokens are absent. Loading `@antadesign/anta/tokens.css` is optional.
