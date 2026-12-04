# Changelog

Changes that ship in `@antadesign/virtual-scroll`.

## Unreleased

### Fixed

- VirtualScroll receives the current row range, position, and content size after React hydration with `hydratingEvents: true`. Requires Anta 0.3.40 or later.

### Added

- `<a-virtual-scroll>` and the `VirtualScroll` component (experimental): a
  virtualized list that mounts only rows near the viewport and owns scrolling,
  row measurement, and its scrollbars on the browser thread.
- Rows passed as `items` type `renderItem`; `@antadesign/virtual-scroll/source`
  gives renderers outside JSX, such as a worker, the same typing.
- `marks` and `secondary-marks` draw two layers of row marks on the scrollbar.
- `item-height-fixed` skips row measurement for rows pinned to one height.
- `intercept-keys` lets the application own shortcuts such as `Mod+f`; every
  key the list does not use keeps its browser default.
- `@antadesign/virtual-scroll/bundle` registers the element, loads its
  stylesheet, and exports everything the root entry does, in one import.
- Rows and the `header` slot inherit `--virtual-scroll-max-x`, the largest
  horizontal offset, so a cell can stay pinned to the right edge.
- Rows and the `header` slot inherit `--virtual-scroll-thumb-start-x` and
  `--virtual-scroll-thumb-end-x`, the horizontal thumb's distance from each end
  of its track, for edge effects that follow the scrollbar.
- The vertical scrollbar starts below the `header` slot. The `header-corner`
  part is the empty corner above it, so a header can reach over the
  scrollbar's column.
- `--virtual-scroll-bar-inset` moves the scrollbars off the host's edges,
  `1px` by default. A container that draws the border sets it to `0px`.
- `VirtualScroll` accepts standard DOM handlers, such as `onKeyDown` and
  `onClick`, and passes them to the element.
- The mounted window is always `4 × ceil(height / item-min-height) + 1` rows,
  shifted below the anchor so late rows have room in both scroll directions.
  It moves every half viewport of scrolling, so about a viewport of mounted rows
  is still ahead when it asks for more.
- Notched mouse wheels glide over about 100ms instead of jumping a notch at a
  time, both down the list and across it (a tilt wheel or Shift + wheel).
  Trackpads, macOS, and `prefers-reduced-motion` scroll at once.
- During a track press or thumb drag, the rows show the newest position whose
  rows have arrived, so rows from a slow renderer trail the thumb instead of
  leaving placeholder lines. Placeholders show only after 1 second without rows.
