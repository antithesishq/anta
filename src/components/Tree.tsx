// Hooks come from the jsx-runtime indirection (configurable via `configure()`),
// not a hard `react` import. Tree renders every item from `items` data, as Tabs
// renders from `options`, so it never inspects children and keeps the roving Tab
// stop private. The `a-tree` element handles every click and key and writes no
// DOM; this wrapper renders what it reports. See src/elements/a-tree.ts.
import { nativeStateChange, optionPresentationAttrs, useValueMirror } from "../anta_helpers"
import type { ATreeItemStateChangeDetail, BaseProps, OptionPresentationProps } from "../general_types"
import type { IconShape } from "../elements/a-icon.shapes"
import { useId, useMemo, useState } from "../jsx-runtime"
import { useNativeEventProps } from "../native-event-props"
import { Button } from "./Button"
import { Tooltip } from "./Tooltip"

/** One item in a `<Tree>`, as plain data. Tree renders every row from these. */
export interface TreeItem extends OptionPresentationProps {
  /** The item's identity, unique in the tree. `open`, `defaultOpen` and
   *  `onStateChange` speak in these ids. */
  id: string
  /** The row's content. A string gets the default styling; a node is rendered
   *  as given. The Tree's `renderLabel` overrides both. */
  label: React.ReactNode
  /** Child items. Defined means the item can open, even when empty: pass `[]`
   *  for children that aren't loaded yet, as for a closed item whose children
   *  you only compute once it opens. Leave it out for a leaf. */
  children?: TreeItem[]
  /** This item's mark, overriding the Tree's `indicator`. On a leaf, only a
   *  node renders (a file icon, say); a leaf without one keeps the mark's
   *  space, so labels line up. */
  indicator?: TreeIndicator
  /** Buttons at the end of the row, in their own container. They show on hover
   *  and on the focused row. Right from the row reaches the first one; they're
   *  never Tab stops. */
  actions?: TreeAction[]
  /** Selecting a leaf, by click, Enter, or Space. An item that can open opens
   *  instead. */
  onClick?: (event: Event) => void
  /** Can't open or be selected; still focusable, as a disabled tab is. */
  disabled?: boolean
}

/** A button in a row's actions. */
export interface TreeAction {
  /** The button's icon. */
  icon: IconShape
  /** Accessible name, announced by screen readers. */
  label: string
  /** Tooltip shown on hover and focus. Leave it out for none. */
  tooltip?: React.ReactNode
  /** Pressing the button, by pointer, Enter, or Space. It doesn't open or
   *  close the row. */
  onClick?: (event: Event) => void
  /** Opens the `<Menu context>` that follows the Tree, at this button, for this
   *  item: `onItemMenu` fires, then the menu opens. */
  opensMenu?: boolean
  /** Shows the button but can't be pressed, and the arrow keys skip it. */
  disabled?: boolean
}

/** An item's open/closed mark: a built-in shape, any node, or a node for each
 *  state. The same values as Expander's `indicator`. */
export type TreeIndicator =
  | "chevron" | "triangle" | "plus"
  | React.ReactNode
  | { closed: React.ReactNode; open: React.ReactNode }

/** What `renderLabel` and `renderIndicator` know about an item. */
export interface TreeItemState {
  /** The item is open. Always false for a leaf. */
  open: boolean
  /** 0 for top-level items. */
  depth: number
}

/** Public props for `<Tree>`. */
export interface TreeProps extends Omit<BaseProps, "children"> {
  /** The items, as data: the tree's single source. */
  items: TreeItem[]
  /** Controlled open items, by id. When set, you own open and close: the tree
   *  shows exactly this, and a click or key only requests a change through
   *  `onStateChange`. `[]` is controlled with nothing open. Leave it undefined
   *  (and use `defaultOpen`) for uncontrolled. */
  open?: string[]
  /** Items open on first render, uncontrolled. After that the Tree owns open
   *  and close itself. */
  defaultOpen?: string[]
  /** Fired before items open or close. `detail.ids` are the items the request
   *  changes, the requested item first, and `detail.state` is what it asks
   *  them to become. `detail.next` is the requested list of open ids and
   *  `detail.prev` the current one, both as of the last render. `scope` is
   *  `'subtree'` for Alt+click and Alt+Enter, which open or close the item and
   *  everything under it, and `'item'` otherwise. An uncontrolled Tree applies
   *  a subtree request to the `items` it has; a controlled caller with children
   *  it hasn't loaded yet works out the rest. `event.preventDefault()` vetoes
   *  an uncontrolled change. In controlled mode, apply `ids` and `state` to
   *  your latest `open` to accept, as `applyOpenRequest` does: two requests can arrive before a render
   *  lands, as when the tree renders from a worker, and both carry the same
   *  `prev`, so setting `open` to `next` would drop the first. */
  onStateChange?: (event: CustomEvent, detail: TreeStateChangeDetail) => void
  /** The open/closed mark for every item that can open.
   *  @defaultValue 'chevron' */
  indicator?: TreeIndicator
  /** Put the mark before the label or after it.
   *  @defaultValue 'start' */
  indicatorPlacement?: "start" | "end"
  /** Replaces each row's label. The actions keep their own container, so this
   *  never renders them. */
  renderLabel?: (item: TreeItem, state: TreeItemState) => React.ReactNode
  /** Replaces each row's mark. */
  renderIndicator?: (item: TreeItem, state: TreeItemState) => React.ReactNode
  /** Fired when a context menu opens on an item: a right-click, Shift+F10, the
   *  Menu key, or an action with `opensMenu`. `detail.id` is that item. Put your
   *  own `<Menu context>` right after the Tree: it opens by itself, since a root
   *  Menu's trigger region is the element before it. From a worker, the menu
   *  can open before this reaches you, so render its items for "no item yet"
   *  until it does, or set `deferItemMenu`. With `deferItemMenu`,
   *  `detail.request` names the request your menu acknowledges. */
  onItemMenu?: (event: CustomEvent, detail: TreeItemMenuDetail) => void
  /** The context menu waits for its content, for a menu whose items depend on
   *  the item, such as Inspector's. A right-click, Shift+F10, the Menu key or
   *  an `opensMenu` action closes the open menu and fires `onItemMenu` with a
   *  `request`; the menu opens once your `<Menu context>` renders
   *  `data-menu-ready={request}` in the same update as that item's menu items.
   *  Only the latest request opens; Escape, a press outside the tree and its
   *  menu, or removing the item cancels it. Leave it off for a menu whose
   *  items don't change, which opens at once. */
  deferItemMenu?: boolean
  /** Moves focus to an item and scrolls it into view. A new `n` repeats the
   *  request, so the same item can be focused again. The first render never
   *  focuses; only a change does. The item must be shown: every ancestor open. */
  focusRequest?: { id: string; n: number }
  /** The current item, such as a search match: it's marked `data-current` and
   *  scrolled into view after rendering, without moving focus or the keyboard's
   *  cursor. The first render doesn't scroll; only a change does. */
  current?: string
  /** Content shown before the tree, outside it, such as a search field. */
  toolbar?: React.ReactNode
  /** Accessible name. Give every tree one. */
  "aria-label"?: string
}

type ElementEvent<D> = CustomEvent<D> | { nativeEvent: CustomEvent<D> }
/** What a Tree's `onItemMenu` receives. */
export type TreeItemMenuDetail = {
  /** The item the context menu is for. */
  id: string
  /** With `deferItemMenu`: render it as your `<Menu context>`'s
   *  `data-menu-ready` once that item's menu items are rendered. */
  request?: string
}
/** The request a Tree's `onStateChange` receives. */
export type TreeStateChangeDetail = {
  /** The ids this request opens or closes, the requested item first. */
  ids: string[]
  /** What the request asks `ids` to become. */
  state: "open" | "closed"
  /** The requested open ids, from the open ids of the last render. */
  next: string[]
  /** The open ids of the last render. */
  prev: string[]
  /** `'subtree'` for Alt+click and Alt+Enter, else `'item'`. */
  scope: "item" | "subtree"
}

/**
 * Applies an `onStateChange` request to a list of open ids: `open` with the
 * request's `ids` set to its `state`. Pass the latest list, so two requests
 * that arrive before a render both hold:
 * `setOpen(open => applyOpenRequest(open, detail))`. Works with a Tree's ids
 * and an Inspector's path keys alike.
 */
export function applyOpenRequest(open: readonly string[], { ids, state }: { ids: readonly string[]; state: "open" | "closed" }): string[] {
  if (state === "closed") return open.filter(id => !ids.includes(id))
  const have = new Set(open)
  return [...open, ...ids.filter(id => !have.has(id))]
}

const PRESETS = new Set(["chevron", "triangle", "plus"])
const NO_IDS: string[] = []
// Each duplicate id warns once, not on every render.
const warnedDuplicateIds = new Set<string>()

const isPaired = (indicator: TreeIndicator): indicator is { closed: React.ReactNode; open: React.ReactNode } =>
  indicator != null && typeof indicator === "object" && "closed" in indicator && "open" in indicator

// Ids of an item and every item under it that can open and isn't disabled.
function subtreeIds(item: TreeItem, into: string[] = []): string[] {
  if (item.children === undefined || item.disabled) return into
  into.push(item.id)
  for (const child of item.children) subtreeIds(child, into)
  return into
}

/**
 * A tree of items that open and close, from a folder browser to a value
 * inspector. Every row is rendered from `items`. Select a row, or use the arrow
 * keys, to open it. Rows can carry actions, and a `<Menu context>` placed right
 * after the Tree becomes its context menu.
 *
 * Open state follows the usual contract: controlled `open` with `onStateChange`,
 * or uncontrolled `defaultOpen`. The tree is one Tab stop.
 *
 * @example
 * ```tsx
 * <Tree
 *   aria-label="Files"
 *   defaultOpen={["src"]}
 *   indicator={{ closed: <Icon shape="folder-close" />, open: <Icon shape="folder-open" /> }}
 *   items={[{ id: "src", label: "src", children: [{ id: "src/index.ts", label: "index.ts" }] }]}
 * />
 * ```
 */
export const Tree = ({
  items,
  open,
  defaultOpen,
  onStateChange,
  indicator = "chevron",
  indicatorPlacement = "start",
  renderLabel,
  renderIndicator,
  onItemMenu,
  deferItemMenu,
  focusRequest,
  current,
  toolbar,
  className,
  style,
  ...rest
}: TreeProps) => {
  // Releasing `open` keeps the last list it applied, as other controlled props do.
  const [openIds, setOwnOpen] = useValueMirror<string[]>(open, defaultOpen ?? NO_IDS)
  const openSet = useMemo(() => new Set(openIds), [openIds])
  // The roving Tab stop, kept current from the element's `navigate`.
  const [active, setActive] = useState<string | null>(null)
  // The newest deferred menu request seen. Requests count up, so one that
  // arrives after a newer one, as from a worker, is stale and never reported.
  const [menuRequests] = useState(() => ({ latest: 0 }))
  const baseId = useId()

  // Every open or close goes through here: the caller hears the request, and
  // an uncontrolled Tree applies it to its latest list, so a second request
  // before the render lands keeps the first.
  const requestOpen = (event: CustomEvent, request: { ids: string[]; state: "open" | "closed"; scope: "item" | "subtree" }) => {
    onStateChange?.(event, { ...request, next: applyOpenRequest(openIds, request), prev: openIds })
    if (open === undefined && !event.defaultPrevented) setOwnOpen(list => applyOpenRequest(list, request))
  }

  // Ids are an item's identity, so duplicates make open state ambiguous.
  const byId = new Map<string, TreeItem>()
  const visible: string[] = []
  const walk = (list: TreeItem[], shown: boolean) => {
    for (const item of list) {
      if (byId.has(item.id) && !warnedDuplicateIds.has(item.id)) {
        warnedDuplicateIds.add(item.id)
        console.warn(`[anta] <Tree> duplicate item id=${JSON.stringify(item.id)}: ids must be unique.`)
      }
      if (!byId.has(item.id)) byId.set(item.id, item)
      if (shown) visible.push(item.id)
      if (item.children) walk(item.children, shown && openSet.has(item.id))
    }
  }
  walk(items, true)
  const tabStop = active !== null && visible.includes(active) ? active : visible[0]

  // Listeners sit on the tree alone: the element reports every item's request
  // there, by id, so rows carry no listeners. One shared hydration gate covers them.
  const events = useNativeEventProps({
    onnavigate: (e: ElementEvent<{ id: string }>) => {
      const { detail, isOwn } = nativeStateChange(e)
      if (isOwn && detail) setActive(detail.id)
    },
    onitemmenu: (e: ElementEvent<TreeItemMenuDetail>) => {
      const { event, detail } = nativeStateChange(e)
      if (!detail) return
      if (detail.request !== undefined) {
        const n = Number(detail.request)
        if (n < menuRequests.latest) return
        menuRequests.latest = n
      }
      onItemMenu?.(event, detail)
    },
    onitemstatechange: (e: ElementEvent<ATreeItemStateChangeDetail>) => {
      const { event, detail, isOwn } = nativeStateChange(e)
      const item = detail && byId.get(detail.id)
      if (!isOwn || !detail || !item || item.children === undefined) return
      requestOpen(event, {
        ids: detail.scope === "subtree" ? subtreeIds(item) : [item.id],
        state: detail.next,
        scope: detail.scope,
      })
    },
    onitemactivate: (e: ElementEvent<{ id: string }>) => {
      const { event, detail, isOwn } = nativeStateChange(e)
      const item = detail && byId.get(detail.id)
      if (isOwn && item && item.children === undefined) item.onClick?.(event)
    },
  })

  const indicatorNodes = (item: TreeItem, state: TreeItemState, expandable: boolean) => {
    if (renderIndicator)
      return [<a-tree-indicator key="indicator" aria-hidden="true" inert>{renderIndicator(item, state)}</a-tree-indicator>]
    const own = item.indicator
    const mark = own ?? indicator
    if (!expandable) {
      // A leaf shows only a node of its own; otherwise an empty mark keeps the space.
      const node = own != null && !PRESETS.has(own as string) && !isPaired(own) ? own as React.ReactNode : null
      return [<a-tree-indicator key="indicator" aria-hidden="true" inert>{node}</a-tree-indicator>]
    }
    if (isPaired(mark))
      return [
        <a-tree-indicator key="indicator-closed" data-when="closed" aria-hidden="true" inert>{mark.closed}</a-tree-indicator>,
        <a-tree-indicator key="indicator-open" data-when="open" aria-hidden="true" inert>{mark.open}</a-tree-indicator>,
      ]
    if (typeof mark === "string" && PRESETS.has(mark))
      return [<a-tree-indicator key="indicator" shape={mark as "chevron" | "triangle" | "plus"} aria-hidden="true" inert />]
    return [<a-tree-indicator key="indicator" aria-hidden="true" inert>{mark as React.ReactNode}</a-tree-indicator>]
  }

  const renderItem = (item: TreeItem, depth: number, path: string): React.ReactNode => {
    const expandable = item.children !== undefined
    const isOpen = expandable && openSet.has(item.id)
    const state: TreeItemState = { open: isOpen, depth }
    const valueId = `${baseId}-${path}`
    const { className: itemClassName, style: itemStyle, ...itemAttrs } = optionPresentationAttrs(item)
    const label = renderLabel ? renderLabel(item, state) : item.label
    const value = <a-tree-value key="value" id={valueId}>{label}</a-tree-value>
    const actions = item.actions?.length
      ? (
        <a-tree-actions key="actions">
          {item.actions.map((action, i) => (
            <Button
              key={i}
              size="small"
              priority="tertiary"
              icon={action.icon}
              aria-label={action.label}
              aria-haspopup={action.opensMenu ? "menu" : undefined}
              data-opens-menu={action.opensMenu ? "" : undefined}
              tabIndex={-1}
              disabled={action.disabled}
              onClick={action.onClick}
            >
              {action.tooltip != null && <Tooltip>{action.tooltip}</Tooltip>}
            </Button>
          ))}
        </a-tree-actions>
      )
      : null
    const marks = indicatorNodes(item, state, expandable)
    return (
      <a-tree-item
        key={item.id}
        {...itemAttrs}
        role="treeitem"
        item-id={item.id}
        state={expandable ? (isOpen ? "open" : "closed") : undefined}
        disabled={item.disabled ? "" : undefined}
        aria-disabled={item.disabled ? "true" : undefined}
        aria-labelledby={valueId}
        data-current={item.id === current ? "" : undefined}
        tabIndex={item.id === tabStop ? 0 : -1}
        class={itemClassName}
        style={itemStyle}
      >
        <a-tree-row>
          {indicatorPlacement === "end"
            ? [value, ...marks, actions]
            : [...marks, value, actions]}
        </a-tree-row>
        {isOpen && item.children!.length
          ? <a-tree-group role="group">{item.children!.map((child, i) => renderItem(child, depth + 1, `${path}-${i}`))}</a-tree-group>
          : null}
      </a-tree-item>
    )
  }

  const tree = (
    <a-tree
      role="tree"
      // The element skips the values it starts with, so the first render never
      // focuses or scrolls; each later change does.
      data-focus={focusRequest && `${focusRequest.id}#${focusRequest.n}`}
      data-reveal={current === undefined ? undefined : `${current}#0`}
      data-defer-menu={deferItemMenu ? "" : undefined}
      {...events}
      class={className}
      style={style}
      {...rest}
    >
      {items.map((item, i) => renderItem(item, 0, String(i)))}
    </a-tree>
  )
  // The toolbar sits before the tree, outside role="tree"; a following
  // `<Menu context>` still has the tree as its trigger.
  return toolbar == null ? tree : <>{<a-tree-toolbar>{toolbar}</a-tree-toolbar>}{tree}</>
}
