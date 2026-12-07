// How busy each venue is, for its chatter (and later, its NPCs). Defaults to "lightly occupied"; multiplayer or the host
// sets it from the real head count. The sound engine reads chatterGainDb() when it adopts venueSounds.json.
import { create } from 'zustand'
import sounds from '../../world/config/audio/venueSounds.json'

export type Occupancy = 'empty' | 'light' | 'busy'
const LEVELS = sounds.occupancy.levels as Record<Occupancy, number>

export const useOccupancy = create<{ level: Record<string, Occupancy>; set: (venue: string, o: Occupancy) => void }>((set) => ({
  level: {},
  set: (venue, o) => set((s) => ({ level: { ...s.level, [venue]: o } })),
}))

export const occupancyOf = (venue: string): Occupancy => useOccupancy.getState().level[venue] ?? (sounds.occupancy.default as Occupancy)

/** dB added to a venue's chatter bed: silent when empty, a little lower when lightly occupied, full when busy. */
export function chatterGainDb(o: Occupancy): number { return LEVELS[o] }

/** How many tables talk and how often (0..1) for the generative crowd (src/audio/crowd.ts). */
export function crowdDensity(o: Occupancy): number { return (sounds.occupancy as unknown as { density: Record<Occupancy, number> }).density[o] }

/** From a head count: 0 = empty, 1-5 = light, more = busy. */
export function occupancyFromCount(n: number): Occupancy { return n <= 0 ? 'empty' : n <= 5 ? 'light' : 'busy' }
