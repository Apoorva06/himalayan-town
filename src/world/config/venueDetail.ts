import type { Box } from '../../physics/collision';
import { MT_OUTER } from './mountainTable';
import { IC_OUTER } from './internationalCafe';

/**
 * Far-away low detail for building interiors (town-wide, T2, 4 Dec 2026). Data only: one entry per venue.
 *
 * From further away than `hideBeyond` metres (camera to the nearest point of the building's footprint), a venue's detailed
 * interior (furniture, props, lamps, boards) is not drawn. Warm "lit window" cards just inside its windows stand in for it,
 * so the street view still shows a lit, lived-in room. Coming back within `showWithin` metres, the interior is drawn again.
 * The gap between the two distances stops it switching back and forth when you stand near the edge. The change is a
 * cross-fade over `fade` seconds behind the cards, so nothing pops. Walls, roof, porch, signs, outdoor lanterns and the
 * lights themselves are never touched. Inside the venue, the full interior is always drawn.
 *
 * Distances are starting values for testing (the user's brief: 18 m to start, not a permanent rule); tune per venue here.
 * Only drawing changes: collision, seats, game state and multiplayer state are untouched (they never read these).
 */
export interface VenueDetailConfig {
  /** Footprint in town coordinates (the distance is measured from the camera to its nearest point). */
  box: Box;
  /** Room id in cameraSpaces (inside it, the full interior is always drawn). */
  room: string;
  showWithin: number;
  hideBeyond: number;
  /** Seconds the window cards take to fade in or out. */
  fade: number;
  /** The window cards' colour at the bottom and the top (the room's average look through a window from the street). */
  card: { bottom: string; top: string };
}
/* Boxes are in the venue's own (native) coordinates; VenueDetail measures from the camera brought into that frame. */

export const VENUE_DETAIL: Record<string, VenueDetailConfig> = {
  // the International café (stabilisation, 7 Dec 2026): its 158k-triangle prop set (books, cups, plants, piano, chairs) is
  // not drawn beyond 30 m and returns within 26 m; the room itself (floor, beams, rugs, lamps, candles, fireplace, counter,
  // shelves) stays, so through its tall glass it still reads as a lit sitting room. No window cards: the room stays drawn.
  internationalCafe: { box: IC_OUTER, room: 'internationalCafe', showWithin: 26, hideBeyond: 30, fade: 0.6, card: { bottom: '#000000', top: '#000000' } },
  mountainTable: { box: MT_OUTER, room: 'mountainTable', showWithin: 18, hideBeyond: 21, fade: 0.6, card: { bottom: '#72503e', top: '#886e53' } }, // measured 4 Dec 2026 (scripts/calibrate-window-cards.mjs)
};
