'use client'

import { useEffect, useRef } from 'react'
import { createLandscapeEngine, createPlumeEngine, type ParticleEngineHandle, type PlumeMode } from '@/lib/particleEngine'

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
    const clear = () => {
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
