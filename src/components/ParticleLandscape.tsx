'use client'

import { useEffect, useRef, useState } from 'react'
import { createLandscapeEngine } from '@/lib/particleEngine'

function landscapeAllowed(force: boolean) {
  const root = document.documentElement
  if (root.dataset.highContrast === 'true' || root.dataset.glassOpaque === 'true') return false
  return force || root.dataset.theme !== 'light'
}

/** One landscape WebGL context, mounted outside the shell. Now keeps the
 *  field even in light appearance. High-contrast and opaque glass still
 *  leave the orb as the only context. */
export default function ParticleLandscape({ state, force = false }: { state: string; force?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [allowed, setAllowed] = useState(false)

  useEffect(() => {
    const update = () => setAllowed(landscapeAllowed(force))
    update()
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-high-contrast', 'data-glass-opaque'] })
    return () => observer.disconnect()
  }, [force])

  useEffect(() => {
    if (!allowed) return
    const canvas = canvasRef.current
    if (!canvas) return
    let engine: ReturnType<typeof createLandscapeEngine> | null = null
    try {
      engine = createLandscapeEngine(canvas, { state, autoStart: true, cols: 108, rows: 68, opacity: force ? 0.62 : undefined })
    } catch {
      engine = null
    }
    return () => { engine?.destroy() }
  }, [allowed, state, force])

  if (!allowed) return null
  return <canvas ref={canvasRef} className="particle-landscape" aria-hidden="true" />
}
