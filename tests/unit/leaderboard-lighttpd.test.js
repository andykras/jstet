import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const config = readFileSync(new URL('../../leaderboard-api/php/lighttpd-api.conf', import.meta.url), 'utf8')

test('PHP leaderboard rewrite preserves mode and period query parameters', () => {
  assert.match(config, /url\.rewrite\s*=\s*\(\s*"\^\/api\/v1\/"\s*=>\s*"\/api\/index\.php\$\{qsa\}"\s*\)/)
})
