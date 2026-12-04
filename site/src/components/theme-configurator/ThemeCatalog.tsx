/**
 * The preview's "All components" view: each component in its tones,
 * priorities and states, so a theme can be checked piece by piece. Neutral
 * and brand come first in every row, then the status tones. Where neutral and
 * brand both appear, they show the same content. The Text contrast group
 * checks each tone's text. Menu items sit on a stand-in menu
 * surface; the other overlays (Dialog, Tooltip, Toaster) are left out: they
 * open over the page.
 */
import {
  Banner, Button, Card, Checkbox, Expander, Icon, Input, InputDate, InputNumber, InputTime, Loader, MenuItem, Progress,
  RadioGroup, Select, Slider, Steps, Switch, Tabs, Tag, Text, Title,
} from '@antadesign/anta'
import Contrast from './ThemeContrast.tsx'
import styles from './ThemeScreens.module.css'

const TONES = ['neutral', 'brand', 'info', 'success', 'warning', 'critical'] as const
const STATUS = ['info', 'success', 'warning', 'critical'] as const
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const LEVELS = [1, 2, 3, 4, 5] as const
/** A tone's role token; neutral has no suffix. `bg-1` exists only in neutral. */
const roleToken = (kind: 'bg' | 'border', level: number, tone: string) => (tone === 'neutral' ? `${kind}-${level}` : `${kind}-${level}-${tone}`)

function Group({ title, children }: { title: string; children: any }) {
  return (
    <section className={styles.catalogGroup} aria-label={title}>
      <h3 className={styles.catalogTitle}>{title}</h3>
      {children}
    </section>
  )
}

/** `align` lines up items of different sizes: text on its baseline, controls on their bottom edge. */
function Row({ label, align, children }: { label?: string; align?: 'baseline' | 'bottom'; children: any }) {
  return (
    <div className={align ? `${styles.catalogRow} ${styles[align]}` : styles.catalogRow}>
      {label && <span className={styles.stripLabel}>{label}</span>}
      {children}
    </div>
  )
}

/**
 * The background and border scales of every tone, one row each: `bg-1…5`
 * fills, then `border-1…5` as 1px frames on `bg-1`, as components draw them.
 * The columns share the container's width; each tile names its token on hover.
 * `bg-1` is neutral only, so the toned rows mark its cell with a dash.
 */
function Scales() {
  return (
    <div className={styles.scales}>
      <span className={`${styles.scaleHead} ${styles.scaleGroup}`} style={{ gridColumn: '2 / 7' }}>bg-n</span>
      <span className={`${styles.scaleHead} ${styles.scaleGroup}`} style={{ gridColumn: '8 / 13' }}>border-n</span>
      <span />
      {LEVELS.map((level) => <span key={`b${level}`} className={styles.scaleHead}>{level}</span>)}
      <span />
      {LEVELS.map((level) => <span key={`d${level}`} className={styles.scaleHead}>{level}</span>)}
      {TONES.map((tone) => [
        <span key={tone} className={styles.stripLabel}>{tone}</span>,
        ...LEVELS.map((level) => (tone !== 'neutral' && level === 1
          ? <span key={`${tone}b${level}`} className={styles.scaleNone} title="No toned bg-1: tones start at bg-2">–</span>
          : <span key={`${tone}b${level}`} role="img" aria-label={roleToken('bg', level, tone)} title={roleToken('bg', level, tone)} className={styles.bgTile} style={{ background: `var(--${roleToken('bg', level, tone)})` }} />)),
        <span key={`${tone}gap`} />,
        ...LEVELS.map((level) => (
          <span key={`${tone}d${level}`} role="img" aria-label={roleToken('border', level, tone)} title={roleToken('border', level, tone)} className={styles.borderTile} style={{ borderColor: `var(--${roleToken('border', level, tone)})` }} />
        )),
      ])}
    </div>
  )
}

/**
 * Menu items on a stand-in for the menu's popover surface, so they read as an
 * open menu. Items are neutral; Delete is critical, the destructive action.
 */
function MenuSample() {
  return (
    <div className={styles.menuSurface} role="menu" aria-label="Menu">
      <MenuItem icon="book-open" label="Overview" hint="Project summary" />
      <MenuItem icon="chat" label="Comments" hint="3 unread" selected />
      <MenuItem icon="file" label="Files" kbd="⌘S" />
      <MenuItem icon="edit" label="Rename" disabled />
      <MenuItem icon="trash" label="Delete" tone="critical" />
    </div>
  )
}

/**
 * The From website dialog's sample: a page title and body text for the font
 * and size, and a button in every tone for the colors and corners.
 */
export function Sample() {
  return (
    <div className={styles.sample}>
      <div>
        <Title level={3}>Checkout service</Title>
        <Text>Four runs finished in the last 24 hours. One failed and is ready to debug.</Text>
      </div>
      <Row>
        {TONES.map((tone) => <Button key={tone} tone={tone} priority="primary">{cap(tone)}</Button>)}
      </Row>
    </div>
  )
}

/** `rev` changes whenever the theme does, so text contrast is measured again. */
export default function Catalog({ rev }: { rev: number }) {
  return (
    <div className={styles.catalog}>
      <Group title="Text">
        <Row label="Title" align="baseline">
          {([1, 2, 3, 4, 5, 6] as const).map((level) => <Title key={level} level={level}>Title {level}</Title>)}
        </Row>
        <Row label="Size" align="baseline">
          {(['small', 'medium', 'large'] as const).map((size) => <Text key={size} size={size}>{cap(size)}</Text>)}
        </Row>
        {(['primary', 'secondary', 'tertiary', 'quaternary'] as const).map((priority) => (
          <Row key={priority} label={cap(priority)}>
            {TONES.map((tone) => <Text key={tone} tone={tone} priority={priority}>{cap(tone)}</Text>)}
          </Row>
        ))}
      </Group>

      <Group title="Button">
        {(['primary', 'secondary', 'tertiary', 'quaternary'] as const).map((priority) => (
          <Row key={priority} label={cap(priority)}>
            {TONES.map((tone) => <Button key={tone} tone={tone} priority={priority as any}>{cap(tone)}</Button>)}
            <Button priority={priority as any} disabled>Disabled</Button>
          </Row>
        ))}
        <Row label="Icons">
          <Button tone="brand" priority="primary" icon="plus">New run</Button>
          <Button priority="secondary" iconTrailing="arrow-right">Continue</Button>
          <Button priority="secondary" icon="settings" aria-label="Settings" />
        </Row>
        <Row label="Loading">
          <Button tone="brand" priority="primary" loading>Saving</Button>
        </Row>
        <Row label="Sizes" align="bottom">
          {(['small', 'medium', 'large'] as const).map((size) => <Button key={size} size={size} priority="secondary">{cap(size)}</Button>)}
        </Row>
      </Group>

      <Group title="Tag">
        {(['primary', 'secondary', 'tertiary'] as const).map((priority) => (
          <Row key={priority} label={cap(priority)}>
            {TONES.map((tone) => <Tag key={tone} tone={tone} priority={priority}>{cap(tone)}</Tag>)}
          </Row>
        ))}
      </Group>

      <Group title="Checkbox, Radio, Switch">
        <Row label="Checkbox">
          {TONES.map((tone) => <Checkbox key={tone} tone={tone} defaultChecked label={cap(tone)} />)}
          <Checkbox label="Off" /><Checkbox defaultChecked="indeterminate" tone="brand" label="Mixed" /><Checkbox disabled defaultChecked label="Disabled" />
        </Row>
        <Row label="Radio">
          {TONES.map((tone) => (
            <RadioGroup key={tone} aria-label={`${cap(tone)} radio`} name={`catalog-radio-${tone}`} tone={tone} defaultValue="on" orientation="horizontal" options={[{ value: 'on', label: cap(tone) }]} />
          ))}
          <RadioGroup aria-label="Unselected radio" name="catalog-radio-off" orientation="horizontal" options={[{ value: 'off', label: 'Off' }]} />
        </Row>
        <Row label="Switch">
          {TONES.map((tone) => <Switch key={tone} tone={tone} defaultChecked label={cap(tone)} />)}
          <Switch label="Off" /><Switch disabled defaultChecked label="Disabled" />
        </Row>
      </Group>

      <Group title="Fields">
        <div className={styles.catalogFields}>
          <Input label="Input" defaultValue="Checkout resilience" hint="A hint under the field." />
          <Input label="Placeholder" placeholder="Search runs…" leading={<Icon shape="search" />} />
          <Input label="Disabled" defaultValue="Checkout resilience" disabled />
          {STATUS.map((status) => <Input key={status} label={cap(status)} defaultValue="Value" status={status} hint={`${cap(status)} message.`} />)}
          <Select label="Select" defaultValue="eu" options={[{ value: 'eu', label: 'Europe' }, { value: 'us', label: 'United States' }]} />
          <InputNumber label="Number" defaultValue={12} />
          <InputDate label="Date" defaultValue="2026-09-18" />
          <InputTime label="Time" defaultValue="09:30" />
          <Input label="Multiline" multiline rows={2} defaultValue="Login, wait 30 min, then expect a 401." />
        </div>
      </Group>

      <Group title="Slider">
        <div className={styles.catalogFields}>
          {(['neutral', 'brand'] as const).map((tone) => <Slider key={tone} label={cap(tone)} tone={tone} defaultValue={40} />)}
          <Slider label="Brand range" tone="brand" defaultValue={[20, 70]} />
        </div>
      </Group>

      <Group title="Progress">
        <div className={styles.catalogFields}>
          {TONES.map((tone) => <Progress key={tone} tone={tone} value={68} label={cap(tone)} />)}
          {/* Without a value, Progress plays its indeterminate loading animation. */}
          {(['neutral', 'brand'] as const).map((tone) => <Progress key={`${tone}-loading`} tone={tone} label={`${cap(tone)} loading`} />)}
        </div>
      </Group>

      <Group title="Loader">
        {(['neutral', 'brand'] as const).map((tone) => (
          <Row key={tone} label={cap(tone)}>
            {/* 16 is the default, the icon size. */}
            {[16, 24, 32].map((size) => <Loader key={size} size={size} tone={tone} />)}
          </Row>
        ))}
      </Group>

      <Group title="Tabs">
        {([['Primary', 'primary', undefined], ['Brand', 'primary', 'brand'], ['Secondary', 'secondary', undefined], ['Tertiary', 'tertiary', undefined]] as const).map(([label, priority, tone]) => (
          <Row key={label} label={label}>
            <Tabs label={`${label} tabs`} priority={priority} tone={tone} defaultValue="a" options={[{ value: 'a', label: 'Overview' }, { value: 'b', label: 'Runs' }, { value: 'c', label: 'Settings' }, { value: 'd', label: 'Disabled', disabled: true }]} />
          </Row>
        ))}
      </Group>

      <Group title="Steps">
        {(['neutral', 'brand'] as const).map((tone) => (
          <Steps key={tone} label={`${cap(tone)} steps`} tone={tone} defaultValue="b" options={[{ value: 'a', label: 'Build', hint: 'Done', state: 'completed' }, { value: 'b', label: 'Explore', hint: 'Running', state: 'incomplete' }, { value: 'c', label: 'Report', hint: 'Not started', state: 'incomplete' }]} />
        ))}
      </Group>

      <Group title="Menu">
        <div className={styles.catalogRow}>
          <MenuSample />
        </div>
      </Group>

      <Group title="Banner">
        {/* The tone is the row label, so every message, and its action, lines up. */}
        {TONES.map((tone) => (
          <Row key={tone} label={cap(tone)}>
            <Banner className={styles.fill} tone={tone} message="Changes apply to new runs."
              actions={<Button size="small" priority="primary" tone={tone}>Review</Button>} />
          </Row>
        ))}
      </Group>

      <Group title="Card">
        <div className={styles.catalogFields}>
          {(['neutral', 'brand'] as const).map((tone) => (
            <Card key={tone} header={`${cap(tone)} card`} subtitle="With an icon and a subtitle" tone={tone} icon="search-check"><Text>Card content sits on the card surface.</Text></Card>
          ))}
        </div>
      </Group>

      <Group title="Expander">
        <div className={styles.catalogFields}>
          {(['primary', 'secondary', 'tertiary'] as const).map((priority) => (
            <Expander key={priority} title={`${cap(priority)} expander`} priority={priority} defaultOpen><Text>Details shown when open.</Text></Expander>
          ))}
        </div>
      </Group>

      <Group title="Backgrounds and borders">
        <Scales />
      </Group>

      <Group title="Text contrast">
        <Contrast rev={rev} />
      </Group>
    </div>
  )
}
