import { fileURLToPath } from 'node:url'
import reference from './typedoc.reference.mjs'

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url))

export default {
  ...reference,
  name: '@antadesign/table',
  entryPoints: [
    path('../table/src/entries/index.ts'),
    path('../table/src/entries/core.ts'),
    path('../table/src/entries/bundle.ts'),
    path('../table/src/entries/elements/a-table.ts'),
  ],
  tsconfig: path('../table/tsconfig.build.json'),
  out: path('public/table/reference/'),
}
