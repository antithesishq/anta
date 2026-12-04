import { useValueMirror } from "../anta_helpers"
import type { BaseProps } from "../general_types"
import { copyText, deepOpen, describe, expandToPath, inspectorPathKey, jsonText, label, matcherTest, nodeAt, openIds, searchNodes, visibleTree, type InspectNode, type InspectorMatcher, type InspectorPath, type InspectorSearchResult, type InspectTreeRow, type NodeKind, type Token } from "../inspector-core"
import { useMemo, useState } from "../jsx-runtime"
import { Menu } from "./Menu"
import { MenuItemCopy } from "./MenuItemCopy"
import { matchQueryRegex } from "../match-query"
import { applyOpenRequest, Tree, type TreeAction, type TreeItem } from "./Tree"
import { treeHighlight } from "./tree-search"
import { TreeSearchBar } from "./TreeSearchBar"
import { Tooltip } from "./Tooltip"

/** The request an Inspector's `onStateChange` receives. */
export type InspectorStateChangeDetail = {
  /** The path keys this request opens or closes, the requested row first. */
  ids: string[]
  /** What the request asks `ids` to become. */
  state: "open" | "closed"
  /** The requested open path keys, from the open keys of the last render. */
  next: string[]
  /** The open path keys of the last render. */
  prev: string[]
  /** `'subtree'` for Alt+click and Alt+Enter, `'reveal'` for a search step, else `'item'`. */
  scope: "item" | "subtree" | "reveal"
}

/** Public props for the `<Inspector>` value tree. */
export interface InspectorProps extends Omit<BaseProps, "children"> {
  /** The value to show. Any JavaScript value works, including cycles, Maps,
   *  errors, and proxies; nothing is read until its row is shown. Rows show a
   *  snapshot: what's been read stays until `value` is a different object, so
   *  pass a new value to show a change made in place. */
  value: unknown
  /** `block` shows the tree on its own lines. `inline` shows a one-line
   *  summary that sits in a sentence or table cell, and becomes a block when
   *  opened.
   *  @defaultValue 'block' */
  layout?: "block" | "inline"
  /** Levels open when the value first renders. `0` starts with the value
   *  closed to a one-line summary. Strings always start closed.
   *  @defaultValue 1, or 0 with `layout="inline"` */
  expandDepth?: number
  /** An array, object, Map, or Set with more children than this shows them
   *  in ranges, such as `[0…99]`, that open like any row. Ranges nest by tens
   *  until a level has at most 10: 100,000 items show as ranges of 10,000,
   *  then 1,000, then 100. A range reads its children only when it opens. A
   *  custom type's `iterable_like` list, which may never end, shows this many
   *  items a page at a time instead.
   *  @defaultValue 100 */
  chunkSize?: number
  /** Characters in a closed row's one-line summary, counting the space after
   *  each comma and colon. Strings longer than this can open. In block layout,
   *  a summary without one ends at the row's edge; with one, it ends at this
   *  many characters, or at the edge if that comes first. `Infinity` shows the
   *  whole value.
   *  @defaultValue 80 with `layout="inline"`; none in block layout */
  previewBudget?: number
  /** Characters per page of an open string. Long and multiline strings open
   *  into lines of text.
   *  @defaultValue 5000 */
  textPageSize?: number
  /** Base for numbers.
   *  @defaultValue 'decimal' */
  numericBase?: "binary" | "octal" | "decimal" | "hex"
  /** Show strings without quotes. */
  unquotedStrings?: boolean
  /** Controlled open rows, as path keys (`inspectorPathKey`). When set, you
   *  own open and close: a click or key only requests a change through
   *  `onStateChange`. Keys that name no row, as after `value` changes, are
   *  ignored. The keys include long lists' ranges, such as `r~g1~0-99`, which
   *  name positions and can stop matching when a list's length or `chunkSize`
   *  changes. Leave it undefined for uncontrolled. */
  open?: string[]
  /** Rows open on first render, as path keys, uncontrolled. When omitted,
   *  `expandDepth` decides. Replacing `value` keeps the open rows whose paths
   *  still exist. */
  defaultOpen?: string[]
  /** Fired before rows open or close. `detail.ids` are the path keys the
   *  request changes, the requested row first, and `detail.state` is what it
   *  asks them to become. `detail.next` is the requested list of open path
   *  keys and `detail.prev` the current one, both as of the last render.
   *  `scope` is `'subtree'` for Alt+click and Alt+Enter, and `'reveal'` when a
   *  search step opens a match's ancestors. `event.preventDefault()` vetoes an
   *  uncontrolled change. In controlled mode, apply `ids` and `state` to your
   *  latest `open` to accept, as `applyOpenRequest` does: two requests can arrive before a render lands,
   *  and both carry the same `prev`, so setting `open` to `next` would drop
   *  the first. A subtree close lists the rows open at the last render. */
  onStateChange?: (event: CustomEvent, detail: InspectorStateChangeDetail) => void
  /** The row to reveal, by path: it's scrolled into view and marked
   *  `data-current`. Open its ancestors with `inspectorExpandToPath` so it's
   *  shown. Focus doesn't move. */
  current?: InspectorPath
  /** Shows a search field above the tree. A row matches on its key or its own
   *  value: a primitive's text, a string's text, or a container's type, such
   *  as `Array(3)`, never a closed row's preview of its children. Array
   *  indices don't match. Enter or the next button reveals the next match,
   *  opening the rows above it; Shift+Enter or the previous button reveals
   *  the previous one; Escape clears the field. */
  searchable?: boolean
  /** Turns the typed query into a matcher: a RegExp, whose hits are
   *  highlighted, or a function of a row's text, which highlights the whole
   *  field. The default ignores case and treats spaces as any whitespace.
   *  Pass a stable function, defined outside the component or memoized: a
   *  new one on each render searches the whole value again each render. */
  searchMatcher?: (query: string) => InspectorMatcher
  /** Accessible name for the tree. Give every Inspector one, such as the name
   *  of the value it shows, so screen readers can tell several apart. */
  "aria-label"?: string
}

type View = {
  root: InspectNode
  /** The row the open context menu is for. Null while it's closed, and until
   *  `onItemMenu` names the row, so the copy items never hold another row's text. */
  menuRow: string | null
  /** The Tree's request for the menu on `menuRow`. Rendered as the Menu's
   *  `data-menu-ready` with that row's items, so the menu opens only once
   *  they're in the DOM. */
  menuRequest: string | null
  /** Keys for the copy items. A new key remounts an item, which clears its ✓
   *  feedback; MenuItemCopy otherwise keeps it for two seconds, across menus. */
  copyKeys: CopyKeys
  /** The last jump from a cycle to the row it refers to. CSS highlights the
   *  row and fades it; `n` alternates its animation so a repeat jump replays. */
  reveal: { id: string; n: number } | null
}
const NO_SEARCH: InspectorSearchResult = { matches: [], complete: true }

type CopyKeys = { value: number; json: number; path: number }
const NO_COPY_KEYS: CopyKeys = { value: 0, json: 0, path: 0 }
// New keys for every copy item except `keep`, the one just used, so only it shows its ✓.
const remount = (keys: CopyKeys, keep?: keyof CopyKeys): CopyKeys => ({
  value: keep === "value" ? keys.value : keys.value + 1,
  json: keep === "json" ? keys.json : keys.json + 1,
  path: keep === "path" ? keys.path : keys.path + 1,
})
// Block rows without a previewBudget render this much of a summary; CSS cuts
// it at the row's edge.
const BLOCK_SUMMARY_LIMIT = 300
const NO_PAGES: ReadonlyMap<string, number> = new Map()
// A search step needs an event to cancel, as a click's request has.
const revealEvent = () => new CustomEvent("statechange", { cancelable: true })

/** How a row's text is highlighted: hits of a RegExp, or all of it. */
type Marker = { regex: RegExp } | { all: true } | undefined

// Every node row has the ⋯ button, which opens the copy menu.
const ROW_ACTIONS: TreeAction[] = [{ icon: "more", label: "More actions", opensMenu: true }]

// The copy item's label names the value's type, as DevTools does.
function copyLabel(kind: NodeKind): string {
  switch (kind) {
    case "string": return "Copy string"
    case "number": case "bigint": return "Copy number"
    case "boolean": return "Copy boolean"
    case "null": case "undefined": case "symbol": return "Copy value"
    case "function": return "Copy function"
    default: return "Copy object"
  }
}

// Adjacent tokens of one type share a tag, which keeps the DOM small. A
// marker highlights the first `marked` tokens (all by default) apart from colons.
function renderTokens(tokens: readonly Token[], wrap: boolean, marker?: Marker, marked = tokens.length) {
  const merged: (Token & { marked: boolean })[] = []
  tokens.forEach((token, i) => {
    const last = merged.at(-1)
    const mark = !!marker && i < marked && token.type !== "field_colon"
    if (last && last.type === token.type && last.marked === mark) last.text += token.text
    else merged.push({ ...token, marked: mark })
  })
  // Spacing is CSS, so a summary has no spaces; in the inline layout, <wbr>
  // after each comma lets it wrap within its sentence without changing the
  // copied text. Block rows stay on one line.
  return merged.flatMap((token, i) => {
    const text = !token.marked || !marker ? token.text
      : "regex" in marker ? treeHighlight(token.text, marker.regex) : <mark>{token.text}</mark>
    const tag = <a-inspector-token key={i} type={token.type}>{text}</a-inspector-token>
    return wrap && token.type === "comma" ? [tag, <wbr key={`${i}b`} />] : [tag]
  })
}

// How many leading tokens a closed container's summary shares with its type
// label, which is what search matched: a preview's children never highlight.
function sharedPrefix(summary: readonly Token[], label: readonly Token[]): number {
  let n = 0
  while (n < summary.length && n < label.length && summary[n].text === label[n].text && summary[n].type === label[n].type) n++
  return n
}

// Find a row by id among the rows shown.
function findRow(rows: readonly InspectTreeRow[], id: string): InspectTreeRow | undefined {
  for (const row of rows) {
    if (row.id === id) return row
    const found = row.children && findRow(row.children, id)
    if (found) return found
  }
  return undefined
}

/**
 * Interactive tree of any JavaScript value, for exploring test output, errors,
 * and logs. Rows read like an object in browser DevTools and open one level at
 * a time, so a large value is read only as far as it's shown.
 *
 * Select a row, or use the arrow keys, to open it. Right-click a row, select
 * its ⋯ button, or press Shift+F10, to copy its value, its JSON, or its path.
 * `layout="inline"` shows a one-line summary that fits in a sentence and
 * becomes a block when opened. Classes can
 * control how they appear with `inspectorRepr`. Built on `Tree`.
 *
 * @example
 * ```tsx
 * <Inspector value={testResult} aria-label="Test result" />
 * <Text>Failed with <Inspector layout="inline" value={error} aria-label="Error" /></Text>
 * ```
 */
export const Inspector = ({
  value,
  layout = "block",
  expandDepth = layout === "inline" ? 0 : 1,
  chunkSize,
  previewBudget,
  textPageSize,
  numericBase,
  unquotedStrings,
  open,
  defaultOpen,
  onStateChange,
  current: currentPath,
  searchable,
  searchMatcher,
  className,
  style,
  ...rest
}: InspectorProps) => {
  const root = useMemo(
    () => describe(value, { numeric_base: numericBase, unquoted_strings: unquotedStrings, symbol_keys: true, iterator_labels: true, map_entry_rows: true, function_labels: true, cycle_labels: true }),
    [value, numericBase, unquotedStrings],
  )
  const inline = layout === "inline"
  const summaryLimit = inline ? undefined : previewBudget ?? BLOCK_SUMMARY_LIMIT
  const rowState = { style: "tree" as const, expandDepth, chunkSize, previewBudget, summaryLimit, textPageSize }
  // Open rows are path keys, so they outlive the value: replacing it keeps the
  // rows whose paths still exist open. `expandDepth` applies to the first value.
  // Releasing `open` keeps the last keys it applied, as other controlled props do.
  const [initialOpen] = useState(() => defaultOpen ?? openIds(root, rowState))
  const [openKeys, setOwnOpen] = useValueMirror<string[]>(open, initialOpen)
  // Every open or close goes through here: `apply` turns open keys into the
  // requested ones. The caller hears the request; an uncontrolled Inspector
  // applies it to its latest keys, so requests sent before a render lands, as
  // from a worker, all hold.
  const requestOpen = (
    event: CustomEvent,
    { id, state, scope }: { id: string; state: "open" | "closed"; scope: InspectorStateChangeDetail["scope"] },
    apply: (open: readonly string[]) => string[],
  ) => {
    const next = apply(openKeys)
    const before = new Set(openKeys)
    const after = new Set(next)
    // The requested row first, then the others the request changes.
    const changed = state === "open" ? next.filter(key => !before.has(key)) : openKeys.filter(key => !after.has(key))
    const ids = [id, ...changed.filter(key => key !== id)]
    onStateChange?.(event, { ids, state, next, prev: openKeys, scope })
    if (open === undefined && !event.defaultPrevented) setOwnOpen(list => apply(list))
  }
  const [pages, setPages] = useState<ReadonlyMap<string, number>>(NO_PAGES)
  // The copy menu and a cycle's jump belong to one value; a new value starts fresh.
  const fresh: View = { root, menuRow: null, menuRequest: null, copyKeys: NO_COPY_KEYS, reveal: null }
  const [view, setView] = useState<View>(fresh)
  const current = view.root === root ? view : fresh
  const update = (change: (view: View) => Partial<View>) =>
    setView(prev => {
      const base = prev.root === root ? prev : fresh
      return { ...base, ...change(base) }
    })


  // Search: the matches are recomputed when the query or the value changes.
  // `searchIndex` is the current match, null until the first step.
  const [query, setQuery] = useState("")
  const [searchIndex, setSearchIndex] = useState<number | null>(null)
  const matcher = useMemo<InspectorMatcher | null>(
    () => !searchable || !query.trim() ? null : searchMatcher ? searchMatcher(query) : matchQueryRegex(query),
    [searchable, query, searchMatcher],
  )
  // A custom type's list is searched only as far as its pages are shown.
  const search = useMemo(
    () => matcher ? searchNodes(root, matcher, undefined, { pages, chunkSize }) : NO_SEARCH,
    [root, matcher, pages, chunkSize],
  )
  const matches = search.matches
  const matchFields = useMemo(
    () => new Map(matches.map(match => [inspectorPathKey(match.path), match.field])),
    [matches],
  )
  // A RegExp marks its hits; a function marks a matched field whole.
  const marker = useMemo<Marker>(() => {
    if (!matcher) return undefined
    if (typeof matcher === "function") return { all: true }
    return { regex: new RegExp(matcher.source, matcher.flags.includes("g") ? matcher.flags : `${matcher.flags}g`) }
  }, [matcher])
  const lineTest = useMemo(() => matcher && typeof matcher === "function" ? matcherTest(matcher) : undefined, [matcher])
  // A new value can have fewer matches; past the end, stepping starts again.
  const matchIndex = searchIndex !== null && searchIndex < matches.length ? searchIndex : null
  const currentKey = matchIndex !== null
    ? inspectorPathKey(matches[matchIndex].path)
    : currentPath && inspectorPathKey(currentPath)
  const step = (direction: 1 | -1) => {
    const count = matches.length
    if (!count) return
    const index = matchIndex === null ? (direction === 1 ? 0 : count - 1) : (matchIndex + direction + count) % count
    setSearchIndex(index)
    // Open the rows above the match, as a request, so a controlled Inspector decides.
    const path = matches[index].path
    const result = expandToPath(root, openKeys, path, chunkSize)
    if (result.length === openKeys.length) return
    // expandToPath appends, so the keys past the current ones are the ancestors
    // it opens; the outermost is the requested row.
    requestOpen(revealEvent(), { id: result[openKeys.length], state: "open", scope: "reveal" },
      open => expandToPath(root, open, path, chunkSize))
  }

  const openSet = useMemo(() => new Set(openKeys), [openKeys])
  const state = { ...rowState, open: openSet, pages }
  const rows = visibleTree(current.root, state)

  const toItem = (row: InspectTreeRow): TreeItem => {
    const revealed = current.reveal?.id === row.id ? (current.reveal.n % 2 ? "odd" : "even") : undefined
    if (row.type === "more") {
      const { group } = row
      return {
        id: row.id,
        label: `Show more (${row.shown.toLocaleString("en-US")} ${row.unit === "characters" ? "characters" : "shown"})`,
        onClick: () => setPages(pages => new Map(pages).set(group, (pages.get(group) ?? 1) + 1)),
        "data-type": "more",
      }
    }
    if (row.type === "chunk") {
      // A range of a long group: display only, so it has nothing to copy.
      return {
        id: row.id,
        label: `[${row.start.toLocaleString("en-US")}…${row.end.toLocaleString("en-US")}]`,
        children: row.children?.map(toItem),
        "data-type": "chunk",
      }
    }
    if (row.type !== "node") {
      // A line of an open string highlights when the string matched.
      const owner = row.type === "text" ? row.id.slice(0, row.id.lastIndexOf("~line:")) : undefined
      const lineMarker = owner !== undefined && matchFields.get(owner) === "value"
        && (!lineTest || lineTest(row.tokens.map(token => token.text).join(""))) ? marker : undefined
      return { id: row.id, label: renderTokens(row.tokens, inline, lineMarker), "data-type": row.type }
    }
    const target = row.target
    const field = matchFields.get(row.id)
    // A closed container shows a preview, of which only its type matched.
    const valueMarked = field === "value" && !row.open && row.expandable && row.kind !== "string"
      ? sharedPrefix(row.tokens, label(nodeAt(current.root, row.id)!))
      : undefined
    return {
      id: row.id,
      label: (
        <>
          {row.key.length
            ? <a-inspector-key>{renderTokens(row.key, inline, field === "key" ? marker : undefined)}</a-inspector-key>
            : null}
          <a-inspector-value>
            {renderTokens(row.tokens, inline, field === "value" ? marker : undefined, valueMarked)}
          </a-inspector-value>
        </>
      ),
      children: row.children?.map(toItem),
      actions: ROW_ACTIONS,
      // A cycle jumps to the row it refers to and highlights it briefly.
      onClick: target === undefined ? undefined : () =>
        update(({ reveal }) => ({ reveal: { id: target, n: (reveal?.n ?? 0) + 1 } })),
      "data-type": "node",
      "data-kind": row.kind,
      "data-target": target,
      "data-revealed": revealed,
      "data-match": field === undefined ? undefined : "",
    }
  }
  const items = rows.map(toItem)

  const menuRow = current.menuRow === null ? undefined : findRow(rows, current.menuRow)
  const path = menuRow?.type === "node" ? menuRow.pathText : undefined
  // Copy text is the whole value, so it's built only for the row a menu opened on.
  const menuNode = useMemo(
    () => current.menuRow === null ? undefined : nodeAt(current.root, current.menuRow),
    [current.root, current.menuRow],
  )
  const valueText = useMemo(() => menuNode && copyText(menuNode), [menuNode])
  const json = useMemo(() => menuNode && jsonText(menuNode), [menuNode])
  const waiting = current.menuRow === null

  return (
    <a-inspector
      layout={inline ? "inline" : undefined}
      open={rows[0]?.type === "node" && rows[0].open ? "" : undefined}
      class={className}
      style={style}
    >
      <Tree
        items={items}
        open={openKeys}
        current={currentKey}
        toolbar={searchable
          ? (
            <TreeSearchBar
              query={query}
              onQueryChange={next => { setQuery(next); setSearchIndex(null) }}
              count={matches.length}
              partial={!search.complete}
              index={matchIndex}
              onStep={step}
              aria-label={rest["aria-label"] ? `Search ${rest["aria-label"]}` : "Search"}
            />
          )
          : undefined}
        onStateChange={(event, { ids: [id], state: requested, scope }) => {
          if (id === undefined) return
          // Alt+click opens the whole subtree, reading it from the value, not
          // just its loaded rows.
          requestOpen(event, { id, state: requested, scope }, open => scope === "subtree"
            ? [...deepOpen(current.root, { ...state, open: new Set(open) }, id, requested === "open")]
            : applyOpenRequest(open, { ids: [id], state: requested }))
        }}
        // The Tree closes the menu and waits: this update renders the row's copy
        // items with its request as the Menu's `data-menu-ready`, and only then
        // does the menu open. From a worker, that's a round trip later, and a
        // right-click on another row can never show this row's text.
        // Each opening starts with no copy feedback showing.
        deferItemMenu
        onItemMenu={(_event, { id, request }) =>
          update(({ copyKeys }) => ({ menuRow: id, menuRequest: request ?? null, copyKeys: remount(copyKeys) }))}
        focusRequest={current.reveal ?? undefined}
        {...rest}
      />
      <Menu
        context
        data-menu-ready={current.menuRequest ?? undefined}
        onStateChange={(_event, { next }) => {
          // Closing clears the feedback, so it can't reappear in the next menu,
          // and forgets the row, so the next opening waits for its own.
          if (!next) update(({ copyKeys }) => ({ menuRow: null, menuRequest: null, copyKeys: remount(copyKeys) }))
        }}
      >
        <MenuItemCopy
          key={`value-${current.copyKeys.value}`}
          label={menuNode ? copyLabel(menuNode.kind) : "Copy value"}
          copy={valueText && "text" in valueText ? valueText.text : ""}
          disabled={waiting || !valueText || "reason" in valueText}
          hint={valueText && "reason" in valueText ? valueText.reason : undefined}
          onCopied={() => update(({ copyKeys }) => ({ copyKeys: remount(copyKeys, "value") }))}
        />
        <MenuItemCopy
          key={`json-${current.copyKeys.json}`}
          label="Copy JSON"
          copy={json && "text" in json ? json.text : ""}
          disabled={waiting || !json || "reason" in json}
          // What JSON.stringify would drop or change shows as a warning; the copy still works.
          // The hint only counts the changes, so long paths can't widen the menu;
          // the tooltip names them.
          tone={json && "warning" in json && json.warning ? "warning" : undefined}
          hint={json ? ("reason" in json ? json.reason : json.warning) : undefined}
          onCopied={() => update(({ copyKeys }) => ({ copyKeys: remount(copyKeys, "json") }))}
        >
          {json && "warningDetails" in json && json.warningDetails
            ? <Tooltip placement="right">{json.warningDetails.map((line, i) => <div key={i}>{line}</div>)}</Tooltip>
            : null}
        </MenuItemCopy>
        <MenuItemCopy
          key={`path-${current.copyKeys.path}`}
          label="Copy path"
          copy={path ?? ""}
          disabled={waiting || !path}
          onCopied={() => update(({ copyKeys }) => ({ copyKeys: remount(copyKeys, "path") }))}
        />
      </Menu>
    </a-inspector>
  )
}
