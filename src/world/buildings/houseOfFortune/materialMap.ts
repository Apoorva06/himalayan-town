/** The House of Fortune's material mapping (pure data, unit-tested): local key -> shared library id + override. */
import type { Override } from '../../../materials/types';

export const VENUE = 'house-of-fortune';

export const MATERIAL_MAP: Record<string, { library: string; override?: Override; note?: string }> = {
  stone: { library: 'stone-wall', override: { tileMetres: 1.1 }, note: 'natural Himalayan grey stone courses' },
  timber: { library: 'deodar-aged', note: 'dark timber courses, beams, rafters' },
  carved: { library: 'wood-polished-walnut', override: { roughness: 0.65 }, note: 'carved pillars, frames, lattice frames' },
  walnut: { library: 'wood-polished-walnut', override: { roughness: 0.6, brightness: 0.9 }, note: 'Kashmiri walnut furniture' },
  boards: { library: 'wood-weathered-exterior', note: 'roof boards, gable boards, ceilings' },
  floor: { library: 'floorboards', note: 'room floors' },
  floorVeranda: { library: 'floorboards', override: { brightness: 0.95 }, note: 'veranda boards, more worn' },
  plaster: { library: 'plaster-lime', note: 'lime-washed inner walls over mud plaster: lighter rooms, warm in lamp light' },
  slate: { library: 'slate-roof' },
  brass: { library: 'brass-antique', note: 'lanterns, bell, fittings, armillary sphere' },
  iron: { library: 'iron-wrought' },
  parchment: { library: 'parchment' },
  ceramic: { library: 'ceramic-earthen' },
  wax: { library: 'candle-wax' },
  leather: { library: 'leather-aged', override: { brightness: 2.6 }, note: 'book bindings, tinted per book (lifted: the spines read too dark in lamp light)' },
  sozni: { library: 'kashmiri-sozni', note: 'Kashmiri embroidery: runners, cushions, wall hanging' },
  kulluShawl: { library: 'kullu-shawl-border' },
  woolCrimson: { library: 'wool-himalayan', override: { tint: '#8f1425' }, note: 'deep burgundy tablecloth (library palette: crimson)' },
  woolIndigo: { library: 'wool-himalayan', override: { tint: '#3d5a80' }, note: 'midnight blue cloth (library palette: winter-blue)' },
  woolForest: { library: 'wool-himalayan', override: { tint: '#4a6a50' }, note: 'forest green runner' },
  cushionBurgundy: { library: 'cushion-upholstery', override: { tint: '#8a5a72' }, note: 'library palette: plum' },
  cushionMadder: { library: 'cushion-upholstery', override: { tint: '#c8705e' } },
  cushionIndigo: { library: 'cushion-upholstery', override: { tint: '#6a7f9a' } },
  cushionMoss: { library: 'cushion-upholstery', override: { tint: '#8a9a6e' } },
  cushionForest: { library: 'cushion-upholstery', override: { tint: '#8a9a6e', brightness: 0.95 } },
  rugPile: { library: 'rug-kashmiri-pile' },
  rugDhurrie: { library: 'rug-dhurrie' },
  cloth: { library: 'wool-himalayan', override: { tint: '#8f1425' }, note: 'draped tablecloth, both sides visible' },
  curtain: { library: 'wool-himalayan', override: { tint: '#8f1425' }, note: 'tied-back veranda curtains, both sides visible' },
};
