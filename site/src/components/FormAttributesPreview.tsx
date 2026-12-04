import { useState } from 'preact/hooks'
import { Box, Button, Form, Input, Text } from '@antadesign/anta'
import { useElements } from './useElements'

type RowErrors = { key?: string; value?: string }

const columns = { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 28px', alignItems: 'start' } as const

/**
 * Hydrated island for the Form docs: key and value rows that grow, with an
 * error from the application's own check shown on the field that caused it.
 */
export default function FormAttributesPreview() {
  useElements()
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
