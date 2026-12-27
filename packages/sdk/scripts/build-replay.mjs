/**
 * Bundles src/replay-entry.js (which imports rrweb) into the single-file
 * browser snippet served at /tengok-replay.js.
 */
import path from 'node:path'

const root = path.join(import.meta.dirname, '..')
const result = await Bun.build({
  entrypoints: [path.join(root, 'src/replay-entry.js')],
  outdir: path.join(root, 'src'),
  naming: 'tengok-replay.js',
  target: 'browser',
  format: 'iife',
  minify: true,
})

if (!result.success) {
  for (const log of result.logs) console.error(log)
  process.exit(1)
}
console.log('built src/tengok-replay.js')
