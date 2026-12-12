import fs from 'node:fs'
import path from 'node:path'

// Only ship runtime code and static resources, never a user's uploads or settings.
export function stageRuntime(root, stage) {
  for (const item of [
    'server.mjs', 'package.json', 'package-lock.json', 'VERSION', 'LICENSE',
    'node_modules/busboy', 'node_modules/streamsearch',
    'scripts/discovery.mjs', 'scripts/parse-version.mjs',
    'server', 'admin/routes.mjs', 'admin/config-store.mjs', 'admin/public',
    'public', 'mobile-app',
  ]) {
    const target = path.join(stage, item)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.cpSync(path.join(root, item), target, { recursive: true })
  }
  for (const dir of ['shared', 'uploads']) fs.mkdirSync(path.join(stage, dir), { recursive: true })
}
