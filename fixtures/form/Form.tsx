import { useLayoutEffect } from 'react'
import { Box, Button, Checkbox, Form as AntaForm, Input, Slider } from '@antadesign/anta'

declare global {
  interface Window {
    __antaForm?: {
      id: string
      submits: number
      resets: number
      /** Field names in the data of the latest submit. */
      submitted: string[] | null
      requestedDisabled: boolean
      requestedLoading: boolean
    }
  }
}

export type FormProps = {
  id: string
  /** Number of text fields. The first is required. */
  fields?: 1 | 2 | 3 | 4
  columns?: 1 | 2 | 3
  labelWidth?: 72 | 140 | '100%'
  /** Width of the form's container in pixels. 351 and 352 sit on either side of the default wrap width. */
  width?: 280 | 351 | 352 | 560 | 720
  disabled?: boolean
  loading?: boolean
}

export function Form({ id, fields = 2, columns = 1, labelWidth = 140, width = 560, disabled = false, loading = false }: FormProps) {
  useLayoutEffect(() => {
    window.__antaForm = { id, submits: 0, resets: 0, submitted: null, requestedDisabled: disabled, requestedLoading: loading }
    return () => { delete window.__antaForm }
  }, [id])

  useLayoutEffect(() => {
    window.__antaForm!.requestedDisabled = disabled
    window.__antaForm!.requestedLoading = loading
  }, [id, disabled, loading])

  return <div style={{ inlineSize: width, maxInlineSize: '100%' }}>
    <AntaForm id={id} columns={columns} labelWidth={labelWidth}
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault()
        const record = window.__antaForm!
        record.submits += 1
        record.submitted = Array.from(new FormData(event.currentTarget as HTMLFormElement).keys())
      }}
      onReset={() => { window.__antaForm!.resets += 1 }}>
      <Input id={`${id}-name`} name="name" label="Name" required />
      {Array.from({ length: fields - 1 }, (_, index) =>
        <Input key={index} name={`note-${index + 1}`} label={`Note ${index + 1}`} />)}
      <Slider name="workers" label="Workers" min={1} max={16} step={1} defaultValue={4} />
      <Checkbox name="notify" label="Notify by email" />
      <Box display="flex" gap={8}>
        <Button id={`${id}-submit`} type="submit" priority="primary" label="Save" disabled={disabled} loading={loading} />
        <Button id={`${id}-reset`} type="reset" label="Reset" />
      </Box>
    </AntaForm>
  </div>
}
