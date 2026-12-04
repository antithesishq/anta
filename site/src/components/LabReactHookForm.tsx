import { useState } from 'preact/hooks'
import { Controller, useFieldArray, useForm, useWatch, type ControllerFieldState, type ControllerRenderProps } from 'react-hook-form'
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

type Field = ControllerRenderProps<Run, any>

// Input, InputTime, and Slider report (event, { value }).
const typed = (field: Field) => ({ name: field.name, value: field.value, onValueChange: (_event: unknown, attrs: { value: unknown }) => field.onChange(attrs.value), onBlur: field.onBlur })
// Select, InputDate, and InputAutocomplete report the value itself.
const picked = (field: Field) => ({ name: field.name, value: field.value, onValueChange: (value: unknown) => field.onChange(value), onBlur: field.onBlur })
// Checkbox and Switch ask before they change. The form answers by storing the next state.
const toggled = (field: Field) => ({ name: field.name, checked: field.value, onStateChange: (_event: unknown, detail: { next: unknown }) => field.onChange(detail.next === true), onBlur: field.onBlur })
// A critical status shows the library's message in place of the hint.
const feedback = (state: ControllerFieldState, hint?: string) => state.error ? { status: 'critical' as const, hint: state.error.message } : { hint }

/**
 * Hydrated island for the React Hook Form lab: a test launcher whose values,
 * validation, repeated rows, and submission belong to React Hook Form.
 */
export default function LabReactHookForm() {
  useElements()
  const { control, handleSubmit, reset, setError, formState: { isSubmitting } } = useForm<Run>({ defaultValues: DEFAULTS })
  const attributes = useFieldArray({ control, name: 'attributes' })
  const emailReport = useWatch({ control, name: 'emailReport' })
  const [launched, setLaunched] = useState<Run | null>(null)

  const submit = handleSubmit(async run => {
    setLaunched(null)
    const refused = await launch(run)
    if (refused) setError('image', { type: 'server', message: refused })
    else setLaunched(run)
  })

  return (
    <Box display="grid" gap={16} style={{ inlineSize: 'min(100%, 560px)' }}>
      <Form
        noValidate
        labelWidth="100%"
        onSubmit={submit}
        onReset={(event: Event) => { event.preventDefault(); reset(); setLaunched(null) }}
      >
        <Controller name="image" control={control} rules={{ required: 'Enter a config image' }} render={({ field, fieldState }) => (
          <Input label="Config image" placeholder="<repository>/<image name>:<tag>" {...typed(field)} {...feedback(fieldState, 'An image with the orchestration and config files for your software.')} />
        )} />
        <Controller name="tier" control={control} render={({ field }) => (
          <Select label="Performance tier" options={TIERS} {...picked(field)} />
        )} />
        <Controller name="faults" control={control} render={({ field }) => (
          <Select label="Faults" selection="multiple" options={FAULTS} {...picked(field)} />
        )} />
        <Controller name="duration" control={control} rules={{ validate: value => Number(value) >= 1 || 'Enter at least 1 minute' }} render={({ field, fieldState }) => (
          <Input label="Duration" type="number" {...typed(field)} {...feedback(fieldState, 'The longest the run explores, in minutes.')} />
        )} />
        <Controller name="workers" control={control} render={({ field }) => (
          <Slider label="Parallel workers" min={1} max={16} {...typed(field)} />
        )} />
        <Controller name="report" control={control} render={({ field }) => (
          <RadioGroup label="Report" orientation="horizontal" options={REPORTS} name={field.name} value={field.value} onStateChange={(_event, { next }) => { if (next !== null) field.onChange(next) }} onBlur={field.onBlur} />
        )} />
        <Controller name="startDate" control={control} render={({ field }) => (
          <InputDate label="Start date" hint="Leave the date empty to start now." {...picked(field)} />
        )} />
        <Controller name="startTime" control={control} render={({ field }) => (
          <InputTime label="Start time" {...typed(field)} />
        )} />
        <Controller name="team" control={control} render={({ field }) => (
          <InputAutocomplete label="Team" suggestions={TEAMS} {...picked(field)} />
        )} />

        <Box display="grid" gap={8}>
          <Text>Custom attributes. A key needs a value.</Text>
          {attributes.fields.map((row, index) => (
            <Box key={row.id} display="grid" gap={8} style={ROW}>
              <Controller name={`attributes.${index}.key`} control={control} render={({ field }) => (
                <Input aria-label={`Key ${index + 1}`} placeholder="key" {...typed(field)} />
              )} />
              <Controller name={`attributes.${index}.value`} control={control} rules={{ validate: (value, run) => !run.attributes[index]?.key || Boolean(value) || 'Value is required' }} render={({ field, fieldState }) => (
                <Input aria-label={`Value ${index + 1}`} placeholder="value" {...typed(field)} {...feedback(fieldState)} />
              )} />
              {attributes.fields.length > 1 && <Button icon="x" priority="tertiary" aria-label={`Remove attribute ${index + 1}`} onClick={() => attributes.remove(index)} />}
            </Box>
          ))}
          <Box display="flex">
            <Button icon="plus" onClick={() => attributes.append({ key: '', value: '' })}>Add an attribute</Button>
          </Box>
        </Box>

        <Controller name="hidden" control={control} render={({ field }) => (
          <Checkbox label="Hide from findings history" {...toggled(field)} />
        )} />
        <Controller name="emailReport" control={control} rules={{ deps: ['recipient'] }} render={({ field }) => (
          <Switch label="Email the report" {...toggled(field)} />
        )} />
        <Controller name="recipient" control={control} rules={{ validate: (value, run) => !run.emailReport || Boolean(value) || 'Enter an email address' }} render={({ field, fieldState }) => (
          <Input label="Email" type="email" disabled={!emailReport} placeholder="your.email@domain.com" {...typed(field)} {...feedback(fieldState, 'The address the report goes to when the run finishes.')} />
        )} />

        <Box display="flex" gap={8}>
          <Button type="submit" priority="primary" loading={isSubmitting}>Launch the test run</Button>
          <Button type="reset">Reset</Button>
        </Box>
      </Form>
      {launched && (
        <Box display="grid" gap={8}>
          <Text>React Hook Form passed these values to the submit handler.</Text>
          <pre style={OUTPUT}>{JSON.stringify(launched, null, 2)}</pre>
        </Box>
      )}
    </Box>
  )
}
