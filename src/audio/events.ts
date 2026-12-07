// Named audio event hooks (the town's signature sounds). Animations and interactions call
//   audio.emit('wish.bloom', { pos, eventId, origin })
// without knowing which files play. Venues and animations can be built later against these names.
import type { BusName } from './types'

export interface AudioEventDef {
  /** Sound ids played together (layers); pools pick a variant without repetition. */
  sounds: string[]
  bus: BusName
  /** Positional (PannerNode at pos) or flat (UI, the listener's own actions). */
  positional: boolean
  /** Played only by the client whose player caused it (own footsteps, UI). */
  localOnly: boolean
  gainDb?: number
}

export const AUDIO_EVENTS: Record<string, AudioEventDef> = {
  // magical signature sounds (own-work synthesis; replaceable after review)
  'fairy.appear': { sounds: ['magic.fairy.appear'], bus: 'interaction', positional: true, localOnly: false },
  'fairy.vanish': { sounds: ['magic.fairy.vanish'], bus: 'interaction', positional: true, localOnly: false },
  'wish.write': { sounds: ['magic.wish.write'], bus: 'interaction', positional: true, localOnly: false, gainDb: -3 },
  'wish.tie': { sounds: ['ritual.cloth.tie'], bus: 'interaction', positional: true, localOnly: false },
  'wish.bloom': { sounds: ['magic.wish.bloom'], bus: 'interaction', positional: true, localOnly: false },
  'discovery.found': { sounds: ['magic.discovery'], bus: 'interaction', positional: false, localOnly: true },
  'lantern.light': { sounds: ['fire.match.strike', 'magic.lantern.glow'], bus: 'interaction', positional: true, localOnly: false },
  'blessing.give': { sounds: ['magic.blessing'], bus: 'interaction', positional: true, localOnly: false },
  'closing.bells': { sounds: ['magic.closing.bells'], bus: 'interaction', positional: false, localOnly: false },
  'closing.glow': { sounds: ['magic.closing.glow'], bus: 'interaction', positional: false, localOnly: false },
  // venues
  'door.open': { sounds: ['cafe.door.wood'], bus: 'ambient', positional: true, localOnly: false },
  'door.bell': { sounds: ['bell.entrance'], bus: 'ambient', positional: true, localOnly: false },
  'chair.pull': { sounds: ['cafe.chair.wood'], bus: 'ambient', positional: true, localOnly: false },
  'cards.shuffle': { sounds: ['games.cards.shuffle'], bus: 'interaction', positional: true, localOnly: false },
  'cards.deal': { sounds: ['games.cards.deal'], bus: 'interaction', positional: true, localOnly: false },
  'dice.roll': { sounds: ['games.dice.wood'], bus: 'interaction', positional: true, localOnly: false },
  'carrom.strike': { sounds: ['games.carrom'], bus: 'interaction', positional: true, localOnly: false },
  'game.win': { sounds: ['games.applause.small'], bus: 'interaction', positional: true, localOnly: false, gainDb: -4 },
  'letter.stamp': { sounds: ['letters.stamp'], bus: 'interaction', positional: true, localOnly: false },
  'letter.seal': { sounds: ['letters.wax.seal'], bus: 'interaction', positional: true, localOnly: false },
  'letter.open': { sounds: ['letters.envelope'], bus: 'interaction', positional: true, localOnly: false },
  'fortune.bell': { sounds: ['bell.brass.small'], bus: 'interaction', positional: true, localOnly: false },
  'fortune.parakeet': { sounds: ['fortune.parakeet'], bus: 'ambient', positional: true, localOnly: false },
  'fortune.shuffle': { sounds: ['games.cards.shuffle'], bus: 'interaction', positional: true, localOnly: false },
  'fortune.pick': { sounds: ['games.cards.deal'], bus: 'interaction', positional: true, localOnly: false },
  'performance.applause': { sounds: ['venue.applause.audience'], bus: 'ambient', positional: true, localOnly: false },
  'temple.bell': { sounds: ['bell.temple'], bus: 'ambient', positional: true, localOnly: false },
  // interface (never networked)
  'ui.click': { sounds: ['ui.click'], bus: 'interaction', positional: false, localOnly: true },
  'ui.confirm': { sounds: ['ui.confirm'], bus: 'interaction', positional: false, localOnly: true },
  'ui.toggle': { sounds: ['ui.toggle'], bus: 'interaction', positional: false, localOnly: true },
}
