/**
 * The preview's "All components" view: each component in its tones,
 * priorities and states, so a theme can be checked piece by piece. Brand and
 * neutral come first in every row; the status tones follow. The Text
 * contrast group checks each tone's text. Menu items sit on a stand-in menu
 * surface; the other overlays (Dialog, Tooltip, Toaster) are left out: they
 * open over the page.
 */
import {
  Banner, Button, Card, Checkbox, Expander, Icon, Input, InputDate, InputNumber, InputTime, Loader, MenuItem, Progress,
  RadioGroup, Select, Slider, Steps, Switch, Tabs, Tag, Text, Title,
} from '@antadesign/anta'
import Contrast from './ThemeContrast.tsx'
import styles from './ThemeScreens.module.css'

const TONES = ['brand', 'neutral', 'info', 'success', 'warning', 'critical'] as const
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

/** `baseline` lines up text of different sizes on one baseline. */
function Row({ label, baseline, children }: { label?: string; baseline?: boolean; children: any }) {
  return (
    <div className={baseline ? `${styles.catalogRow} ${styles.baseline}` : styles.catalogRow}>
      {label && <span className={styles.stripLabel}>{label}</span>}
      {children}
    </div>
  )
}

/**
 * The background and border scales of every tone, one row each: `bg-1…5`
 * fills, then `border-1…5` as 1px frames on `bg-1`, as components draw them.
 * `bg-1` is neutral only, so the toned rows mark its cell with a dash.
 */
function Scales() {
  return (
    <div className={styles.scales}>
      <span />
      {LEVELS.map((level) => <span key={`b${level}`} className={styles.scaleHead}>bg-{level}</span>)}
      <span />
      {LEVELS.map((level) => <span key={`d${level}`} className={styles.scaleHead}>border-{level}</span>)}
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

/** Menu items on a stand-in for the menu's popover surface, so they read as an open menu. */
function MenuSample({ tone }: { tone: 'neutral' | 'brand' }) {
  return (
    <div className={styles.menuSurface} role="menu" aria-label={`${cap(tone)} menu`}>
      <MenuItem icon="book-open" label="Overview" hint="Project summary" tone={tone} />
      <MenuItem icon="chat" label="Comments" hint="3 unread" selected tone={tone} />
      <MenuItem icon="file" label="Files" kbd="⌘S" tone={tone} />
      <MenuItem icon="edit" label="Rename" disabled tone={tone} />
      <MenuItem icon="trash" label="Delete" tone="critical" />
    </div>
  )
}

/** `rev` changes whenever the theme does, so text contrast is measured again. */
export default function Catalog({ rev }: { rev: number }) {
  return (
    <div className={styles.catalog}>
      <Group title="Text">
        <Row label="Title" baseline>
          {([1, 2, 3, 4, 5, 6] as const).map((level) => <Title key={level} level={level}>Title {level}</Title>)}
        </Row>
        <Row label="Size" baseline>
          {(['large', 'medium', 'small'] as const).map((size) => <Text key={size} size={size}>{cap(size)}</Text>)}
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
        <Row label="With icons">
          <Button tone="brand" priority="primary" icon="plus">New run</Button>
          <Button priority="secondary" iconTrailing="arrow-right">Continue</Button>
          <Button priority="secondary" icon="settings" aria-label="Settings" />
          <Button tone="brand" priority="primary" loading>Saving</Button>
          <Button size="small" priority="secondary">Small</Button>
          <Button size="large" priority="secondary">Large</Button>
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
          <Input label="Disabled" defaultValue="Read only" disabled />
          {STATUS.map((status) => <Input key={status} label={cap(status)} defaultValue="Value" status={status} hint={`${cap(status)} message.`} />)}
          <Select label="Select" defaultValue="eu" options={[{ value: 'eu', label: 'Europe' }, { value: 'us', label: 'United States' }]} />
          <InputNumber label="Number" defaultValue={12} />
          <InputDate label="Date" defaultValue="2026-09-18" />
          <InputTime label="Time" defaultValue="09:30" />
          <Input label="Multiline" multiline rows={2} defaultValue="Login, wait 30 min, then expect a 401." />
        </div>
      </Group>

      <Group title="Slider, Progress, Loader">
        <div className={styles.catalogFields}>
          <Slider label="Brand" tone="brand" defaultValue={40} />
          <Slider label="Neutral" defaultValue={60} />
          <Slider label="Range" tone="brand" defaultValue={[20, 70]} />
          {TONES.map((tone) => <Progress key={tone} tone={tone} value={tone === 'neutral' ? 35 : 68} label={cap(tone)} />)}
        </div>
        <Row label="Loader"><Loader /><Loader tone="brand" /><Loader value={60} tone="brand" /></Row>
      </Group>

      <Group title="Tabs">
        {(['primary', 'secondary', 'tertiary'] as const).map((priority) => (
          <Row key={priority} label={cap(priority)}>
            <Tabs label={`${cap(priority)} tabs`} priority={priority} defaultValue="a" options={[{ value: 'a', label: 'Overview' }, { value: 'b', label: 'Runs' }, { value: 'c', label: 'Settings' }, { value: 'd', label: 'Disabled', disabled: true }]} />
          </Row>
        ))}
        <Row label="Brand">
          <Tabs label="Brand tabs" tone="brand" defaultValue="a" options={[{ value: 'a', label: 'Week' }, { value: 'b', label: 'Month' }, { value: 'c', label: 'Year' }]} />
        </Row>
      </Group>

      <Group title="Steps">
        <Steps label="Brand steps" tone="brand" defaultValue="b" options={[{ value: 'a', label: 'Source', state: 'completed' }, { value: 'b', label: 'Setup', state: 'incomplete' }, { value: 'c', label: 'Invite', state: 'incomplete' }]} />
        <Steps label="Neutral steps" defaultValue="b" options={[{ value: 'a', label: 'Build', hint: 'Done', state: 'completed' }, { value: 'b', label: 'Explore', hint: 'Running', state: 'incomplete' }, { value: 'c', label: 'Report', hint: 'Not started', state: 'incomplete' }]} />
      </Group>

      <Group title="Menu">
        <div className={styles.catalogRow}>
          <MenuSample tone="neutral" />
          <MenuSample tone="brand" />
        </div>
      </Group>

      <Group title="Banner">
        {TONES.map((tone) => <Banner key={tone} tone={tone} message={`${cap(tone)}: changes apply to new runs.`} />)}
      </Group>

      <Group title="Card and Expander">
        <div className={styles.catalogFields}>
          <Card header="Neutral card" subtitle="With a subtitle"><Text>Card content sits on the card surface.</Text></Card>
          <Card header="Brand card" subtitle="With an icon" tone="brand" icon="search-check"><Text>Toned cards tint their surface.</Text></Card>
          {(['primary', 'secondary', 'tertiary'] as const).map((priority) => (
            <Expander key={priority} title={`${cap(priority)} expander`} priority={priority} defaultOpen={priority === 'secondary'}><Text>Details shown when open.</Text></Expander>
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
