'use client'

import { useEffect, useRef, useState } from 'react'
import { createLandscapeEngine } from '@/lib/particleEngine'

function landscapeAllowed() {
  const root = document.documentElement
  return root.dataset.theme !== 'light'
    && root.dataset.highContrast !== 'true'
    && root.dataset.glassOpaque !== 'true'
}

/** One landscape WebGL context, mounted outside the shell. Hidden in light,
 *  high-contrast, and opaque-glass modes so the orb stays the only context. */
export default function ParticleLandscape({ state }: { state: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [allowed, setAllowed] = useState(false)

  useEffect(() => {
    const update = () => setAllowed(landscapeAllowed())
    update()
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-high-contrast', 'data-glass-opaque'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!allowed) return
    const canvas = canvasRef.current
    if (!canvas) return
    let engine: ReturnType<typeof createLandscapeEngine> | null = null
    try {
      engine = createLandscapeEngine(canvas, { state, autoStart: true, cols: 108, rows: 68 })
    } catch {
      engine = null
    }
    return () => { engine?.destroy() }
  }, [allowed, state])

  if (!allowed) return null
  return <canvas ref={canvasRef} className="particle-landscape" aria-hidden="true" />
}
