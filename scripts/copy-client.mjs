#!/usr/bin/env node
// Copy the Client half verbatim: src/client.js is a classic script (no
// imports/exports) authored directly as the shipped artifact — `tsc` never
// touches it and the build only copies it into lib/.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src/client.js')
const dest = path.join(root, 'lib/client.js')
if (!existsSync(src)) {
  console.log('copy-client: src/client.js absent — skipped')
} else {
  mkdirSync(path.dirname(dest), { recursive: true })
  copyFileSync(src, dest)
  console.log('copied src/client.js -> lib/client.js')
}
