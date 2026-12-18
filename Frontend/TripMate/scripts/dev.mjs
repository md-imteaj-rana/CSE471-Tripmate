import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import vite from 'vite/package.json' with { type: 'json' }

async function runningFrontend() {
  // Vite records the actual URL here, including when it picks a different port.
  const directory = resolve('node_modules/.vite/lock')
  const files = await readdir(directory).catch(() => [])
  for (const file of files) {
    if (!file.endsWith('.json')) continue
    try {
      const lock = JSON.parse(await readFile(resolve(directory, file), 'utf8'))
      if (lock.command !== 'dev' || lock.mode !== 'development' ||
          resolve(lock.root) !== process.cwd() || resolve(lock.configFile) !== resolve('vite.config.js')) continue

      const url = lock.urls?.local?.[0]
      if (!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+\/$/.test(url)) continue
      process.kill(lock.pid, 0) // Check that the process still exists without sending a signal.
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(2000) })
      if (response.ok && (await response.text()).includes('src="/@vite/client"')) return url
    } catch {
      // Leave stale locks and startup errors to Vite.
    }
  }
}

// Explicit CLI options always go to Vite unchanged.
const url = process.argv.length === 2 && await runningFrontend()
if (url) {
  console.log(`TripMate is already running at ${url} Keep the original terminal open.`)
} else {
  await import(new URL(vite.bin.vite, import.meta.resolve('vite/package.json')))
}
