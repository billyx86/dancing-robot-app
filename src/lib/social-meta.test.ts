import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

const SURFACES = ['index.html', 'public/demo.html', 'public/404.html'] as const

const GATING_TAGS = [
  'property="og:title"',
  'property="og:description"',
  'property="og:image"',
  'name="twitter:card" content="summary_large_image"',
] as const

describe('social meta parity', () => {
  it('carries all four gating tags across index.html, public/demo.html, and public/404.html', () => {
    for (const file of SURFACES) {
      const html = read(file)
      for (const tag of GATING_TAGS) {
        expect(html, `${file} missing ${tag}`).toContain(tag)
      }
    }
  })

  it('gives public/404.html a single <title> and a 404 og:title distinct from the homepage', () => {
    const html404 = read('public/404.html')
    const htmlIndex = read('index.html')

    const titles404 = html404.match(/<title>[^<]*<\/title>/g) ?? []
    expect(titles404).toHaveLength(1)

    const homeTitle = htmlIndex.match(/<title>([^<]*)<\/title>/)?.[1]
    const homeOgTitle = htmlIndex.match(/property="og:title"\s+content="([^"]*)"/)?.[1]
    const ogTitle404 = html404.match(/property="og:title"\s+content="([^"]*)"/)?.[1]

    expect(homeTitle).toBeTruthy()
    expect(ogTitle404).toBeTruthy()
    expect(ogTitle404).not.toBe(homeTitle)
    expect(ogTitle404).not.toBe(homeOgTitle)
    expect(ogTitle404).toContain('404')
  })

  it('uses absolute https:// URLs pointing at og-image.png for every og:image', () => {
    for (const file of SURFACES) {
      const html = read(file)
      const matches = [...html.matchAll(/property="og:image"\s+content="([^"]+)"/g)]
      expect(matches.length, `${file} should declare og:image`).toBeGreaterThan(0)
      for (const match of matches) {
        const url = match[1]
        expect(url.startsWith('https://'), `${file} og:image must be https: ${url}`).toBe(true)
        expect(url.endsWith('/og-image.png'), `${file} og:image must point at og-image.png: ${url}`).toBe(true)
      }
    }
  })

  it('keeps public/404.html in scripts/check-modes.mjs social-meta list', () => {
    const script = read('scripts/check-modes.mjs')
    const listMatch = script.match(/for\s*\(\s*const\s+file\s+of\s*\[([^\]]*)\]\s*\)/)
    expect(listMatch, 'social-meta loop not found in scripts/check-modes.mjs').not.toBeNull()
    expect(listMatch?.[1]).toContain("'public/404.html'")
  })
})
