import { useState } from 'preact/hooks'
import { FieldArray, Formik, getIn, type FormikErrors, type FormikProps } from 'formik'
import { Box, Button, Checkbox, Form, Input, InputAutocomplete, InputDate, InputTime, RadioGroup, Select, Slider, Switch, Text, type SelectOption } from '@antadesign/anta'
import { useElements } from './useElements'

const TIERS: SelectOption[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'fast', label: 'Fast' },
]

const FAULTS: SelectOption[] = [
  { value: 'network', label: 'Network' },
  { value: 'pause', label: 'Pause' },
  { value: 'kill', label: 'Kill' },
  { value: 'clock', label: 'Clock' },
]

const REPORTS = [
  { value: 'full', label: 'Full report' },
  { value: 'summary', label: 'Summary' },
  { value: 'none', label: 'No report' },
]

const TEAMS = ['platform', 'storage', 'networking']

type Run = {
  image: string
  tier: string
  faults: string[]
  duration: string
  workers: number
  report: string
  startDate: string
  startTime: string
  team: string
  hidden: boolean
  emailReport: boolean
  recipient: string
  attributes: { key: string; value: string }[]
}

const DEFAULTS: Run = {
  image: '', tier: 'fast', faults: ['network', 'pause'], duration: '15', workers: 4, report: 'full',
  startDate: '', startTime: '09:00', team: '', hidden: false, emailReport: false, recipient: '',
  attributes: [{ key: '', value: '' }],
}

const ROW = { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 28px', alignItems: 'start' } as const
const OUTPUT = { margin: 0, padding: '12px', overflow: 'auto', background: 'var(--bg-2)', font: '13px/1.5 var(--monospace)' } as const

/** Stands in for the server. It refuses an image whose name contains "missing". */
const launch = (run: Run) => new Promise<string | null>(resolve => {
  setTimeout(() => resolve(run.image.includes('missing') ? 'No image with that name was found' : null), 600)
})

/** One function checks the whole run. Formik calls it on every change, blur, and submit. */
function validate(run: Run) {
  const errors: FormikErrors<Run> = {}
  if (!run.image) errors.image = 'Enter a config image'
  if (!(Number(run.duration) >= 1)) errors.duration = 'Enter at least 1 minute'
  if (run.emailReport && !run.recipient) errors.recipient = 'Enter an email address'
  const rows = run.attributes.map(row => (row.key && !row.value ? { value: 'Value is required' } : undefined))
  if (rows.some(Boolean)) errors.attributes = rows as FormikErrors<Run>['attributes']
  return errors
}

/** Props that connect Anta's fields to one Formik form. */
function connect(formik: FormikProps<Run>) {
  const set = (name: string) => (value: unknown) => { formik.setFieldValue(name, value) }
  const blur = (name: string) => () => { formik.setFieldTouched(name) }
  return {
    // Input, InputTime, and Slider report (event, { value }).
    typed: (name: string) => ({ name, value: getIn(formik.values, name), onValueChange: (_event: unknown, attrs: { value: unknown }) => set(name)(attrs.value), onBlur: blur(name) }),
    // Select, InputDate, and InputAutocomplete report the value itself.
    picked: (name: string) => ({ name, value: getIn(formik.values, name), onValueChange: set(name), onBlur: blur(name) }),
    // Checkbox and Switch ask before they change. The form answers by storing the next state.
    toggled: (name: string) => ({ name, checked: getIn(formik.values, name), onStateChange: (_event: unknown, detail: { next: unknown }) => set(name)(detail.next === true), onBlur: blur(name) }),
    // A critical status shows Formik's message in place of the hint, once the field was visited.
    feedback: (name: string, hint?: string) => getIn(formik.touched, name) && typeof getIn(formik.errors, name) === 'string' ? { status: 'critical' as const, hint: getIn(formik.errors, name) as string } : { hint },
  }
}

/**
 * Hydrated island for the Formik lab: a test launcher whose values,
 * validation, repeated rows, and submission belong to Formik.
 */
export default function LabFormik() {
  useElements()
  const [launched, setLaunched] = useState<Run | null>(null)

  return (
    <Box display="grid" gap={16} style={{ inlineSize: 'min(100%, 560px)' }}>
      <Formik
        initialValues={DEFAULTS}
        validate={validate}
        onSubmit={async (run, { setFieldError }) => {
          setLaunched(null)
          const refused = await launch(run)
          if (refused) setFieldError('image', refused)
          else setLaunched(run)
        }}
        onReset={() => setLaunched(null)}
      >
        {formik => {
          const { typed, picked, toggled, feedback } = connect(formik)
          return (
            <Form noValidate labelWidth="100%" onSubmit={formik.handleSubmit} onReset={formik.handleReset}>
              <Input label="Config image" placeholder="<repository>/<image name>:<tag>" {...typed('image')} {...feedback('image', 'An image with the orchestration and config files for your software.')} />
              <Select label="Performance tier" options={TIERS} {...picked('tier')} />
              <Select label="Faults" selection="multiple" options={FAULTS} {...picked('faults')} />
              <Input label="Duration" type="number" {...typed('duration')} {...feedback('duration', 'The longest the run explores, in minutes.')} />
              <Slider label="Parallel workers" min={1} max={16} {...typed('workers')} />
              <RadioGroup label="Report" orientation="horizontal" options={REPORTS} name="report" value={formik.values.report} onStateChange={(_event, { next }) => { if (next !== null) formik.setFieldValue('report', next) }} onBlur={() => { formik.setFieldTouched('report') }} />
              <InputDate label="Start date" hint="Leave the date empty to start now." {...picked('startDate')} />
              <InputTime label="Start time" {...typed('startTime')} />
              <InputAutocomplete label="Team" suggestions={TEAMS} {...picked('team')} />

              <FieldArray name="attributes">
                {({ push, remove }) => (
                  <Box display="grid" gap={8}>
                    <Text>Custom attributes. A key needs a value.</Text>
                    {formik.values.attributes.map((_row, index) => (
                      <Box key={index} display="grid" gap={8} style={ROW}>
                        <Input aria-label={`Key ${index + 1}`} placeholder="key" {...typed(`attributes.${index}.key`)} />
                        <Input aria-label={`Value ${index + 1}`} placeholder="value" {...typed(`attributes.${index}.value`)} {...feedback(`attributes.${index}.value`)} />
                        {formik.values.attributes.length > 1 && <Button icon="x" priority="tertiary" aria-label={`Remove attribute ${index + 1}`} onClick={() => remove(index)} />}
                      </Box>
                    ))}
                    <Box display="flex">
                      <Button icon="plus" onClick={() => push({ key: '', value: '' })}>Add an attribute</Button>
                    </Box>
                  </Box>
                )}
              </FieldArray>

              <Checkbox label="Hide from findings history" {...toggled('hidden')} />
              <Switch label="Email the report" {...toggled('emailReport')} />
              <Input label="Email" type="email" disabled={!formik.values.emailReport} placeholder="your.email@domain.com" {...typed('recipient')} {...feedback('recipient', 'The address the report goes to when the run finishes.')} />

              <Box display="flex" gap={8}>
                <Button type="submit" priority="primary" loading={formik.isSubmitting}>Launch the test run</Button>
                <Button type="reset">Reset</Button>
              </Box>
            </Form>
          )
        }}
      </Formik>
      {launched && (
        <Box display="grid" gap={8}>
          <Text>Formik passed these values to the submit handler.</Text>
          <pre style={OUTPUT}>{JSON.stringify(launched, null, 2)}</pre>
        </Box>
      )}
    </Box>
  )
}
