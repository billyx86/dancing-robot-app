#!/usr/bin/env node
// Parity guard: the React app (src/lib/dance.ts MODES/CAPTIONS, src/styles.css)
// and the vanilla fallback (index.html / public/demo.html) must agree on dance
// modes, mode buttons, `.mode-*` dance classes, per-mode caption strings, and
// Open Graph social meta. If they drift, CI fails here.
// See issue: "public/demo.html is a second, divergent implementation".
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function read(rel) {
  return readFileSync(join(root, rel), 'utf8')
}

// Pull quoted string tokens out of a JS/TS literal body.
function quotedTokens(block) {
  return [...block.matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2])
}

// Pull the quoted mode tokens out of a JS array literal like ['a', 'b'].
function modesFrom(text, pattern) {
  const match = text.match(pattern)
  if (!match) return null
  return quotedTokens(match[1])
}

// Pull the ordered data-mode values from <button ... data-mode="..."> elements.
function buttonsFrom(text) {
  const matches = [...text.matchAll(/<button\b[^>]*\bdata-mode=["']([^"']+)["'][^>]*>/g)]
  return matches.length ? matches.map((m) => m[1]) : null
}

// Pull the ordered unique `.mode-<name>` dance class names from CSS rules.
function danceClassesFrom(text) {
  const seen = new Set()
  const ordered = []
  for (const m of text.matchAll(/\.mode-([a-z0-9_-]+)\s+\.body-bounce\b/g)) {
    if (!seen.has(m[1])) {
      seen.add(m[1])
      ordered.push(m[1])
    }
  }
  return ordered.length ? ordered : null
}

// Parse a per-mode caption map (Map<mode, string[]>) from an object literal.
function captionsFrom(text, objectPattern) {
  const objMatch = text.match(objectPattern)
  if (!objMatch) return null
  const map = new Map()
  for (const match of objMatch[1].matchAll(/\b([a-zA-Z0-9_-]+)\s*:\s*\[([\s\S]*?)\]/g)) {
    map.set(match[1], quotedTokens(match[2]))
  }
  return map
}

const danceTs = read('src/lib/dance.ts')
const stylesCss = read('src/styles.css')
const indexSource = read('index.html')
const demoSource = read('public/demo.html')

const react = modesFrom(danceTs, /MODES[^=]*=\s*\[([^\]]*)\]/)
const indexHtml = modesFrom(indexSource, /\bmodes\s*=\s*\[([^\]]*)\]/)
const demoHtml = modesFrom(demoSource, /\bmodes\s*=\s*\[([^\]]*)\]/)

const same = (a, b) =>
  Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i])

let failed = false
const report = (label, value) => {
  const ok = value != null
  if (!ok) failed = true
  console.log(`  ${ok ? 'ok  ' : 'MISS'} ${label}: ${JSON.stringify(value)}`)
}

console.log('Mode parity check')
report('src/lib/dance.ts  MODES   ', react)
report('index.html        modes   ', indexHtml)
report('public/demo.html  modes   ', demoHtml)

if (react && indexHtml && !same(react, indexHtml)) {
  failed = true
  console.log('  FAIL index.html modes differ from React MODES')
}
if (react && demoHtml && !same(react, demoHtml)) {
  failed = true
  console.log('  FAIL public/demo.html modes differ from React MODES')
}

const indexButtons = buttonsFrom(indexSource)
const demoButtons = buttonsFrom(demoSource)

console.log('Mode-button parity check')
report('index.html        buttons ', indexButtons)
report('public/demo.html  buttons ', demoButtons)

if (react && indexButtons && !same(react, indexButtons)) {
  failed = true
  console.log('  FAIL index.html mode buttons differ from React MODES')
}
if (react && demoButtons && !same(react, demoButtons)) {
  failed = true
  console.log('  FAIL public/demo.html mode buttons differ from React MODES')
}

const reactClasses = danceClassesFrom(stylesCss)
const indexClasses = danceClassesFrom(indexSource)
const demoClasses = danceClassesFrom(demoSource)

console.log('Dance-class parity check')
report('src/styles.css    classes ', reactClasses)
report('index.html        classes ', indexClasses)
report('public/demo.html  classes ', demoClasses)

if (react && reactClasses && !same(react, reactClasses)) {
  failed = true
  console.log('  FAIL src/styles.css dance classes differ from React MODES')
}
if (react && indexClasses && !same(react, indexClasses)) {
  failed = true
  console.log('  FAIL index.html dance classes differ from React MODES')
}
if (react && demoClasses && !same(react, demoClasses)) {
  failed = true
  console.log('  FAIL public/demo.html dance classes differ from React MODES')
}

const captionModes = react ?? ['groove', 'robot', 'breakdance', 'panic']
const reactCaptions = captionsFrom(danceTs, /CAPTIONS[^=]*=\s*\{([\s\S]*?)\}/)
const indexCaptions = captionsFrom(indexSource, /\bvar\s+captions\s*=\s*\{([\s\S]*?)\}/)
const demoCaptions = captionsFrom(demoSource, /\bvar\s+captions\s*=\s*\{([\s\S]*?)\}/)

const reportCaptions = (label, map) => {
  if (!map) {
    failed = true
    console.log(`  MISS ${label}: null`)
    return
  }
  const missing = captionModes.filter((m) => !map.has(m))
  const extra = [...map.keys()].filter((k) => !captionModes.includes(k))
  const ok = missing.length === 0 && extra.length === 0
  if (!ok) {
    failed = true
    const parts = [
      ...(missing.length ? [`missing ${missing.join(', ')}`] : []),
      ...(extra.length ? [`extra ${extra.join(', ')}`] : []),
    ]
    console.log(`  MISS ${label}: ${parts.join('; ')}`)
    return
  }
  const summary = captionModes.map((m) => `${m}(${map.get(m).length})`).join(', ')
  console.log(`  ok   ${label}: ${summary}`)
}

console.log('Caption parity check')
reportCaptions('src/lib/dance.ts  CAPTIONS', reactCaptions)
reportCaptions('index.html        captions', indexCaptions)
reportCaptions('public/demo.html  captions', demoCaptions)

if (reactCaptions && (indexCaptions || demoCaptions)) {
  for (const mode of captionModes) {
    const rList = reactCaptions.get(mode)
    if (!Array.isArray(rList)) continue
    const iList = indexCaptions?.get(mode) ?? null
    const dList = demoCaptions?.get(mode) ?? null
    const indexDiff = indexCaptions != null && !same(rList, iList)
    const demoDiff = demoCaptions != null && !same(rList, dList)
    if (indexDiff || demoDiff) {
      failed = true
      const wrong = [
        ...(indexDiff ? ['index.html'] : []),
        ...(demoDiff ? ['public/demo.html'] : []),
      ]
      console.log(`  FAIL ${wrong.join(', ')} captions[${mode}] differ from React CAPTIONS[${mode}]`)
      console.log(`       src/lib/dance.ts: ${JSON.stringify(rList)}`)
      console.log(`       index.html      : ${JSON.stringify(iList)}`)
      console.log(`       public/demo.html: ${JSON.stringify(dList)}`)
    }
  }
}

// Social-meta parity guard: the React app (index.html) and the vanilla
// fallback (public/demo.html) must both carry the Open Graph block, so a
// shared/linked demo page doesn't preview as a bare text line. Assert the
// tags that gate a rich card: og:title is the anchor; twitter:card must be
// summary_large_image or the og:image is ignored. (issue: demo.html had no
// <head> meta block, so it could never show a link-preview image.)
// public/404.html is also included so a shared dead link still previews (issue #16).
const ogTags = [
  'property="og:title"',
  'property="og:description"',
  'property="og:image"',
  'name="twitter:card" content="summary_large_image"',
]
console.log('Social-meta parity check')
for (const file of ['index.html', 'public/demo.html', 'public/404.html']) {
  const text = read(file)
  const missing = ogTags.filter((tag) => !text.includes(tag))
  const ok = missing.length === 0
  if (!ok) failed = true
  console.log(`  ${ok ? 'ok  ' : 'MISS'} ${file}: ${missing.length ? 'missing ' + missing.join(', ') : 'full OG block'}`)
}

if (failed) {
  console.error(
    '\nDance-mode lists, mode buttons, dance classes, or caption strings drifted. ' +
      'Update `MODES`/`CAPTIONS` in src/lib/dance.ts, `.mode-*` rules in src/styles.css, ' +
      'and the `modes` array, `data-mode` buttons, `.mode-*` rules, and `captions` map in index.html / public/demo.html to match.\n' +
      'or the social-meta block drifted. Update index.html, public/demo.html, and public/404.html to all carry the full OG block.',
  )
  process.exit(1)
}
console.log('  All dance-mode, button, class, and caption lists agree.')
