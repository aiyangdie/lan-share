import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { stageRuntime } from './stage-runtime.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))

test('clean standalone package starts and transfers a file over loopback', { timeout: 30000 }, async () => {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'lanshare-smoke-'))
  let child
  try {
    stageRuntime(root, stage)
    for (const item of ['settings.json', 'admin/data']) {
      assert.equal(fs.existsSync(path.join(stage, item)), false)
    }
    const desktop = JSON.parse(fs.readFileSync(path.join(root, 'desktop/package.json')))
    for (const dependency of ['scripts/discovery.mjs', 'scripts/parse-version.mjs', 'server', 'admin']) {
      assert.ok(desktop.build.extraResources.some(r => r.to === 'app/' + dependency), dependency)
    }
    const probe = net.createServer().listen(0, '127.0.0.1')
    await once(probe, 'listening')
    const port = probe.address().port
    await new Promise(resolve => probe.close(resolve))
    child = spawn(process.execPath, ['server.mjs'], {
      cwd: stage, stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, PORT: String(port), LANSHARE_LOOPBACK_ONLY: '1',
        LANSHARE_DATA_DIR: stage, SETTINGS_FILE: path.join(stage, 'settings.json') },
    })
    const origin = 'http://127.0.0.1:' + port
    for (let attempt = 0; attempt < 80; ++attempt) {
      assert.equal(child.exitCode, null, 'packaged server exited before serving HTTP')
      const health = await fetch(origin + '/api/health').catch(() => null)
      if (health?.ok) {
        assert.equal((await health.json()).name, 'lan-share')
        break
      }
      await delay(150)
    }
    const page = await fetch(origin + '/')
    assert.equal(page.status, 200)
    assert.match(await page.text(), /<html/i)
    const body = new FormData()
    const payload = 'round trip 检查'
    body.append('file', new Blob([payload]), 'sample.txt')
    const upload = await fetch(origin + '/api/upload', { method: 'POST', body })
    assert.equal(upload.status, 200)
    assert.deepEqual((await upload.json()).saved, ['sample.txt'])
    const download = await fetch(origin + '/api/download/uploads?p=sample.txt')
    assert.equal(download.status, 200)
    assert.equal(await download.text(), payload)
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit')
      child.kill()
      await exit
    }
    fs.rmSync(stage, { recursive: true, force: true })
  }
})
