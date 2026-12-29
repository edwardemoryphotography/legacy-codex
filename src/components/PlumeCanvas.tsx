'use client'

import { useEffect, useRef } from 'react'
import { createLandscapeEngine, createPlumeEngine, type ParticleEngineHandle, type PlumeMode } from '@/lib/particleEngine'

function bindReveal(canvas: HTMLCanvasElement) {
  let frame = 0
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  function reset() {
    cancelAnimationFrame(frame)
    canvas.style.removeProperty('mask-image')
  }
  function reveal(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || reduced.matches ||
        document.documentElement.dataset.motion === 'reduced' ||
        document.documentElement.dataset.reducedMotion === 'true' ||
        (event.target instanceof Element && event.target.closest('button,a,input,textarea,select,dialog,[role="button"],[contenteditable="true"]'))) return
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return
    reset()
    const start = performance.now()
    const soft = document.documentElement.dataset.motion === 'soft'
    function draw() {
      const t = (performance.now() - start) / 900
      if (t >= 1 || reduced.matches || document.documentElement.dataset.motion === 'reduced') return reset()
      const radius = (soft ? 90 : 165) * (1 - (1 - t) ** 3) + 42
      const edge = 1 - (soft ? .28 : .66) * Math.sin(Math.PI * Math.sqrt(t))
      canvas.style.maskImage = `radial-gradient(circle ${radius}px at ${x}px ${y}px, black 25%, rgba(0,0,0,${edge}) 100%)`
      frame = requestAnimationFrame(draw)
    }
    draw()
  }
  window.addEventListener('pointerdown', reveal, { passive: true })
  return () => {
    window.removeEventListener('pointerdown', reveal)
    reset()
  }
}

/** Allocate on mount only. A voice turn, scroll, or FLIP updates this engine in place. */
export default function PlumeCanvas({ state, mode = 'hero', landscape = false }: {
  state: string
  mode?: PlumeMode
  landscape?: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const engine = useRef<ParticleEngineHandle | null>(null)
  const current = useRef({ state, mode })

  useEffect(() => {
    current.current = { state, mode }
    engine.current?.setState(state)
    if (!landscape) engine.current?.setMode?.(mode)
  }, [state, mode, landscape])

  useEffect(() => {
    const mount = host.current
    if (!mount || typeof CanvasRenderingContext2D === 'undefined') return
    let canvas: HTMLCanvasElement
    let release: (() => void) | undefined
    const clear = () => {
      release?.()
      canvas.removeEventListener('webglcontextlost', recover)
      engine.current?.destroy()
      engine.current = null
      canvas.remove()
      delete mount.dataset.renderer
    }
    const start = (canvasOnly: boolean) => {
      canvas = document.createElement('canvas')
      mount.append(canvas)
      const { state: initial, mode: size } = current.current
      try {
        engine.current = landscape
          ? createLandscapeEngine(canvas, { state: initial, cols: 108, rows: 68, canvasOnly })
          : createPlumeEngine(canvas, { state: initial, mode: size, canvasOnly })
        if (landscape) release = bindReveal(canvas)
        mount.dataset.renderer = engine.current.backend
        canvas.addEventListener('webglcontextlost', recover)
      } catch {
        clear()
        if (!canvasOnly) start(true)
      }
    }
    function recover() {
      clear()
      start(true)
    }
    function turn(event: Event) {
      const delta = (event as CustomEvent).detail
      if (Number.isFinite(delta?.x) && Number.isFinite(delta?.y)) engine.current?.turn?.(delta.x, delta.y)
    }
    start(false)
    if (!landscape) window.addEventListener('codex-orb-turn', turn)
    return () => {
      window.removeEventListener('codex-orb-turn', turn)
      clear()
    }
  }, [landscape])

  return <div ref={host} className={landscape ? 'particle-landscape' : 'plume-layer'} aria-hidden="true" />
}
