'use client'

import dynamic from 'next/dynamic'
import { useSyncExternalStore } from 'react'
import { useOrbPresentation } from './OrbHost'
import { plumeStateFor } from '@/lib/orbTelemetry'

const Canvas = dynamic(() => import('./PlumeCanvas'), { ssr: false })

function observeAppearance(notify: () => void) {
  const observer = new MutationObserver(notify)
  observer.observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-theme', 'data-high-contrast', 'data-glass-opaque'],
  })
  return () => observer.disconnect()
}

function allowed() {
  const root = document.documentElement.dataset
  return typeof CanvasRenderingContext2D !== 'undefined' && root.theme !== 'light'
    && root.highContrast !== 'true' && root.glassOpaque !== 'true'
}

function Landscape() {
  const { state } = useOrbPresentation()
  return <Canvas landscape state={plumeStateFor(state)} />
}

export default function ParticleLandscape() {
  const visible = useSyncExternalStore(observeAppearance, allowed, () => false)
  return visible ? <Landscape /> : null
}
