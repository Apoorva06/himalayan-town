// Animated objects and effects previewed in the gallery (P2-P4 items that are not body clips). Each entry: a small
// scene driven by the gallery clock (time.objectTime), its loop duration, a framing preset and event markers.
import type { ComponentType } from 'react'

export interface ObjectClock { objectTime: number; objectDuration: number; playing: boolean; speed: number }
export interface ObjectPreview {
  Component: ComponentType<{ time: ObjectClock }>
  duration: number
  frame?: string
  markers?: { t: number; event: string }[]
}

export const OBJECT_PREVIEWS: Record<string, ObjectPreview> = {}
