// Exercise the production bundle in Chrome. Block off-origin traffic so this
// check never creates anonymous Supabase accounts or writes to a real board.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const origin = 'http://127.0.0.1:3210'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const [width, height] of [[1440, 900], [390, 844], [390, 660]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1024, serviceWorkers: 'block' })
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
    // Mirrors --presence-diameter in living-focus.css: smaller on Now while signed out.
    const largeOrb = name => Math.min(300, width * .65, height * (name === 'Now' ? .24 : .33))
    const waitForLargeOrb = name => page.waitForFunction(size =>
      Math.abs(document.querySelector('.plume-layer')?.clientWidth - size) < 2, largeOrb(name))
    const button = page.locator('#now-mobile-presence .now-orb-hit')
    if (mobile) {
      await page.waitForSelector('#now-mobile-presence [data-large]')
      await waitForLargeOrb('Now')
      await page.evaluate(async () => {
        await Promise.allSettled(document.querySelector('.sd-orb-host').getAnimations().map(a => a.finished))
      })
      const box = await page.locator('.plume-layer').boundingBox()
      const hit = await page.evaluate(({ x, y, width, height }) =>
        document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button')?.className, box)
      assert.equal(hit, 'now-orb-hit', 'The rendered orb must pass touches to its button')
      assert.ok(Math.abs(box.width - largeOrb('Now')) < 2 && box.height === box.width)
      await page.evaluate(() => {
        window.turns = 0
        window.addEventListener('codex-orb-turn', () => window.turns++)
      })
      const session = await page.context().newCDPSession(page)
      for (const [type, position] of [['touchStart', .32], ['touchMove', .51], ['touchMove', .68], ['touchEnd', 0]]) {
        const touchPoints = position ? [{ x: box.x + box.width * position, y: box.y + box.height / 2 }] : []
        await session.send('Input.dispatchTouchEvent', { type, touchPoints })
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)))
      }
      await page.waitForFunction(() => window.turns > 0)
      assert.equal(await button.getAttribute('aria-expanded'), 'true')
      console.log('Guest orb before docking', box, 'drag events', await page.evaluate(() => window.turns))
      await button.tap()
      await page.waitForSelector('#now-mobile-presence [aria-expanded="false"]')
    }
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
    if (mobile) {
      await button.tap()
      if (height === 660) {
        await page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
        await page.waitForSelector('.particle-landscape[data-renderer] canvas')
      }
      for (const name of ['Missions', 'Territory', 'Now']) {
        await nav.getByRole('button', { name, exact: true }).tap()
        await page.waitForSelector('#now-mobile-presence [data-large]')
        await waitForLargeOrb(name)
        // Check the entire glide for distortion, then measure the landing point.
        const uniform = await page.evaluate(async () => {
          const animations = document.querySelector('.sd-orb-host').getAnimations()
          const frames = animations.flatMap(a => a.effect.getKeyframes())
          await Promise.allSettled(animations.map(a => a.finished))
          return frames.every(({ transform }) => {
            if (!transform || transform === 'none') return true
            const m = new DOMMatrix(transform)
            return Math.abs(m.a - m.d) < 0.001
          })
        })
        assert.ok(uniform)
        const box = await page.locator('.plume-layer').boundingBox()
        console.log('Expanded', name, JSON.stringify(box))
        assert.ok(Math.abs(box.width - box.height) < 1 && Math.abs(box.width - largeOrb(name)) < 2)
        assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 2)
        assert.equal(await page.locator('.sd-stage > .sd-field-slot:visible').count(), 0)
        assert.ok(await page.evaluate(() => window.peakGL <= 2 && document.documentElement.scrollWidth === innerWidth))
      }
    }
    // Shared colours are remapped on <body>; a label must never land on its own colour.
    for (const theme of ['dark', 'light']) {
      const ratios = await page.evaluate(async theme => {
        const root = document.documentElement
        const before = root.dataset.theme
        root.dataset.theme = theme
        const probe = document.createElement('div')
        probe.innerHTML = '<button class="route-primary">a</button><div class="route-composer" data-voice="listening"><button class="route-mic">a</button></div><div class="mission-assistance"><button>a</button></div>'
        probe.querySelectorAll('button').forEach(b => { b.style.transition = 'none' })
        document.body.append(probe)
        const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
        const light = color => {
          pen.fillStyle = color
          pen.fillRect(0, 0, 1, 1)
          const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
          return .2126 * r + .7152 * g + .0722 * b
        }
        const result = [...probe.querySelectorAll('button')].map(b => {
          const { color, backgroundColor } = getComputedStyle(b)
          const [hi, lo] = [light(color), light(backgroundColor)].sort((x, y) => y - x)
          return (hi + .05) / (lo + .05)
        })
        probe.remove()
        if (before) root.dataset.theme = before
        else delete root.dataset.theme
        return result
      }, theme)
      console.log('Button contrast', theme, ratios.map(r => r.toFixed(2)).join(' '))
      assert.ok(ratios.every(r => r >= 4.5))
    }
    if (height === 844) {
      await page.getByRole('button', { name: 'Library & Tools', exact: true }).tap()
      const menu = page.locator('#codex-menu .appearance')
      await menu.locator('summary').tap()
      // Frozen frames must still repaint on palette changes. Check the actual
      // program inputs on the original canvases, including after a mode switch.
      await menu.getByLabel('Motion', { exact: true }).selectOption('reduced')
      await page.evaluate(() => {
        window.particleCanvases = ['.plume-layer canvas', '.particle-landscape canvas']
          .map(selector => document.querySelector(selector))
      })
      const orbColors = new Set()
      const dotColors = new Set()
      for (const name of ['Living Aurora', 'Aurora', 'Ocean', 'Forest', 'Sunset']) {
        await menu.getByRole('button', { name, exact: true }).tap()
        for (const mode of ['Dark', 'Light']) {
          await menu.getByRole('button', { name: mode, exact: true }).tap()
          const [orb, dots] = await page.evaluate(() => window.particleCanvases.map((canvas, index) => {
            if (!canvas.isConnected) throw new Error('Changing colors remounted a canvas')
            const gl = canvas.getContext('webgl2')
            const program = gl.getParameter(gl.CURRENT_PROGRAM)
            const uniform = gl.getUniformLocation(program, index === 0 ? 'uMidColor' : 'uColorHigh')
            return Array.from(gl.getUniform(program, uniform), c => Math.round(c * 255)).join(',')
          }))
          console.log('Palette', name, mode, orb, dots)
          orbColors.add(orb)
          dotColors.add(dots)
        }
      }
      assert.equal(orbColors.size, 10)
      assert.equal(dotColors.size, 10)
      await page.getByRole('button', { name: 'Close Library & Tools' }).tap()
      for (const flag of ['highContrast', 'glassOpaque']) {
        await page.evaluate(key => { document.documentElement.dataset[key] = 'true' }, flag)
        await page.waitForSelector('.particle-landscape', { state: 'detached' })
        await page.evaluate(key => { delete document.documentElement.dataset[key] }, flag)
        await page.waitForSelector('.particle-landscape[data-renderer] canvas')
      }
      assert.ok(await page.evaluate(() => window.peakGL <= 2))
    }
    await page.close()
  }
} finally {
  await browser.close()
}
