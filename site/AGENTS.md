# Anta docs-site guidance (`site/`)

This is the documentation site for `@antadesign/anta`, deployed at anta.design. It is **not** part of the published npm package — anything that ships to consumers lives in the repo root (`src/`, `dist/`).

Stack: Astro 7 static output, Preact islands (`@astrojs/preact`, with `compat: true` so `react` aliases to `preact/compat`), MDX for component pages, astro-expressive-code for syntax-highlighted code blocks, Monaco editor for the interactive playground.

The docs site consumes Anta via the workspace symlink (`"@antadesign/anta": "workspace:*"`), so Anta must be built first (`pnpm run build` at the repo root) before `site/` resolves `dist/` artifacts.

Astro dev uses `--ignore-lock` so agent sessions keep the server in the root
dev process tree. The root launcher owns PID tracking and shutdown.

See [site follow-ups](FOLLOWUPS.md) for pending deployment and performance work.

## Local servers

Choose the server from the task without asking the user to choose process flags.
Run these commands from the repository root:

| Task | Command | Lifetime |
| --- | --- | --- |
| Edit source with live updates | `pnpm run dev` | Root launcher owns the dev process tree. |
| Inspect the production build or leave a preview for the user | `pnpm --filter anta-site preview` | Astro manages a background server, normally on port 4323. |
| Run a temporary browser check whose runner owns cleanup | `pnpm --filter anta-site preview:isolated --port <free-port>` | Foreground process owned by the runner. |

Before a production preview, ensure workspace packages are built and run
`pnpm --filter anta-site build` if the output is missing or inputs have changed.
Preview serves existing output; it does not rebuild or watch source files.
Reuse a verified current build instead of rebuilding for every browser check.

Use `preview:status` to find an existing managed preview, `preview:logs` to
diagnose it, and `preview:stop` to stop it, all with `pnpm --filter anta-site`.
The default preview command explicitly requests background mode so its lifetime
does not depend on which agent or terminal launches it. Starting it again reuses
the existing server. Check its reported URL and an HTTP response before sharing
the link; the actual port can differ from the requested port.

Reuse an existing server when it serves the needed output. Leave a preview
running when the user needs it. For a temporary check, stop the server you
started when finished, including after failures. Do not stop another agent's or
the user's server, or use `--force` to replace it for an unrelated check.

Use `preview:isolated` only when the caller tracks the child process and
terminates its process tree in cleanup. These instances bypass Astro's lock and
are not managed by `preview:status`, `preview:logs`, or `preview:stop`. Choose a
free port for concurrent checks. Do not combine `--ignore-lock` with
`--background` or `--force`. Prefer the managed preview when no test runner owns
cleanup. Use the root `pnpm run stop` command to stop development servers.

## Build preparation

`pnpm --filter anta-site docs:reference` generates TypeDoc references for Anta,
Plot, Table, and Virtual Scroll from their public entry points using the shared
Anta theme.
Each reference has a separate cache record and output directory. Sidebar links
use explicit `index.html` URLs because Astro dev does not serve public directory
indexes at trailing-slash URLs.

`integrations/site-build.mjs` makes `astro build` produce the complete static
site. It runs `scripts/prepare.mjs docs` in `astro:config:done`, before content
sync can import generated files. API data and the iframe manifest finish before
Playground bundling. Build, dev, and sync prepare their inputs; preview only
serves existing output. Keep this integration after Sitemap: its
`astro:build:done` hook indexes rendered HTML, bundles the Pages worker, and
normalizes the sitemap using the hook's output directory.

Preparation runs in a child process with `NODE_ENV` unset, matching default
standalone commands without changing Astro's environment. This keeps dev and
build from changing the preparation cache identity or Playground runtime mode.
Keep `scripts/prepare.mjs` and standalone `docs:*` commands usable by package
publishing and the root dev watcher. The preparation runner does not launch
Astro. Do not add a second preparation step to site build or dev commands.

Postprocessors export callable functions and run as CLIs only when invoked
directly. Pass the resolved output directory when calling them from Astro;
do not assume `cwd/dist`. Generated source and prepared public assets remain
in this repository's site directories.

API data, iframe assets, and Playground assets use content-checked cache stamps
in ignored `site/.cache/build/`. The cache checks input and output contents,
including generated manifests and asset directories. Missing or changed outputs
rebuild automatically. Use `ANTA_BUILD_CACHE=0 pnpm --filter anta-site build` to
force preparation, or remove `site/.cache/build/`. This is a local preparation
cache, not Astro's experimental incremental prerendering.

When a build task gains a new input outside its existing input trees, add it to
`scripts/prepare.mjs`. Do not include a task's own outputs among its inputs.
Package manifests, the lockfile, build scripts, and Node runtime participate in
invalidation. Cache only tasks whose outputs are covered by the output check.

Markdown and MDX use Astro's native Sätteri processor with MDX optimization.
`lib/satteri-plugins.mjs` preserves heading links, Markdown table wrappers, and
image/JSX paragraph handling. Native table alignment emits inline CSS, so table
cells can use static serialization while overriding Anta's reset CSS.
Keep the heading-ID plugin factory before the heading-link transform; its state
must reset for each document. Authored JSX tables retain their own layout and
must not receive Markdown table wrappers.
Run `pnpm --filter anta-site test:production` after the production build to check
search, table alignment, ClientRouter navigation, and the compiled Playground.
The Playground regressions also use WebKit; install it with
`pnpm --filter anta-site exec playwright install webkit` before the first run.

## Site topology

- `src/layouts/DocsLayout.astro` is the sidebar and main-content shell; it imports `@antadesign/anta/elements` in a client-side script.
- `src/pages/` holds standalone `.astro` and MDX pages, endpoints, and the collection route `[...path].astro`.
- `src/content/components/{name}/index.mdx` holds component docs and sibling demo sources. `src/content/packages/{package}/` holds each package’s documentation collection.
- `src/content.config.mjs` defines collections. `lib/content/` owns their shared schema, normalized catalog, and standalone-page manifest.
- `src/components/` holds Preact islands. Use `client:load` or `client:visible`; `Playground.tsx` is the shared interactive component-demo surface, mounted by the prebuilt `PlaygroundEmbed.astro` runtime so it is not a Vite island. Custom islands are for demos it cannot express.
- `src/styles/base.css` owns the minimal site reset and typography.

Pass `hideSidebar` to `DocsLayout`, or set `hideSidebar: true` in MDX frontmatter,
to start a page with navigation collapsed. The menu button remains available.
An explicit desktop docking choice overrides page defaults during navigation.
The `.sidebar-slot` reserves and animates docked navigation width; preview
panels remain outside the content flow. Docking respects reduced motion.

Astro renders static output. Sätteri handles Markdown/MDX and GFM; astro-expressive-code handles code blocks. Optional math and directive syntax are disabled. Keep interactive behavior in imported JSX components or the existing external Playground demo source; MDX composes the prose and previews. Preact compat aliases `react` to `preact/compat`, so anta's JSX runtime works without `configure()`.

Use an imported TSX component when a preview passes JSX through props such as
Input's `leading` or `trailing`. Nested JSX props written directly in MDX can
produce empty projected content. Static examples need no hydration directive.

Smart punctuation also processes raw text inside MDX JSX. Use inline code for
code identifiers, or a quoted JSX expression such as `{'--text-1'}` when a live
preview must preserve its existing font. The package/LLM Markdown converter
supports plain unescaped string literals; it does not evaluate JavaScript.

For custom client-only demos, let an `.astro` wrapper own the `Preview` layout
and hydration directive, as in `WheelCaptureDemo.astro`. MDX imports the wrapper;
the TSX component owns interaction and its CSS module. This also prevents native
MDX from retaining the client-only component's CSS in both page and island builds.

## CSS

- Keep `Features.IsSelector` excluded in `vite.css.lightningcss`: Lightning CSS
  can wrap grouped `::part()` selectors in invalid `:is(...)` selectors, hiding
  Input adornments in production. The cold-home-page theme-chevron test covers this path.
- Astro 7.3.3 needs the versioned [collection CSS patch](../patches/README.md) to keep client-only and processed-script styles attached to their content entries. Preserve it when installing dependencies. Before removing it or upgrading Astro, run the production asset tests and compare per-page stylesheet ownership. Incremental prerendering remains disabled until its dependency invalidation is checked with the patch.
- **All component styles stay co-located** (a `.astro` scoped `<style>` or a `.module.css`). `astro.config.mjs` sets `build.inlineStylesheets: 'never'` so scoped styles are emitted into *linked* bundles, never inlined into the page `<head>` — Astro's per-page inline path can land present-but-inert in production for a component used inside MDX wrapping a hydrated island. Per-route CSS code-splitting stays on (default), so heavy island CSS (Monaco/Playground) loads only where it's used.
- For a one-off style that must stay inline and untouched by Astro's pipeline, use **`<style is:inline>`** — it's rendered verbatim (no scoping, bundling, or hoisting).
- **In MDX docs pages, a styling example's live CSS goes in a `<style is:inline>` placed *inside* its `<Preview>` (as a child, after the element), targeting a demo class on that preview's element; the folded recipe under the preview is that same CSS.** Putting the `<style>` inside the preview means the applied rule is literally in the preview's DOM, right next to the element it styles — a reader can inspect the preview and find exactly the rule the recipe shows — and it's never a far-away or page-wide stylesheet. Don't hide the applied CSS behind a `style=""` attribute either: an attribute can't express what these examples need (`::part`, `::before`, `:hover`, `:state`, descendant selectors) — those are only legal in a stylesheet. Use a demo class (e.g. `.hide-chevron`, `.code-like`) so each example is self-identifying and examples don't collide, and tell the reader (once, near the first example) that the class is just for the demo and they'd swap their own selector. `src/content/components/expander/index.mdx`'s "Styling" disclosure is the reference pattern.
- **`pnpm --filter anta-site lint:css` runs Stylelint** (config: `site/stylelint.config.mjs`) over `src/**/*.{css,astro}`, including the `<style>` blocks inside `.astro` files (`postcss-html` custom syntax). It's a CI step. The config is tuned for *correctness*, not house style — most stylistic rules are off; the point is to catch CSS that the browser would silently drop. **Watch for `*/` inside a CSS comment** — e.g. writing `data-*/aria-*` ends the comment early and spills the rest into the stylesheet as invalid CSS, which (when bundled with other components) silently drops their rules in production. Stylelint now flags this.

## ClientRouter (view transitions)

Keep the sticker stylesheets linked explicitly in `DocsLayout.astro`, alongside
the Anta bundle. Vite's script-imported sticker styles can disappear during a
ClientRouter swap while their registration script remains cached, leaving SVGs
at their intrinsic size when returning to the gallery.

`DocsLayout.astro` renders Astro's `<ClientRouter />`: navigation swaps the page in place instead of reloading. The custom-element registry, fonts, and loaded CSS survive, so `a-*` elements upgrade instantly on every page, and the sidebar (`transition:persist="sidebar"`) keeps its scroll position. The top-bar ThemeSwitcher island persists separately with `transition:persist="theme-switcher"`. This changes the rules for every script and head element on the site:

- **Scripts run once per session.** The router never re-executes a script it has already seen (module scripts by URL, inline scripts by content). Anything that touches a specific page's DOM at module top level only ever sees the *first* page. Two sanctioned patterns:
  1. **Document-level delegation** (`document.addEventListener` + `closest()`) for event handling — see the drawer/theme-toggle handlers in `DocsLayout.astro` and the header-anchor handler in `Disclosure.astro`.
  2. **`document.addEventListener('astro:page-load', init)`** for per-page DOM scans/binding — fires on the initial load *and* after every swap; elements are fresh each time so re-binding never double-binds. See `CoverageMatrix.astro`.
  Never bind window/document-level listeners inside an `astro:page-load` handler (they'd stack once per navigation) — bind those at module level.
- **Delegated handlers that `preventDefault()` a link click must bind in the capture phase** (`addEventListener(…, true)`). The router's own click listener is bubble-phase and registered first; it honors `defaultPrevented` only if your handler ran before it. See `data-preserve-scroll` and `Disclosure.astro`.
- **Head elements are diffed on swap** — anything the incoming page's HTML doesn't contain is removed. A runtime-mutated head element survives only with `data-astro-transition-persist="<id>"` (the router then keeps the *live* node and discards the incoming copy). Persist ids in use: `sidebar` (the `<aside>`), `palette` (the theme `<link>`), `theme-color` (the mutated meta).
- **`<html>` attributes are replaced wholesale on swap.** The runtime `.dark` class is re-stamped onto `e.newDocument` in an `astro:before-swap` hook in `DocsLayout.astro` — any future runtime root attribute needs the same treatment.
- **Never `document.write`.** It only works during a full page parse; under the router it silently no-ops (this was the original palette-loading bug). Pre-paint work belongs in an `is:inline` head script that mutates elements already parsed above it.
- **Theme switching**: one stable `<link id="palette-link">` defaults to `/themes/antithesis.css` and persists across navigation. **None** selects the empty `/themes/default.css` stub. `scripts/copy-themes.mjs` copies the package themes to `public/themes/`. Add a new theme to that script, `ThemeSwitcher.tsx`, and the layout's inline palette map. The switcher reads the live link on mount so it also works when storage is blocked. Playground iframes mirror changes to this link.
- Reference font loading lives in `src/styles/fonts-antune.css` and
  `fonts-antithesis.css`, separately from the published themes. The persisted
  `palette-fonts-link` selects the matching site font stylesheet, or the empty
  default for **None**. Keep it synchronized in the head script, ThemeSwitcher,
  and Playground iframe. Package themes must not import these site files.
- **Islands and page state die with the page they're on.** `transition:persist` only carries an element to pages whose HTML also renders a matching persist id — it cannot preserve a page-exclusive island across leave-and-return. State that must survive navigation goes to storage (see `ThemingLab.tsx`, sessionStorage key `anta-theming-lab`).
- **Restoring stored state into an SSR'd island happens in a mount effect, never in the `useState` initializer.** Preact skips attribute patching during hydration, so initializer-restored state silently desyncs from the server-rendered DOM (stale `hidden`/`value` attributes). A post-mount `setState` is a normal update and patches everything (see `ThemingLab.tsx`).
- **Swapped-in subtrees upgrade custom elements parent-first.** Anta group elements (`a-tabs`, `a-radio-group`) defer their first child sync a microtask for exactly this reason (see `childrenReady` in `src/elements/a-tabs.ts`). A new element class that reads or writes its custom-element *children* at connect time must do the same, or swapped-in pages render it dead while full loads look fine.

## Search

The site integration runs `scripts/build-search-index.mjs` after Astro writes its
configured output directory (`dist/` by default).
The script parses rendered `<main class="content">` elements, adds stable `data-search-id`
attributes and anchors to searchable blocks, then writes `dist/search-index.json`.
Keep HTML edits limited to source locations of those attributes. Reserializing parse5's
document tree strips customizable select buttons and rich option markup.
Keep the browser configuration in `lib/search/config.json` compatible with the build script: FlexSearch
imports require the same document configuration that exported the chunks. The search island starts
loading the index during idle time; its page-target highlighter must run on `astro:page-load` so
ClientRouter navigations receive the same mark.js treatment as cold loads.
The build also copies the index to ignored `public/search-index.json`; `pnpm run dev` serves that
last-built snapshot without rebuilding it during source changes.
The post-build indexer treats known phrasing tags as inline content and every
other non-ignored element as a container boundary. Add native UI chrome to its
ignored-subtree list, and use `data-no-search` on page-specific containers whose
rendered content should not enter the index. Anta controls, navigation, and media
elements have an explicit ignored-subtree list. Content-bearing Anta elements
remain traversable.
Code blocks, Expressive Code containers, live Preview panels, and Playground
hosts are excluded as complete subtrees. Inline code and API tables stay searchable.

Selecting **Get answer from AI** or pressing Enter in the input after a successful
full-text search with zero matches may request an AI answer. Enter keeps the
dialog open while requesting the answer. Never request AI responses while typing.
Debounce full-text search with `es-toolkit`, keep previous matches while it runs,
and show its loader in the input's leading slot so results do not flash.
Place the input in the Dialog header and output in its body. The Dialog body
owns scrolling; do not add a nested results scroller.
`lib/search/worker.ts` builds to Pages' `dist/_worker.js`; keep `_routes.json`
limited to `/api/search-answer/`, `/api/theme-from-url/`, and their slashless
aliases so static pages bypass the worker. Pages uses the `SEARCH_CHAT` service binding to reach the chat Worker,
which calls `AI_SEARCH.chatCompletions()`. Keep credentials and chat history out of
the browser API. The root dev command starts the chat Worker. See `SEARCH.md` for
deployment and local development settings.
AI Markdown is untrusted: render it through `lib/search/markdown.ts`, which
sanitizes markup and links before rendering code with Expressive Code.
Authored docs and answers share `lib/expressive-code-config.mjs`; `ec.config.mjs`
re-exports it for MDX and the `<Code>` component. Keep function-valued options
in that config file rather than passing them to the Astro integration, because
`<Code>` cannot read non-serializable inline integration options. They share the
delegated copy handler in `lib/code-copy.ts`. Set the Shiki engine in that shared
config: Astro removes the other engine from production bundles. After building
the site, run `pnpm --filter anta-site test:search-production` to verify highlighting
and copy buttons in the built browser code.
Do not use the authored-content `Markdown.astro` helper or evaluate
AI output as MDX. `lib/search/code-block.ts` renders code in answers;
`lib/search/highlight.ts` highlights full-text matches on documentation pages.
Chat responses stream through `lib/search/chat-stream.ts`. Forward only public
source URLs and answer deltas, keep source validation before model text, and
cache only responses that received the final completion event.

## Comparison coverage

Coverage marks need a public, reusable component or utility and a supporting
docs or source link. Utility containers include general-purpose Box APIs,
observers, and scroll or input utilities. Dedicated Stack/Grid layouts alone do
not count. Focus management is a separate row: count standalone APIs for focus
indicators, traps, scopes, or navigation. Internal dialog behavior and plain CSS
focus styling do not count. Name each row's examples in its cell tooltips.

Keep current package versions separate from dated bundle measurements. Updating
a version does not update its measured size. Link factual system claims to
official sources. Browser compatibility estimates need a `~`, the shipped
features and browser versions behind them, and a separate statement of the
vendor's support policy. Account for polyfills and progressive enhancements;
a JavaScript build target alone does not establish browser compatibility.

## Playground

The `<Playground>` component (`site/src/components/Playground.tsx`) is the playground that lands on `/<name>/` pages. It is the largest single component in this directory and is intentionally self-contained so that a future migration to a dedicated package (`@antadesign/sandbox` or similar) and a dedicated repository can lift it out without disturbing the rest of the site. Pages import `PlaygroundEmbed.astro`, which serializes its props into a host for the prebuilt runtime.

Supporting code:

- `site/lib/sandbox/` — `bundler.ts`, `modules.ts`, `prop-patch.ts`, `prop-read.ts`, `props-form.ts`, `locate-tag.ts`. These are the long-lived primitives. When the sandbox moves to its own package, these go with it; the docs site is left with just `Playground.tsx` consuming the extracted package.
  - **`modules.ts` maps the imports the sandbox exposes to playground code.** The whole `@antadesign/anta` barrel is exposed automatically — `moduleManifest['@antadesign/anta']` and `getDemoModules()['@antadesign/anta']` are both derived from `Object.keys(import * as anta)`, so **any component (current or future) is importable/passable as children with no edit here**. Other paths (`preact`, `preact/hooks`, `@antadesign/anta/elements` side-effect) stay curated — add a new *non-anta* module to **both** the manifest and `getDemoModules()`, or `import { X }` resolves to `undefined` and the preview renders blank.
- `site/scripts/copy-esbuild-wasm.mjs` — copies `esbuild.wasm` into `site/public/` so the iframe can fetch `/esbuild.wasm` directly.
- `site/scripts/build-iframe-runtime.mjs` — pre-builds `site/public/iframe-anta-runtime.js`, a self-contained ESM bundle of `@antadesign/anta/elements` + per-element CSS that the iframe dynamic-imports to register custom elements on its own `customElements` registry.
- `site/scripts/build-playground-runtime.mjs` — pre-builds the changing editor app and its CSS, plus independent content-hashed Monaco, Shiki, and compiler bundles in `site/public/playground/`. Monaco includes its workers as blobs. It runs before both dev and production builds, so do not change the Playground back into a hydrated Astro island: that would reintroduce Vite's source-module graph in dev.
  The root dev watcher also rebuilds it after changes to its source or
  `site/lib/sandbox/`; wait for the runtime rebuild before refreshing a local
  Playground page.
- Mount Playground hosts only after all enclosing disclosures are open. Creating native autosizing textareas inside a closed Playground crashes Safari/WebKit during layout. Keep a mounted Playground alive when folded again so reopening preserves edits.

### Props annotations

Use `/** @play props Title */` immediately before a demo's JSX component or a
`const` / `let` / `var` object-literal declaration to add a Props-panel section.
Component sections use the typed API schema; object sections expose the current
literal leaves, including nested paths and array expressions. Keep non-literal
structure in the Code tab. A single annotated section opens by default; when a
demo has multiple sections, they all start folded. Legacy `# Title` JSDoc
headings remain supported for existing JSX examples.

### Monaco is bundled from npm (no CDN)

Monaco lives in `dependencies` as `monaco-editor` and is built into its own cached runtime. `Playground.tsx` dynamically imports that generated bundle, while `playground-monaco.ts` owns the Monaco and worker imports. Its base CSS is imported by `Playground.tsx`, so both prebuilt and Astro-island mounts load it; do not give Monaco a separate asset link, which ClientRouter can leave stale after a dev rebuild.

```ts
import * as monaco from 'monaco-editor'                                         // namespace
import EditorWorker from 'monaco-editor/editor/editor.worker?worker&inline'
import TsWorker from 'monaco-editor/languages/features/typescript/ts.worker?worker&inline'
import CssWorker from 'monaco-editor/languages/features/css/css.worker?worker&inline'
```

`Playground.tsx` keeps the small `@monaco-editor/react` bridge in the app bundle
so it shares the app's Preact instance. After load, `MonacoEnvironment.getWorker(_, label)` returns a fresh `Worker` for `typescript`/`javascript` (ts.worker), `css`/`scss`/`less` (css.worker), and anything else (editor.worker). `loader.config({ monaco: monacoNs })` is what makes `@monaco-editor/react` skip its default CDN fetch.

The docs site is self-contained — no third-party JS fetch, offline-correct, and the runtime version is whatever `package.json` says. The runtime's content hash lets it remain cached while app code changes.

We only register workers for languages the playground actually uses. Adding JSON/HTML support means adding two more `?worker` imports and switch arms.

## Adding a component docs page

Page review status comes from the optional `author` frontmatter field. Leave it
absent until a human has reviewed the complete page; the layout then shows a
warning-tone ✦ as inline title text, with the whole heading as its tooltip
target. Render the marker with the initial HTML; moving it after page load
causes layout shifts. `WRITING.md` defines the matching TSDoc
`@author` convention and the safe `pnpm docs-fix` command. Never add an author
field on behalf of a human reviewer.
After a human reviews a page, `pnpm docs-review <page.mdx>` adds its author
field with interactive confirmation.

Create `site/src/content/components/{name}/index.mdx`. Its collection entry generates the existing root URL, `/{name}/`. Add `title` and `nav` frontmatter; do not set `layout`, because the collection route owns it:

```yaml
---
title: Button
nav:
  icon: pointer
  group: controls
  order: 10
---
```

Groups are `content`, `media`, `controls`, `inputs`, `feedback`, and `layout`. `nav.label` is optional when the sidebar needs a shorter title. The catalog generates navigation, breadcrumbs, component classification, LLM indexes, and packaged Markdown exports from this metadata.

Component pages sort alphabetically by sidebar label within each group. Group
order stays fixed; `nav.order` controls standalone-guide and package ordering.

After changing the group enum in `lib/content/schema.mjs`, restart the root
development server. Astro can retain the old collection schema after HMR and
reject page metadata that uses the new group.

For an interactive demo, import `PlaygroundEmbed.astro` as `Playground` and drop `<Playground component="…" layout="side" initialCode={…} />` near the top. It is mounted by the shared prebuilt runtime, so it does not take a `client:*` directive.

**Always use the shared `<Playground>` for the interactive demo — never hand-roll a bespoke per-component playground island.** The shared one gives a uniform editor + auto props form (from `api.json`) + isolated preview iframe across every page, and is slated for extraction into its own package; a one-off island fragments that and drifts. Write the source as a `Demo` function and return its JSX (`function Demo() { return (…) }`). The bundler renders that function, and Monaco's TypeScript service then parses its JSX correctly. Keep `initialCode` in a sibling `{name}.demo.ts` (`export default \`…\``) so Astro's MDX pipeline doesn't mangle the template literal's indentation. Reserve custom islands for demos the playground genuinely can't express (e.g. a self-animating `AnimatedProgress`).

**Demos use Anta's own components wherever one exists — down to the incidental controls.** Any control the design system ships — `Checkbox`, `Input`, `Button`, `RadioGroup`, `Select`, `Tabs`, `Tag`, `Tooltip`, … — is what a demo reaches for, whether it's the component under test or just a knob beside it (a "simulate loading" toggle, a filter field, a segmented switcher). This holds in every demo surface: Playground `initialCode`, a hydrated island (`src/components/*.tsx`), and inline `.mdx` examples. The point is that every example dogfoods the library and looks/behaves like real usage; a raw `<input>` / `<button>` / `<select>` next to an Anta component reads as an oversight. Drop to a raw HTML control **only** when there's genuinely no Anta equivalent yet (e.g. `<input type="range">` — there's no slider component). The `Playground` island itself is exempt — it's editor/props-form infrastructure kept standalone for extraction, not a component demo.

Package docs use separate `plotDocs`, `tableDocs`, and `stickersDocs` collections. Put the package landing page in `src/content/packages/{package}/index.mdx`; `getting-started.mdx` or `getting-started/index.mdx` creates `/{package}/getting-started/`. Package navigation derives its group from the collection. Subpages default to the package landing page as their parent; set `parent` to an entry ID for deeper breadcrumbs. Keep each demo beside its page, preferably in its own directory.

The sidebar nests catalog parents through `getNavigationTree()` and
`SidebarNavItem.astro`. Children appear while their parent or a descendant is
current. The persisted sidebar synchronizes branch visibility and active links
on `astro:page-load`; keep cold loads and ClientRouter navigation consistent.
Reset prose-list margins on nested navigation items so their row spacing
matches the top-level links.

Use `nav: false` to omit a page from navigation and `export: false` to omit it from Markdown exports. These flags are independent. Optional `path` overrides the generated URL. The shared schema rejects unknown metadata and the catalog rejects duplicate URLs, sources, export paths, and missing or cyclic parents.

Standalone guides stay in `src/pages/`. Register their navigation and export metadata in `lib/content/standalone.mjs`; MDX titles come from their frontmatter. `scripts/check-llms-index.mjs` runs during preparation, validates the catalog, and checks that standalone MDX pages are registered. Collection entries are discovered automatically.

Astro consumers call `getAstroPageCatalog()` to use Content Layer data. Node generators call `readPageCatalog()` to read the same source files through the shared schema and normalization, without requiring an Astro build. Keep route and export rules in `lib/content/`, rather than adding consumer-specific page lists.

The preview iframe loads Anta's built `bundle.js` + `bundle.css` through `site/scripts/build-iframe-runtime.mjs`. The iframe re-bundles that same package entry with its own Preact instance because custom elements and renderer state are scoped to its document. `DocsLayout.astro` also imports `bundle.css` render-blocking and registers elements from `bundle`, so the shell and every playground share Anta's shipped runtime and styles. New components enter both automatically through `src/index.ts` and `src/elements/index.ts`; no site-side stylesheet aggregator is needed.

```sh
pnpm run dev                 # ← run from the REPO ROOT (see below); the dev command for all work
cd site && pnpm run build    # static build (site only)
```

**Run the dev server with `pnpm run dev` from the repo root, not `cd site && pnpm run dev`.** The root command runs the site's `astro dev` *and* the root source watcher that rebuilds anta's `dist` on `src` changes, so package edits propagate to the running site; the site-only command does not rebuild anta. (See "Common commands" in the root [`AGENTS.md`](../AGENTS.md).)

The root dev command builds the packages before starting Astro through
`dev:server`. Astro's integration then prepares the site before Vite starts.
Preparation generates API data and changelog partials, checks the LLM index,
copies themes and esbuild.wasm, and builds the iframe and Playground runtimes.
Unchanged cached tasks reuse their verified outputs. After startup, the root
watcher still calls standalone preparation commands when package or Playground
sources change.

## Docs prose style

Prose voice for the whole repo lives in the repo-root [`WRITING.md`](../WRITING.md):
lead with the point, give values not adjectives, rare em dashes, no "not X, but Y"
framing, no hype or signposts. It governs docs pages, source comments, and TSDoc
alike. Read it before writing or editing page copy.

Most existing pages predate that guide and read in a denser voice with more dashes;
bring a section into voice when you edit it. This file covers the page *structure*
(below); `WRITING.md` covers the words.

Keep shared typography token mappings in the theming guide. Component pages
should explain sizing and customization without repeating internal font-size,
line-height, or padding-compensation wiring.

## Component reference tables

- Every `Preview` has matching `folded` code immediately after it. Put explanatory prose before the preview or after the complete code group so the panels stay visually attached. Demonstrate interaction recipes with working previews instead of placeholder handlers.
- A demo that switches to a local `.light` or `.dark` scope sets both its foreground and background from that scope's tokens. Transparent surfaces can leave locally themed text on the opposite page background.
- Fold only DOM-forwarding base props under "Inherited props." Keep fields inherited from payload interfaces in the main table. `lib/api-props.mjs` shares that classification with the Markdown renderer.
- Package Markdown and `/llms-full.txt` render every `PropsTable` through `lib/llms/parse-mdx.mjs`, including labeled secondary references. Deep links into nested disclosures must open every enclosing block.
- Reference information inside a site component needs a Markdown renderer in `lib/llms/reference-content.mjs`. Use `renderDocumentation` for npm and LLM output, share the page's data, and test that tables, catalogs, and dynamic labels survive. Live previews may be omitted; their reference content must remain.

- **Props table is automatic.** `<PropsTable component="Button" />` derives everything from `src/api.json` (typedoc) and `PropsTable.astro` owns the rendering, so it's uniform across pages — don't hand-format props. How it renders (for reference, all in `PropsTable.astro`): prop name = monospace, weight 475, no code pill; the optional `?` is a separate `--text-5` element with `user-select: none` (double-click selects just the name, copy omits the `?`); the type column lists each union member on its own line (no `|`), with **type names** (`string`/`number`/`boolean` and named types like `IconShape`) as plain `--text-3` monospace and **literal values** as copyable `<code>` pills with the surrounding quotes stripped (e.g. `neutral`); "no value" em-dashes in the Type/Default columns use `--text-5`.
- **Each component page ends with a `## Styling` `<Disclosure>`, not a token table.** Per the [`../src/AGENTS.md`](../src/AGENTS.md) "Documented styling surface" doctrine, it leads with the props + the single `--{component}-tone-source` custom-color knob, then shows how to customize everything else with **plain CSS** (light-DOM components) or **`::part(...)`** (shadow-DOM components) — with a short `tsx folded` / `css folded` example. Do **not** enumerate the internal per-state output tokens (`--*-fill*`, `--*-bg`, `--*-fg`, …) as an override table, and examples must not set those `--*` vars. If you do list a kept knob (`--*-tone-source`, `--checkbox-mask-*`, `--expander-gutter`), it stays normal `` `code` `` (copyable code-pill styling is automatic).

## Theme configurator

The "Theme configurator" disclosure on `/theming/` lives in
`src/components/theme-configurator/`. It only generates CSS and never requires
package changes.

- **A theme built on Default is seeds plus type and corners.** Anta derives
  every color from its seeds, so `generate.ts` writes the seeds that changed,
  the type tokens, and the corner rules. There are no per-component color lines
  and no fine-tuning.
- **`templates.ts` reads the font sizes from `tokens.css`** (through Vite
  `?raw` in `sources.ts`, from disk in tests), and throws when they change
  shape.
- **Neutral and Status follow the brand.** The neutral is always tinted: it
  turns the base's neutral with the brand hue. The Neutral control (Grey,
  Tinted, Custom) was removed because Default caps neutral chroma so low that
  the choice was not visible; the engine still supports `grey` and `custom`.
  Status (`harmonizedStatus`) moves each status color at most 8° in hue
  and 15% in chroma toward the brand, relative to the base's own brand, so that
  brand reproduces the base exactly. The four Status pickers are always shown
  and hold the colors in use. The first status change overrides all four, and
  Reset (shown only then) returns to following the brand.
- Seeds and role tokens stay unlayered, like `tokens.css`; component lines go
  in `@layer anta.theme`.
- **The preview** is `/theme-preview/` (`ThemeScreens.tsx`) in an iframe, driven
  by `anta-theme-preview` messages carrying the theme, mode, CSS, and view. User
  CSS is applied only inside that iframe. It shows `ThemeCatalog.tsx`: every
  component in its tones, priorities and states. Its Text contrast group
  (`ThemeContrast.tsx`) shows each tone's titles and text on its own level-5
  background (`bg-5`, or `bg-5-{tone}`), where contrast is lowest, with the
  WCAG level each line reaches (AAA or AA, or its ratio below AA), measured
  on the live page. The preview fills the page's width; below 640px it keeps
  that width and zooms out.
- **Catalog conventions** (`ThemeCatalog.tsx`). Keep these when you add or
  change a group:
  - **One group per component**, titled with its name. Groups run Text first,
    then actions, form controls, navigation, and containers. Backgrounds and
    borders, then Text contrast, close the catalog as reference.
  - **Tones run neutral, brand, then info, success, warning, critical.** Use
    `TONES`; where only two tones appear, neutral comes first.
  - **Neutral and brand show the same content**, so only the tone differs:
    the same labels, values, icons, and states.
  - **Sizes run small to large.** Rows of mixed sizes align text on its
    baseline and controls on their bottom edge (`Row align`).
  - **Each row label names what the row shows.** Split a row rather than mix
    kinds, such as icons, loading, and sizes.
  - **Examples are realistic.** Use tones as the component's docs describe:
    no brand-toned menu items; `critical` for a destructive action.
  - **Show states that only appear in motion or when open:** indeterminate
    Progress, Loaders at 16, 24, and 32 px, and open Expanders.
- **There is no app-screens view.** A dashboard with a hand-built table and a
  bento of task cards were both tried and removed: neither looked good with
  the current components.
- **The preview has no charts.** `@antadesign/plot` does not follow the theme
  yet, so data shows as numbers, Progress bars, and Tags.
- **Style follows the Playground**: bordered `--bg-pane` boxes with uppercase
  header strips, divided sections, and a form built from Anta components,
  each label above its control. Wireframes set structure only.
- **The configurator builds on Default only.** Antune and Antithesis were
  removed as starting points: they are too custom. The engine still supports
  them (`Base`, `rederive.ts`, `SHIPPED_THEMES`), with no control to reach it.
- Antune and Antithesis set literal colors that seeds do not reach.
  `rederive.ts` rewrites those literals for new seeds: each takes its tone from
  its token or selector name, keeps its lightness, and follows its seed's hue
  and chroma change. The theme's own seeds reproduce the shipped file exactly
  (tested). Their export is the whole theme file.
- **View CSS is read-only.** `CodeView.tsx` colors the file with Shiki, loaded
  on first use with the Playground's themes.
- **"Pick from website" reads sites in a headless browser.** The browser
  cannot read other sites (CORS), so both the dev server and deployments
  answer `POST /api/theme-from-url/` with computed-style readings.
  `suggest.ts` turns them into three ranked brand colors and values for
  Neutral, Status, Font, Text size, and Corners. `FromWebsite.tsx` previews the
  picked suggestions in the preview document's compact `sample` view.
  `lib/theme-from-url/shared.mjs` holds what both readers share: address
  parsing, the in-page collector, and one read. Keep it free of Node imports.
  - **Dev server:** `integrations/theme-from-url.mjs` reads with local
    Playwright (`lib/theme-from-url/read-page.mjs`), same-origin requests only.
    All of the headless browser's traffic goes through a proxy on 127.0.0.1
    (`guardProxy()`) that resolves each host once and connects only to public
    addresses, so redirects, page scripts, and WebSockets cannot reach the
    local network. Playwright's request routes cannot enforce this: Chrome
    follows redirects without showing them to routes. It reads one site at a
    time: a new request, or the page dropping its request, ends the read in
    progress. `node site/scripts/brand-colors.mjs <url>` prints the three brand
    colors from the command line (Node 24).
  - **Deployments:** the Pages worker (`lib/search/worker.ts`) forwards the
    request through the `THEME_READER` service binding to the
    `anta-theme-reader` Worker (`wrangler.reader.jsonc`,
    `lib/theme-from-url/reader.ts`), which reads with Browser Run through
    `@cloudflare/playwright`. Browser Run browsers run on Cloudflare's
    network, so no local-network guard is needed; the Worker refuses
    `localhost` and IP addresses to answer clearly. Each visitor IP gets six
    reads a minute (`READ_LIMIT`). `lib/theme-from-url/forward.ts` caches
    successful readings per address for a day in Pages' cache, so cache hits
    start no browser and do not count against the limit. Keep `keep_names`
    off: `page.evaluate()` sends the collector's source to the browser, and
    esbuild's name helper would add a call the page does not define.
    Deploy the Worker before Pages, as for search:
    `pnpm --filter anta-site exec wrangler deploy --config wrangler.reader.jsonc`,
    with `--env preview` for `anta-theme-reader-preview`. Browser Run must be
    enabled on the account. Without the binding, the endpoint answers 503 and
    the dialog says reading is not available.
- `pnpm test` runs `tests/theme-configurator.test.mjs`. Run it after changing
  the engine or `tokens.css`.

The previous lab moved to the unlinked `/internal/theming-lab/`.
