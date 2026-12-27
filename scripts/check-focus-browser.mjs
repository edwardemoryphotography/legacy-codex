// Exercise the production bundle in Chrome. Block off-origin traffic so this
// check never creates anonymous Supabase accounts or writes to a real board.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const origin = 'http://127.0.0.1:3210'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: 'block' })
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    await page.addInitScript(() => {
      const contexts = new Set()
      const original = HTMLCanvasElement.prototype.getContext
      window.peakGL = 0
      HTMLCanvasElement.prototype.getContext = function (...args) {
        const gl = original.apply(this, args)
        if (gl && args[0].includes('webgl')) {
          contexts.add(gl)
          window.peakGL = Math.max(window.peakGL, [...contexts].filter(c => !c.isContextLost()).length)
        }
        return gl
      }
    })
    await page.goto(origin)
    await page.waitForSelector('.plume-layer[data-renderer] canvas')
    await page.waitForSelector('.particle-landscape[data-renderer] canvas')
    const mobile = width < 1024
    const nav = page.locator(mobile ? '.codex-bottom-nav' : '.codex-rail-nav')
    for (const screen of ['home', 'mission', 'territory', 'home']) {
      const label = { home: 'Now', mission: 'Missions', territory: 'Territory' }[screen]
      await nav.getByRole('button', { name: label, exact: true }).click()
      await page.waitForSelector('.codex-shell[data-screen="' + screen + '"]')
      const metrics = await page.evaluate(async () => {
        const layer = document.querySelector('.plume-layer')
        const host = layer.closest('.sd-orb-host')
        const animations = host.getAnimations()
        const scales = animations.flatMap(a => a.effect.getKeyframes()).map(frame => new DOMMatrix(frame.transform === 'none' ? undefined : frame.transform))
        await Promise.allSettled(animations.map(a => a.finished))
        const { x, y, width, height } = layer.getBoundingClientRect()
        return {
          x, y, width, height, renderer: layer.dataset.renderer, peakGL: window.peakGL,
          overflow: document.documentElement.scrollWidth - innerWidth,
          transforms: scales.length, uniform: scales.every(m => Math.abs(m.a - m.d) < 0.001),
        }
      })
      console.log(width, height, screen, JSON.stringify(metrics))
      assert.equal(metrics.overflow, 0)
      assert.ok(metrics.peakGL <= 2 && metrics.uniform)
      assert.ok(Math.abs(metrics.width - metrics.height) < 1)
      assert.ok(metrics.y >= 0 && metrics.y + metrics.height <= height)
      if (mobile || screen !== 'home') assert.ok(Math.abs(metrics.width - 56) < 1)
      else assert.ok(metrics.width >= 260 && metrics.width <= 300)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
