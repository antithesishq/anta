/**
 * Read-only CSS with syntax colors. Shiki loads on first use, with the themes
 * the Playground uses; until then, or if it fails to load, the code shows as
 * plain text. A failed load is tried again next time.
 */
import { useEffect, useState } from 'preact/hooks'
import styles from './ThemeConfigurator.module.css'

let highlighter: Promise<(code: string) => string> | undefined

function loadHighlighter() {
  highlighter ??= Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
    import('shiki/langs/css.mjs'),
    import('shiki/themes/github-light.mjs'),
    import('shiki/themes/tokyo-night.mjs'),
  ]).then(async ([core, engine, css, light, dark]) => {
    const shiki = await core.createHighlighterCore({
      langs: [css.default],
      themes: [light.default, dark.default],
      engine: engine.createJavaScriptRegexEngine(),
    })
    return (code: string) => shiki.codeToHtml(code, { lang: 'css', themes: { light: 'github-light', dark: 'tokyo-night' }, defaultColor: false })
  })
  highlighter.catch(() => {
    highlighter = undefined
  })
  return highlighter
}

export default function CodeView({ value, label, maxHeight }: { value: string; label: string; maxHeight?: string }) {
  const [html, setHtml] = useState<string | null>(null)
  useEffect(() => {
    let current = true
    loadHighlighter().then((highlight) => current && setHtml(highlight(value)), () => {})
    return () => {
      current = false
    }
  }, [value])
  return (
    <div className={styles.codeView} style={maxHeight ? { maxHeight } : undefined} role="region" aria-label={label} tabIndex={0}>
      {html === null ? <pre><code>{value}</code></pre> : <div dangerouslySetInnerHTML={{ __html: html }} />}
    </div>
  )
}
