# Form

`Form` renders a native `<form>` and aligns field labels. The layout follows the width available to the form.

## Label and field

In the wide example, **Config image** sits beside the input. In the narrow one, it moves above it.

**Up to 500px**

**Up to 280px**

```tsx
<Form>
  <Input name="image" label="Config image" multiline rows={2} hint="An image with the orchestration and config files for your software." />
  <Input name="hours" label="Max compute hours" defaultValue="16" hint="Compute hours for the run, setup included." />
  <Checkbox name="setup" label="Setup mode" />
  <Button type="submit" priority="primary" label="Launch the setup run" />
</Form>
```

Place fields directly inside `Form` to align them. An `Input`, `InputTime`, or `RadioGroup` can share a label column. Checkboxes, switches, sliders, and buttons line up with the controls. Fields inside a `<fieldset>` or `<div>` keep their own layout.

For a group of radio buttons, give the group a label such as **Session duration**.

```tsx
<Form>
  <RadioGroup
    name="duration"
    label="Session duration"
    defaultValue="short"
    options={[
      { value: 'short', label: 'Short: 1 hour, up to 48 compute hours' },
      { value: 'medium', label: 'Medium: 3 hours, up to 144 compute hours' },
      { value: 'long', label: 'Long: 6 hours, up to 288 compute hours' },
    ]}
  />
  <Input name="description" label="Session description" multiline rows={2} hint="Helps you find this session later." />
  <Input name="email" type="email" label="Notify by email (optional)" placeholder="your.email@domain.com" />
  <Button type="submit" priority="primary" label="Start debugging session" />
</Form>
```

## Label width

Use `labelWidth` to give short labels like **Key** and **Value** a narrower column. Set it to `'100%'` to stack separate field labels at every width. `fieldMin` sets how narrow an input can get beside its label before the label moves above it.

**72px label column**

**100% label column**

```tsx
<>
  <Form labelWidth={72}>
    <Input name="key" label="Key" defaultValue="plugin_version" />
    <Input name="value" label="Value" defaultValue="0.0.9" />
  </Form>

  <Form labelWidth="100%">
    <Input name="key" label="Key" defaultValue="plugin_version" />
    <Input name="value" label="Value" defaultValue="0.0.9" />
  </Form>
</>
```

## Columns

Use `columns={2}` to put two fields on a row when there's room. The form drops to one column when two columns of `fieldMin` and the gap between them no longer fit.

**Up to 720px**

**Up to 360px**

```tsx
<Form columns={2} labelWidth="100%">
  <Input name="hours" label="Max compute hours" defaultValue="16" hint="Compute hours for the run, setup included." />
  <Input name="recipient" type="email" label="Report recipient (optional)" placeholder="your.email@domain.com" />
  <Input name="source" label="Source" defaultValue="main" />
  <Input name="description" label="Description (optional)" />
  <Button type="submit" priority="primary" label="Launch the run" />
</Form>
```

If a hint makes its row taller, all the fields in the following row move down together.

## Actions

To put buttons on one row, put a `Box` with `display="flex"` directly inside `Form`, with the submit `Button` directly inside the `Box`. `Form` lines the row up with the first column of controls. On a long form, use `position: sticky` in your own CSS to keep the row in view while the fields scroll.

```tsx
<div style={{ blockSize: '220px', overflow: 'auto', overscrollBehavior: 'none', paddingInlineEnd: '16px' }}>
  <Form>
    <Input name="image" label="Config image" multiline rows={2} />
    <Input name="hours" label="Max compute hours" defaultValue="16" />
    <Input name="source" label="Source" defaultValue="main" />
    <Input name="description" label="Description (optional)" multiline rows={2} />
    <Input name="recipient" type="email" label="Report recipient (optional)" />
    <Box display="flex" gap={8} className="sticky-actions">
      <Button type="submit" priority="primary" label="Launch the run" />
      <Button type="reset" label="Reset" />
    </Box>
  </Form>
</div>
```

```css
/* The class is only for the demo. The row sticks to the bottom of the nearest
   scrolling ancestor. */
.sticky-actions {
  position: sticky;
  inset-block-end: 0;
  padding-block: 12px;
  /* Opaque, so the fields scroll under the row. Match the surface behind the form. */
  background: var(--bg-1);
  border-block-start: 1px solid var(--border-4);
}
```

Scroll through the setup fields. The buttons stay at the bottom of the scroll area, and the fields pass under them.

## Submit hotkey

`Form` has no submit hotkey of its own. To submit with Ctrl+Enter or Cmd+Enter, handle `onKeyDown` on the form and click its submit `Button`.

```tsx
import { useState } from 'preact/hooks'
import { Box, Button, Form, Input, Text } from '@antadesign/anta'

export default function Demo() {
  const [saved, setSaved] = useState(0)
  const save = (event: SubmitEvent) => {
    event.preventDefault()
    setSaved(count => count + 1)
  }

  const submitOnModEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return
    // A focused Button, radio, or InputDate has already used Enter. Skip a
    // held key and an IME composition too.
    if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229) return
    // An open Select menu sits inside the form, and its search field is an Input.
    if ((event.target as Element).closest('a-menu')) return
    const form = event.currentTarget as HTMLFormElement
    const submit = form.querySelector<HTMLElement>('a-button[type="submit"]:not([form])')
      ?? (form.id ? document.querySelector<HTMLElement>(`a-button[type="submit"][form="${form.id}"]`) : null)
    if (!submit) return
    event.preventDefault()
    // Click it. The Button validates and submits as a pointer click does, and
    // does nothing while it is disabled or loading.
    submit.click()
  }

  return (
    <>
      <Form onKeyDown={submitOnModEnter} onSubmit={save}>
        <Input name="name" label="Name" defaultValue="ci-runner" />
        <Input name="notes" label="Notes (optional)" multiline rows={2} />
        <Box display="flex" gap={8}>
          <Button type="submit" priority="primary" label="Save" />
          <Button type="reset" label="Reset" />
        </Box>
      </Form>
      {saved > 0 && <Text>Saved {saved} {saved === 1 ? 'time' : 'times'}.</Text>}
    </>
  )
}
```

In **Notes**, press Enter to start a new line. Press Ctrl+Enter or Cmd+Enter to save.

Before you add the hotkey to another form, check what Enter does in each of its fields. These controls use the key themselves, with or without the modifier, and the handler leaves it to them:

- A focused `Button` takes the key. Move focus to **Reset** and press Ctrl+Enter: the form resets and nothing is saved.
- In a `RadioGroup`, Enter selects the focused option.
- An `InputDate` commits the date being typed. An `InputAutocomplete` with a suggestion highlighted takes the suggestion.
- An open `Select` menu keeps its keys. Without the `a-menu` check, the hotkey would submit from its search field.

The handler clicks the first submit `Button` inside the form, or the first one outside it that names the form by `id`. It doesn't read `priority`. In a form with both a Save draft and a Publish button, choose which one the hotkey activates. With no submit `Button`, the handler leaves the key alone.

The hotkey submits before a focused text field fires `change`, which follows when the field loses focus. Read the values from the form in `onSubmit`.

## Submit button outside the form

To submit from a `Dialog` footer, give the form an `id` and pass the same value to the submit `Button`'s `form` prop. `Button` looks the form up by that `id` in the document and collects its values from there. It can't reach a form inside a shadow root. For that form, use a native submit button inside it.

```tsx
import { useState } from 'preact/hooks'
import { Button, Dialog, Form, Input, Select, Text, Title } from '@antadesign/anta'

export default function Demo() {
  const [open, setOpen] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const createKey = (event: SubmitEvent) => {
    event.preventDefault()
    setCreated(String(new FormData(event.currentTarget as HTMLFormElement).get('name')))
    setOpen(false)
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>Create API key</Button>
      {created && <Text>Created {created}.</Text>}
      <Dialog
        open={open}
        onStateChange={(_e, { next }) => setOpen(next)}
        header={<Title level={4}>Create API key</Title>}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="create-key" priority="primary">Create key</Button>
          </>
        }
      >
        <Form id="create-key" onSubmit={createKey}>
          <Input name="name" label="Name" required placeholder="key_xxxxxxxx" hint="Change it to something recognizable, like where the key is used." />
          <Select
            name="expiration"
            label="Expiration"
            defaultValue="1y"
            options={[
              { value: '30d', label: '30 days' },
              { value: '90d', label: '90 days' },
              { value: '1y', label: '1 year' },
            ]}
          />
        </Form>
      </Dialog>
    </>
  )
}
```

Open **Create API key**, leave **Name** empty, and select **Create key**. The required field keeps the dialog open until you enter a name and submit.

## Composed example

The test launcher groups run settings into sections. Under **Custom attributes**, entering a key adds another row, and each attribute needs both a key and a value. Select **Setup mode** and **Faults** is disabled. Its selected values are left out when you submit the form.

Each section is an `Expander`. Fields inside a section keep their own stacked layout, so `labelWidth="100%"` stacks the fields outside the sections the same way. The footer's submit `Button` names the form by `id`.

The form uses `Input`, `Select`, `Slider`, `RadioGroup`, `InputDate`, `InputTime`, `InputAutocomplete`, `Checkbox`, and `Switch`. Give each one a `name` to submit its value. A disabled field, an unchecked `Checkbox` or `Switch`, and a multiple `Select` with nothing selected add no entry to the form's data.

```tsx
import { useState } from 'preact/hooks'
import { Box, Button, Checkbox, Dialog, Expander, Form, Input, InputAutocomplete, InputDate, InputTime, RadioGroup, Select, Slider, Switch, Text, Title, type SelectOption } from '@antadesign/anta'

const TIERS: SelectOption[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'fast', label: 'Fast' },
]

const FAULTS: SelectOption[] = [
  { value: 'network', label: 'Network', hint: 'Slow, lossy, and partitioned links' },
  { value: 'pause', label: 'Pause', hint: 'Paused threads and containers' },
  { value: 'kill', label: 'Kill', hint: 'Stopped and restarted containers' },
  { value: 'clock', label: 'Clock', hint: 'Jumps and drift in system time' },
]

const REPORTS = [
  { value: 'full', label: 'Full report' },
  { value: 'summary', label: 'Summary' },
  { value: 'none', label: 'No report' },
]

const TEAMS = ['platform', 'storage', 'networking']

type AttributeField = 'key' | 'value'

const section = { display: 'grid', gap: '16px', paddingBlock: '8px 12px' } as const
const attributeRow = { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 28px', alignItems: 'start' } as const

export default function Demo() {
  const [open, setOpen] = useState(false)
  const [launched, setLaunched] = useState<string | null>(null)
  const [attributes, setAttributes] = useState([0])
  const [attributesOpen, setAttributesOpen] = useState(true)
  const [error, setError] = useState<{ id: number; field: AttributeField } | null>(null)
  const [setup, setSetup] = useState(false)
  const [emailReport, setEmailReport] = useState(false)

  const last = attributes[attributes.length - 1]
  const editAttribute = (id: number) => {
    if (error?.id === id) setError(null)
    // Decided from the latest rows, so two edits before the next render add one row.
    setAttributes(rows => rows[rows.length - 1] === id ? [...rows, id + 1] : rows)
  }

  const launch = (event: SubmitEvent) => {
    event.preventDefault()
    const form = event.currentTarget as HTMLFormElement
    const data = new FormData(form)
    const keys = data.getAll('attribute-key').map(key => String(key).trim())
    const values = data.getAll('attribute-value').map(value => String(value).trim())
    const incomplete = keys.findIndex((key, index) => Boolean(key) !== Boolean(values[index]))
    if (incomplete !== -1) {
      const field = keys[incomplete] ? 'value' : 'key'
      setError({ id: attributes[incomplete], field })
      setAttributesOpen(true)
      const input = form.querySelectorAll<HTMLElement>(`a-input[name="attribute-${field}"]`)[incomplete]
      // Wait a frame so a section that was closed has reopened.
      requestAnimationFrame(() => input?.focus())
      return
    }
    setError(null)
    const faults = data.getAll('faults')
    const count = keys.filter(Boolean).length
    setLaunched(`Launched ${data.get('image')} for ${data.get('duration')} minutes on ${data.get('workers')} workers with ${faults.length ? faults.join(', ') : 'no'} faults and ${count} ${count === 1 ? 'attribute' : 'attributes'}. Setup mode is ${setup ? 'on' : 'off'}.`)
    setOpen(false)
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>Launch a test run</Button>
      {launched && <Text>{launched}</Text>}
      <Dialog
        open={open}
        onStateChange={(_e, { next }) => setOpen(next)}
        header={<Title level={4}>New test run</Title>}
        footer={
          <>
            <Checkbox label="Setup mode" checked={setup} onStateChange={(_e, { next }) => setSetup(next === true)} style={{ marginInlineEnd: 'auto' }} />
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="launch-test" priority="primary">Launch the test run</Button>
          </>
        }
      >
        <Form id="launch-test" labelWidth="100%" onSubmit={launch}>
          <Input name="image" label="Config image" required placeholder="<repository>/<image name>:<tag>" hint="An image with the orchestration and config files for your software." />
          <Select name="tier" label="Performance tier" defaultValue="fast" options={TIERS} hint="A faster tier explores more states in the same time and uses more compute." />
          <Select name="faults" label="Faults" selection="multiple" disabled={setup} defaultValue={['network', 'pause']} options={FAULTS} hint="The faults the run adds on its own. Faults your tests configure always run as well." />
          <Input name="duration" type="number" min={1} label="Duration" defaultValue="15" hint="The longest the run explores, in minutes." />
          <Slider name="workers" label="Parallel workers" min={1} max={16} defaultValue={4} />
          <RadioGroup name="report" label="Report" orientation="horizontal" defaultValue="full" options={REPORTS} />

          <Expander title="Schedule" priority="tertiary" outdent indicatorPlacement="end">
            <Box style={section}>
              <InputDate name="start-date" label="Start date" hint="Leave the date empty to start now." />
              <InputTime name="start-time" label="Start time" defaultValue="09:00" />
            </Box>
          </Expander>

          <Expander title="Advanced parameters" priority="tertiary" outdent indicatorPlacement="end">
            <Box style={section}>
              <Input name="filter" label="Filter logs matching" multiline rows={2} hint="A pattern for log lines to leave out of your software's output during the run. Matching lines are kept and can be read again when you debug a finding. Prefer a simple substring over a full regular expression." />
              <Input name="exclusions" label="Fault exclusions" hint="Containers to keep out of faults: one regular expression, matched anywhere in the container name unless anchored. Use | for several names and anchor each one, for example ^db-1$|^cache$." />
              <Input name="source" label="Source" hint="A label for this run in your findings history." />
              <Input name="description" label="Description" multiline rows={2} />
              <Checkbox name="hidden" label="Hide from findings history" />
            </Box>
          </Expander>

          <Expander title="Custom attributes" priority="tertiary" outdent indicatorPlacement="end" open={attributesOpen} onStateChange={(_, { next }) => setAttributesOpen(next)}>
            <Box style={section}>
              <InputAutocomplete name="team" label="Team" suggestions={TEAMS} hint="Choose a team from previous runs or enter a new one." />
              <Box display="grid" gap={8}>
                <Text>Each attribute needs a key and a value. Leave both empty to skip the row.</Text>
                <Box display="grid" gap={8} style={attributeRow}>
                  <Text style={{ fontWeight: 500 }}>Key</Text>
                  <Text style={{ fontWeight: 500 }}>Value</Text>
                </Box>
                {attributes.map((id, index) => (
                  <Box key={id} display="grid" gap={8} style={attributeRow}>
                    <Input name="attribute-key" aria-label={`Key ${index + 1}`} placeholder="key" status={error?.id === id && error.field === 'key' ? 'critical' : undefined} hint={error?.id === id && error.field === 'key' ? 'Key is required' : undefined} onInput={() => editAttribute(id)} />
                    <Input name="attribute-value" aria-label={`Value ${index + 1}`} placeholder="value" status={error?.id === id && error.field === 'value' ? 'critical' : undefined} hint={error?.id === id && error.field === 'value' ? 'Value is required' : undefined} onInput={() => editAttribute(id)} />
                    {id !== last && <Button icon="x" priority="tertiary" aria-label={`Remove attribute ${index + 1}`} onClick={() => setAttributes(rows => rows.filter(row => row !== id))} />}
                  </Box>
                ))}
              </Box>
            </Box>
          </Expander>

          <Expander title="Report recipients" priority="tertiary" outdent indicatorPlacement="end">
            <Box style={section}>
              <Switch name="email-report" label="Email the report" checked={emailReport} onStateChange={(_e, { next }) => setEmailReport(next)} />
              <Input name="recipient" type="email" label="Email" disabled={!emailReport} placeholder="your.email@domain.com" hint="The address the report goes to when the run finishes." />
            </Box>
          </Expander>
        </Form>
      </Dialog>
    </>
  )
}
```

Open **Launch a test run** and enter a config image. Under **Custom attributes**, type `team` in **Key**, leave **Value** empty, and select **Launch the test run**. The dialog stays open and shows **Value is required**. Enter a value or clear the key, select **Setup mode**, and launch again. The launch message reports no faults.

## Field errors

`Form` adds no validation of its own. To show an error from your own check, set `status="critical"` on the field and put the message in its `hint`. `Input` exposes the hint as the field's accessible description.

```tsx
import { useState } from 'preact/hooks'
import { Box, Button, Form, Input, Text } from '@antadesign/anta'

type RowErrors = { key?: string; value?: string }

const columns = { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 28px', alignItems: 'start' } as const

export default function Demo() {
  const [rows, setRows] = useState([0])
  const [errors, setErrors] = useState<Record<number, RowErrors>>({})
  const [saved, setSaved] = useState<string | null>(null)

  const last = rows[rows.length - 1]
  const edit = (id: number) => {
    // Either field can fix the pair, so an edit clears the row's errors until the next save.
    if (errors[id]) setErrors(previous => ({ ...previous, [id]: {} }))
    // Decided from the latest rows, so two edits before the next render add one row.
    setRows(previous => previous[previous.length - 1] === id ? [...previous, id + 1] : previous)
  }
  const remove = (id: number) => setRows(previous => previous.filter(row => row !== id))

  const save = (event: SubmitEvent) => {
    event.preventDefault()
    const form = event.currentTarget as HTMLFormElement
    const data = new FormData(form)
    const keys = data.getAll('key').map(String)
    const values = data.getAll('value').map(String)
    const found: Record<number, RowErrors> = {}
    let firstInvalid: { name: keyof RowErrors, index: number } | undefined
    rows.forEach((id, index) => {
      const key = keys[index].trim(), value = values[index].trim()
      if (key && !value) found[id] = { value: 'Value is required' }
      if (value && !key) found[id] = { key: 'Key is required' }
      if (found[id] && !firstInvalid) firstInvalid = { name: found[id].key ? 'key' : 'value', index }
    })
    setErrors(found)
    if (firstInvalid) {
      setSaved(null)
      form.querySelectorAll<HTMLElement>(`a-input[name="${firstInvalid.name}"]`)[firstInvalid.index].focus()
      return
    }
    const count = keys.filter(key => key.trim()).length
    setSaved(`Saved ${count} ${count === 1 ? 'attribute' : 'attributes'}.`)
  }

  return (
    <Box display="grid" gap={12} style={{ inlineSize: '520px', maxInlineSize: '100%' }}>
      <Form labelWidth="100%" onSubmit={save}>
        <Box display="grid" gap={8}>
          <Box display="grid" gap={8} style={columns}>
            <Text style={{ fontWeight: 500 }}>Key</Text>
            <Text style={{ fontWeight: 500 }}>Value</Text>
          </Box>
          {rows.map((id, index) => (
            <Box key={id} display="grid" gap={8} style={columns}>
              <Input name="key" aria-label={`Key ${index + 1}`} placeholder="key" status={errors[id]?.key ? 'critical' : undefined} hint={errors[id]?.key} onInput={() => edit(id)} />
              <Input name="value" aria-label={`Value ${index + 1}`} placeholder="value" status={errors[id]?.value ? 'critical' : undefined} hint={errors[id]?.value} onInput={() => edit(id)} />
              {id !== last && <Button icon="x" priority="tertiary" aria-label={`Remove attribute ${index + 1}`} onClick={() => remove(id)} />}
            </Box>
          ))}
        </Box>
        <Button type="submit" priority="primary" label="Save attributes" />
      </Form>
      {saved && <Text>{saved}</Text>}
    </Box>
  )
}
```

Type `team` in **Key**, leave **Value** empty, and select **Save attributes**. Focus moves to **Value**, which shows **Value is required**. Enter `platform` and save again to see **Saved 1 attribute.** A row with both fields empty is skipped. The rows below move down while the message shows.

## Component props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `action?` | string | — | Native `action` attribute: the URL the form submits to. |
| `autoComplete?` | 'on' \| 'off' | — | Native `autocomplete` attribute. A field can set its own. |
| `columns?` | number | 1 | Maximum number of columns. The form uses fewer when a column would be narrower than `fieldMin`. |
| `dir?` | 'ltr' \| 'rtl' \| 'auto' | — | Native `dir` attribute. The layout follows it. |
| `encType?` | string | — | Native `enctype` attribute. |
| `fieldMin?` | number \| string | 200 | Sets the target minimum width for a control beside its label and for each grid column. A single column can shrink to fit its container. Use a number for pixels or a CSS length. |
| `labelWidth?` | number \| string | 140 | Width of the label column. Use a number for pixels or a CSS length or percentage. Use `'100%'` to stack the labels of `Input`, `InputTime`, and `RadioGroup`. |
| `lang?` | string | — | Native `lang` attribute. |
| `method?` | 'get' \| 'post' \| 'dialog' | — | Native `method` attribute. |
| `name?` | string | — | Native `name` attribute. |
| `noValidate?` | boolean | — | Native `novalidate` attribute. Skips the browser's validation on submit. |
| `target?` | string | — | Native `target` attribute. |

## Native HTML

`Form` renders a native `<form data-anta>` and no custom element. Outside JSX, add `data-anta` to a `<form>` and import `@antadesign/anta/elements/a-form` for the same layout. The `a-input` and `a-button` below also need `@antadesign/anta/elements`. The form keeps its own attributes, its validation, and its `submit` event.

```html
<form data-anta>
  <a-input name="name"><span slot="label">Name</span></a-input>
  <a-button role="button" tabindex="0" type="submit" priority="primary">
    <a-button-label>Create key</a-button-label>
  </a-button>
</form>
```

## Styling

To share a layout across forms, set the CSS variables on a common ancestor. `--form-label-width` and `--form-label-gap` default to `140px` and `12px`. `--form-field-min` defaults to `200px`, and `--form-columns` defaults to `1`. Use `row-gap` to change the space between rows. The default column gap is `24px`.

```css
/* The class is only for the demo. Put the variables on any ancestor of the forms. */
.compact-forms { --form-label-width: 56px; --form-label-gap: 8px; }
.compact-forms form { row-gap: 8px; }
```
