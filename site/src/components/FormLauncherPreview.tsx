import { useState } from 'preact/hooks'
import { Box, Button, Checkbox, Dialog, Expander, Form, Input, InputAutocomplete, InputDate, InputTime, RadioGroup, Select, Slider, Switch, Text, Title, type SelectOption } from '@antadesign/anta'
import { useElements } from './useElements'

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

/**
 * Hydrated island for the Form docs: a test launcher in a Dialog with run
 * settings, sections, long hints, key and value rows that grow, and a footer
 * whose submit Button names the form.
 */
export default function FormLauncherPreview() {
  useElements()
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
