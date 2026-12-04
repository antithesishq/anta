/**
 * What the configurator reads from the shipped `tokens.css`, so it always
 * matches the package. The caller passes the CSS text: the site imports the
 * file with Vite `?raw`, tests read it from disk.
 *
 * Parsing is deliberately strict. If a token this module expects is missing or
 * changes shape, it throws, so a package change fails a test instead of
 * silently producing a wrong theme.
 */

export interface Templates {
  /** Pixel font sizes, by token name. */
  fontSizes: Record<string, number>
}

export function readTemplates(tokens: string): Templates {
  const fontSizes = Object.fromEntries([...tokens.matchAll(/(--font-size-[\w-]+):\s*(\d+(?:\.\d+)?)px;/g)].map((m) => [m[1], Number(m[2])]))
  if (Object.keys(fontSizes).length < 10) throw new Error('tokens.css: font sizes not found')
  return { fontSizes }
}
