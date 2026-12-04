import { useState } from 'preact/hooks'
import { Box, Button, Form, Input, Text } from '@antadesign/anta'
import { useElements } from './useElements'

/**
 * Hydrated island for the Form docs: a submit hotkey written as application
 * code. `Form` has no hotkey of its own, so the handler lives on the form's
 * `onKeyDown` and clicks the submit Button.
 */
export default function FormKeysPreview() {
  useElements()
  const [saved, setSaved] = useState(0)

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
      <Form
        style={{ inlineSize: '520px', maxInlineSize: '100%' }}
        onKeyDown={submitOnModEnter}
        onSubmit={(event: SubmitEvent) => {
          event.preventDefault()
          setSaved(count => count + 1)
        }}
      >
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
