import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function readRepoFile(relativePath) {
  return fs.readFileSync(path.join(rootDir, relativePath), 'utf8')
}

test('next.config.ts emits noindex and security headers on /(.*)', async () => {
  const configModule = await import(pathToFileURL(path.join(rootDir, 'next.config.ts')).href)
  const nextConfig = configModule.default

  assert.equal(typeof nextConfig.headers, 'function', 'next.config.ts must define headers()')

  const rules = await nextConfig.headers()
  assert.ok(Array.isArray(rules), 'headers() must return an array')

  const globalRule = rules.find((rule) => rule.source === '/(.*)')
  assert.ok(globalRule, 'headers() must define a rule for /(.*)')

  const headerMap = new Map(globalRule.headers.map((header) => [header.key, header.value]))
  assert.equal(headerMap.get('X-Robots-Tag'), 'noindex, nofollow')
  assert.equal(headerMap.get('X-Frame-Options'), 'DENY')
  assert.equal(headerMap.get('X-Content-Type-Options'), 'nosniff')
  assert.equal(headerMap.get('Referrer-Policy'), 'strict-origin-when-cross-origin')
})

test('src/app/layout.tsx sets robots noindex/nofollow metadata and imports no Vercel telemetry', () => {
  const layoutSource = readRepoFile('src/app/layout.tsx')

  assert.match(
    layoutSource,
    /robots\s*:\s*\{\s*index\s*:\s*false\s*,\s*follow\s*:\s*false\s*,?\s*\}/,
    'layout.tsx metadata must set robots: { index: false, follow: false }',
  )
  assert.equal(
    layoutSource.includes('@vercel/analytics'),
    false,
    'layout.tsx must not import @vercel/analytics',
  )
  assert.equal(
    layoutSource.includes('@vercel/speed-insights'),
    false,
    'layout.tsx must not import @vercel/speed-insights',
  )
})

test('src/app/robots.ts disallows all crawlers and public/robots.txt does not exist', async () => {
  const robotsPath = path.join(rootDir, 'src/app/robots.ts')
  assert.equal(fs.existsSync(robotsPath), true, 'src/app/robots.ts must exist')
  assert.equal(
    fs.existsSync(path.join(rootDir, 'public/robots.txt')),
    false,
    'public/robots.txt must not exist',
  )

  const robotsModule = await import(pathToFileURL(robotsPath).href)
  assert.equal(typeof robotsModule.default, 'function', 'src/app/robots.ts must export default function')
  assert.deepEqual(robotsModule.default(), {
    rules: {
      userAgent: '*',
      disallow: '/',
    },
  })
})

test('package.json does not include @vercel/analytics or @vercel/speed-insights', () => {
  const pkg = JSON.parse(readRepoFile('package.json'))
  const allDeps = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {}),
  }

  assert.equal('@vercel/analytics' in allDeps, false)
  assert.equal('@vercel/speed-insights' in allDeps, false)
})
