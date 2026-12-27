'use client'

import { useEffect, useRef } from 'react'
import { createPlumeEngine, type PlumeMode } from '@/lib/particleEngine'

export default function PlumeCanvas({ state, mode }: { state: string; mode: PlumeMode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<ReturnType<typeof createPlumeEngine> | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let engine: ReturnType<typeof createPlumeEngine> | null = null
    try {
      engine = createPlumeEngine(canvas, {
        mode,
        state,
        particleCount: mode === 'docked' ? 14000 : 40000,
        interactive: mode !== 'docked',
        autoStart: true,
      })
      engineRef.current = engine
    } catch {
      engineRef.current = null
    }
    const onLost = (event: Event) => { event.preventDefault(); engine?.stop() }
    canvas.addEventListener('webglcontextlost', onLost)
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      engine?.destroy()
      engineRef.current = null
    }
  }, [mode])

  useEffect(() => {
    engineRef.current?.setState(state)
    engineRef.current?.setMode?.(mode)
  }, [state, mode])

  return <canvas ref={canvasRef} />
}
