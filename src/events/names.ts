// The town's named events: one table shared by animation and sound, so one emit drives both.
//   townBus.emit('wish.bloom', { pos, eventId, origin })
// Names are `area.action`, lower case, dot separated. Every name the sound engine knows (src/audio/events.ts in the
// sound branch, AUDIO_EVENTS) is listed here with the same spelling; animation-only names are added below them.
// A listener ignores names it has no use for, so the sound engine can subscribe to '*' and look names up in its own table.

export interface TownEventDef {
  /** Only the client whose player caused it reacts (own footsteps, UI). Never sent to, or accepted from, the network. */
  localOnly: boolean
  /** Sent to other players (the server relays it with one eventId). Ambient, client-side life is never networked. */
  networked: boolean
  /** Which systems react today: 's' sound, 'a' animation. */
  uses: string
  note: string
}

const net = (uses: string, note: string): TownEventDef => ({ localOnly: false, networked: true, uses, note })
const ambient = (uses: string, note: string): TownEventDef => ({ localOnly: false, networked: false, uses, note })
const local = (uses: string, note: string): TownEventDef => ({ localOnly: true, networked: false, uses, note })

export const TOWN_EVENTS: Record<string, TownEventDef> = {
  // ---- magical signature moments (sound: own-work synthesis) ----
  'fairy.appear': net('s a', 'fairy sparkle in, at pos'),
  'fairy.vanish': net('s a', 'fairy sparkle out'),
  'wish.write': net('s', 'pen on ribbon at the wishing tree'),
  'wish.tie': net('s a', 'ribbon tied on the tree (ritual branch choreography)'),
  'wish.bloom': net('s a', 'light flower opens at the ribbon (ritual branch choreography)'),
  'discovery.found': local('s', 'hidden place found: own cue only'),
  'lantern.light': net('s a', 'match strike + lantern glow ramps up (emissive only, never a new light)'),
  'blessing.give': net('s a', 'garland or tilak blessing at a venue'),
  'closing.bells': net('s', 'closing ceremony bells, town-wide'),
  'closing.glow': net('s a', 'closing ceremony wave of light up the tree; alias ceremony.glow'),
  // ---- venues ----
  'door.open': net('s', 'wooden door'),
  'door.bell': net('s', 'entrance bell'),
  'chair.pull': net('s', 'chair scrape'),
  'cards.shuffle': net('s a', 'games cafe shuffle (avatar clip at integration)'),
  'cards.deal': net('s a', 'games cafe deal'),
  'dice.roll': net('s', 'dice on wood'),
  'carrom.strike': net('s', 'carrom striker'),
  'game.win': net('s', 'small applause'),
  'letter.stamp': net('s a', 'Chitthi Ghar rubber stamp'),
  'letter.seal': net('s a', 'Chitthi Ghar wax seal'),
  'letter.open': net('s', 'envelope'),
  'fortune.bell': net('s', 'brass bell at the House of Fortune'),
  'fortune.parakeet': net('s a', "Mithu's call (also fired by the pick-card sequence)"),
  'fortune.shuffle': net('s a', 'tarot reader shuffles'),
  'fortune.pick': net('s a', 'Mithu pulls a card (pick-card sequence); data.cardId'),
  'fortune.wings': local('s a', 'Mithu takes off or lands (wing flutter), inside his fortune sequence'),
  'performance.applause': net('s a', 'audience applause'),
  'temple.bell': net('s a', 'temple bell rung (bell swing animation)'),
  // ---- interface (never networked) ----
  'ui.click': local('s', 'UI'),
  'ui.confirm': local('s', 'UI'),
  'ui.toggle': local('s', 'UI'),
  // ---- animation-only names (sound may add layers later under the same names) ----
  'mithu.pick.start': net('a', 'server starts the pick-card sequence; data.startAt = shared start time'),
  'mithu.pick.end': net('a', 'Mithu back on the perch with the card'),
  'birds.lift': ambient('a', 'a flock lifts off a roof (sound: wing flutter, later)'),
  'birds.settle': ambient('a', 'the flock lands again'),
  'chime.ring': ambient('s a', 'wind chimes struck by a rising gust (data.note, data.strength)'),
  'snow.puff': ambient('a', 'snow slides off a branch or roof edge (sound: soft slump, later)'),
  'fire.stoke': net('a', 'a log added: flame flare + ember burst'),
  // ---- markers inside avatar clips (local: every client plays the clip itself from the synced state + start time) ----
  'foot.plant': local('s a', 'a foot lands in walk, run and dance clips (sound engine: onFootstep hook)'),
  'hands.clap': local('s a', 'hands meet in the clap clip (sound: one clap; crowds use performance.applause)'),
  'chai.strike': local('s a', 'pestle strikes ginger (adrak kutna): the sound branch chai cycle strike'),
  'chai.scrape': local('s a', 'pestle grinds ginger: chai cycle scrape'),
  'chai.kettle': local('s a', 'spices / tea into the pot: chai cycle kettle'),
  'chai.cup': local('s a', 'a cup set down or served: chai cycle cup'),
  'pour.start': local('s a', 'chai or kahwa starts to pour (kettle, samovar): chai cycle pour'),
  'pour.end': local('s a', 'the pour stops'),
  'coffee.tamp': local('s a', 'espresso tamp at the International cafe'),
  'door.close': net('s a', 'a wooden door closes (pairs with door.open)'),
  'santoor.strike': local('s a', 'santoor mallet strikes (one note; the sound engine picks from the santoor set)'),
  'guitar.strum': local('s a', 'a strum'),
  'dhol.beat': local('s a', 'a dhol beat (data.side R = stick / bass, L = palm)'),
  'poetry.couplet': local('s a', 'the second line of a couplet lands: the moment for "Wah!"'),
  'audience.wah': local('s a', 'an audience member says "Wah!" (TL.6)'),
  'performance.bow': local('s a', 'a performer bows'),
  'token.draw': local('s a', 'the host draws a token'),
  'page.turn': local('s a', 'a page turns'),
  'paper.fold': local('s a', 'paper folded'),
  'wax.drip': local('s a', 'sealing wax drips'),
  'letter.give': local('s a', 'a letter handed over'),
  'letter.post': local('s a', 'a letter drops into the letterbox'),
  'tarot.spread': local('s a', 'the cards are spread across the cloth'),
  'tarot.select': local('s a', 'the visitor touches a card'),
  'card.flip': local('s a', 'a card is turned over'),
  'card.pick': local('s a', 'a card picked up'),
  'card.place': local('s a', 'a card placed'),
  'piece.place': local('s a', 'a game piece placed'),
  'flowers.offer': local('s a', 'flowers offered at the shrine'),
  'cup.sip': local('s a', 'a sip in the drinking clip'),
}

/** Older or branch-local spellings mapped to the shared name. The ritual branch's 'ceremony.glow' is 'closing.glow'. */
export const EVENT_ALIASES: Record<string, string> = {
  'ceremony.glow': 'closing.glow',
}

export const canonicalEventName = (name: string): string => EVENT_ALIASES[name] ?? name
