// Launch the unpacked desktop build produced by `npm run build:desktop` (or `electron-builder --dir`).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const candidates = {
  win32: ['release/win-unpacked/Flowify.exe'],
  darwin: [
    'release/mac/Flowify.app/Contents/MacOS/Flowify',
    'release/mac-arm64/Flowify.app/Contents/MacOS/Flowify',
  ],
  linux: ['release/linux-unpacked/flowify'],
}[process.platform]

if (!candidates) {
  console.error(`Unsupported platform: ${process.platform}`)
  process.exit(1)
}

const executable = candidates.map((p) => path.join(root, p)).find((p) => existsSync(p))
if (!executable) {
  console.error(
    'No unpacked desktop build found. Run `npm run build:desktop` first.\nLooked for:\n' +
      candidates.map((p) => `  ${path.join(root, p)}`).join('\n'),
  )
  process.exit(1)
}

const child = spawn(executable, process.argv.slice(2), { stdio: 'inherit' })
child.on('exit', (code) => process.exit(code ?? 0))
