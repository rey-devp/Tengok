/**
 * Lightweight single-service supervisor for Tengok.
 *
 * Runs the Bun API (which also serves the built dashboard and SDK scripts)
 * and the Node synthetic worker as child processes under one lifecycle.
 *
 *   bun run start:all
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import readline from 'node:readline'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const WORKER_RESTART_DELAY_MS = 5_000
const SHUTDOWN_TIMEOUT_MS = 10_000

const children = new Map()
let shuttingDown = false

function prefixLines(stream, label, writer) {
  if (!stream) return
  const rl = readline.createInterface({ input: stream })
  rl.on('line', (line) => writer(`[${label}] ${line}\n`))
}

function startProcess(name, cmd, args, cwd, { restartOnExit = false } = {}) {
  const child = spawn(cmd, args, {
    cwd,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  prefixLines(child.stdout, name, (text) => process.stdout.write(text))
  prefixLines(child.stderr, name, (text) => process.stderr.write(text))

  children.set(name, child)
  console.log(`[supervisor] started ${name} (pid ${child.pid})`)

  child.on('exit', (code, signal) => {
    children.delete(name)
    console.log(`[supervisor] ${name} exited (code=${code ?? 'null'}, signal=${signal ?? 'null'})`)

    if (shuttingDown) return

    if (restartOnExit) {
      console.log(`[supervisor] restarting ${name} in ${WORKER_RESTART_DELAY_MS}ms`)
      setTimeout(() => {
        if (!shuttingDown) startProcess(name, cmd, args, cwd, { restartOnExit })
      }, WORKER_RESTART_DELAY_MS)
      return
    }

    // Primary service (api) exited unexpectedly: stop remaining children and exit.
    shutdown(signal ?? 'SIGTERM', code ?? 1)
  })

  child.on('error', (err) => {
    console.error(`[supervisor] failed to start ${name}: ${err.message}`)
  })

  return child
}

function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`[supervisor] received ${signal}, stopping ${children.size} child process(es)`)

  if (children.size === 0) {
    process.exit(exitCode)
  }

  let remaining = children.size
  const timer = setTimeout(() => {
    for (const [name, child] of children.entries()) {
      console.log(`[supervisor] force-killing ${name} (pid ${child.pid})`)
      try {
        child.kill('SIGKILL')
      } catch {
        /* already exited */
      }
    }
    process.exit(exitCode)
  }, SHUTDOWN_TIMEOUT_MS)
  timer.unref?.()

  for (const child of children.values()) {
    child.once('exit', () => {
      remaining -= 1
      if (remaining <= 0) {
        clearTimeout(timer)
        process.exit(exitCode)
      }
    })
    try {
      child.kill(signal)
    } catch {
      remaining -= 1
    }
  }
}

process.on('SIGINT', () => shutdown('SIGINT', 0))
process.on('SIGTERM', () => shutdown('SIGTERM', 0))

startProcess('api', 'bun', ['src/index.js'], path.join(ROOT_DIR, 'apps/api'), {
  restartOnExit: false,
})
startProcess('worker', 'node', ['src/worker.js'], path.join(ROOT_DIR, 'apps/synthetic'), {
  restartOnExit: true,
})
