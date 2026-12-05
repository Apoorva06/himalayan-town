// The town's people as data: one CC0 body on the shared skeleton, dressed per LOOK (colours per region, build, hair,
// small attachments). Colours draw on the shared material library's textile palette (Kullu pattu wool, maroon and
// indigo dyes, undyed cream wool, tilla gold). Every look is a stand-in for review; the host and the fairy are
// explicitly "design to be approved".
export type Build = 'man' | 'woman' | 'elder' | 'fairy'
export type Region = 'skin' | 'hair' | 'top' | 'sleeve' | 'bottom' | 'shin' | 'shoe' | 'eye' | 'shawl' | 'lip' | 'scarf'
export type AttachmentId = 'kullu_topi' | 'dhatu' | 'skullcap' | 'beanie' | 'muffler' | 'bun' | 'wings' | 'aura'

export interface Look {
  id: string
  title: string
  group: 'Himachali' | 'Kashmiri' | 'Visitors' | 'Hosts'
  build: Build
  /** standing height in metres */
  height: number
  sleeves: 'long' | 'elbow' | 'short'
  /** trousers, or a garment that covers the thighs (pattu dress, kurta) or reaches the shin (pheran, robe) */
  garment: 'trousers' | 'knee' | 'long'
  hair: 'short' | 'long'
  shawl?: 'short' | 'long'
  /** woven border on the garment (pattu, tilla embroidery on a pheran) */
  border?: boolean
  colours: Partial<Record<Region, string>>
  /** pattern colours: woven band (pattu) or embroidery (tilla) */
  accent: [string, string]
  attach: AttachmentId[]
  /** cap / scarf colours */
  cap?: { body: string; band?: string }
  /** a constant forward stoop (degrees, spread over the spine) */
  stoop?: number
  /** emissive glow (fairy) */
  glow?: string
  status: 'stand-in' | 'design to be approved'
  note: string
}

const SKIN = { warm: '#b07a58', deep: '#8f5e42', fair: '#c99a78', elder: '#a06f52' }

export const LOOKS: Look[] = [
  {
    id: 'chai_maker', title: 'Chai-maker (Mountain Table)', group: 'Himachali', build: 'man', height: 1.7,
    sleeves: 'long', garment: 'trousers', hair: 'short',
    colours: { skin: SKIN.warm, hair: '#1d1814', top: '#4a3a2c', sleeve: '#d9cfbd', bottom: '#3b3934', shin: '#3b3934', shoe: '#2b221b', eye: '#141110', lip: '#7a4636' },
    accent: ['#8a2a2a', '#c99a3a'], attach: ['kullu_topi'], cap: { body: '#cfc6b4', band: '#2f6b3a' },
    status: 'stand-in', note: 'Undyed-wool sadri (waistcoat) over a cream kurta, Kullu topi with a green woven band.',
  },
  {
    id: 'himachali_man', title: 'Himachali man (pattu jacket)', group: 'Himachali', build: 'man', height: 1.69,
    sleeves: 'long', garment: 'trousers', hair: 'short',
    colours: { skin: SKIN.deep, hair: '#191512', top: '#6b5a48', sleeve: '#6b5a48', bottom: '#2f2d2b', shin: '#2f2d2b', shoe: '#231b15', eye: '#141110', lip: '#6e4030' },
    accent: ['#a0322e', '#2e5a8a'], attach: ['kullu_topi'], cap: { body: '#9a9184', band: '#8a2430' },
    status: 'stand-in', note: 'Brown pattu-wool jacket with a woven band; Kullu topi with a maroon band.',
  },
  {
    id: 'postmaster', title: 'Postmaster (Chitthi Ghar)', group: 'Himachali', build: 'man', height: 1.68,
    sleeves: 'long', garment: 'trousers', hair: 'short',
    colours: { skin: SKIN.elder, hair: '#8f8a84', top: '#3c4656', sleeve: '#3c4656', bottom: '#2c2a28', shin: '#2c2a28', shoe: '#2a1f18', eye: '#141110', lip: '#6e4434' },
    accent: ['#c9a24a', '#7a1d1d'], attach: ['kullu_topi', 'muffler'], cap: { body: '#d8d0c0', band: '#6a2a5a' },
    status: 'stand-in', note: 'Older postmaster: navy woollen coat, grey hair, maroon muffler, Kullu topi.',
  },
  {
    id: 'astrologer', title: 'Astrologer (House of Fortune)', group: 'Himachali', build: 'man', height: 1.68,
    sleeves: 'long', garment: 'knee', hair: 'short', shawl: 'long',
    colours: { skin: SKIN.elder, hair: '#a8a29a', top: '#ece4d2', sleeve: '#ece4d2', bottom: '#e3dac6', shin: '#e3dac6', shoe: '#3a2a1e', shawl: '#9c7440', eye: '#141110', lip: '#6e4434' },
    accent: ['#5a2a1e', '#d8b060'], attach: ['kullu_topi'], cap: { body: '#ede6d6', band: '#9c7440' },
    status: 'stand-in', note: 'White kurta to the knee, a saffron-brown pattu shawl with a woven edge.',
  },
  {
    id: 'himachali_woman', title: 'Himachali woman (pattu, dhatu)', group: 'Himachali', build: 'woman', height: 1.58,
    sleeves: 'long', garment: 'knee', hair: 'long', shawl: 'short', border: true,
    colours: { skin: SKIN.warm, hair: '#16110e', top: '#7c2633', sleeve: '#7c2633', bottom: '#3a2e2a', shin: '#3a2e2a', shoe: '#2a1f18', shawl: '#d9ceb8', eye: '#141110', lip: '#8a4a3e' },
    accent: ['#a3262e', '#2f6b3a'], attach: ['dhatu'], cap: { body: '#a3262e' },
    status: 'stand-in', note: 'Maroon pattu dress, cream pattu shawl with red and green woven bands, red dhatu headscarf.',
  },
  {
    id: 'tarot_reader', title: 'Tarot reader (House of Fortune)', group: 'Himachali', build: 'woman', height: 1.6,
    sleeves: 'long', garment: 'long', hair: 'long', shawl: 'long',
    colours: { skin: SKIN.fair, hair: '#1a1411', top: '#2c2440', sleeve: '#2c2440', bottom: '#241d30', shin: '#241d30', shoe: '#1d1612', shawl: '#5b2a3a', eye: '#141110', lip: '#8a4a3e' },
    accent: ['#c9a24a', '#2c2440'], attach: ['dhatu'], cap: { body: '#3a2030' },
    status: 'stand-in', note: 'Deep indigo, a plum shawl with a gold woven border, a dark headscarf.',
  },
  {
    id: 'kashmiri_attendant', title: 'Kashmiri samovar attendant (pheran)', group: 'Kashmiri', build: 'man', height: 1.72,
    sleeves: 'long', garment: 'long', hair: 'short', border: true,
    colours: { skin: SKIN.fair, hair: '#1d1814', top: '#6d5b4a', sleeve: '#6d5b4a', bottom: '#e2dac8', shin: '#e2dac8', shoe: '#2b221b', eye: '#141110', lip: '#7a4636' },
    accent: ['#c89a4a', '#8a5a2a'], attach: ['skullcap'], cap: { body: '#e8e2d4' },
    status: 'stand-in', note: 'Brown wool pheran to the shin with tilla (gold) embroidery at the neck and cuffs, white skullcap.',
  },
  {
    id: 'kashmiri_musician', title: 'Kashmiri musician (pheran)', group: 'Kashmiri', build: 'man', height: 1.7,
    sleeves: 'long', garment: 'long', hair: 'short', border: true,
    colours: { skin: SKIN.warm, hair: '#2a2420', top: '#2f3d4a', sleeve: '#2f3d4a', bottom: '#d8d0bc', shin: '#d8d0bc', shoe: '#2b221b', eye: '#141110', lip: '#7a4636' },
    accent: ['#c8a050', '#5a7a9a'], attach: ['skullcap'], cap: { body: '#3a3030' },
    status: 'stand-in', note: 'Slate-blue pheran with tilla embroidery; dark karakul-style cap.',
  },
  {
    id: 'visitor_woman', title: 'Visitor (winter layers)', group: 'Visitors', build: 'woman', height: 1.62,
    sleeves: 'long', garment: 'trousers', hair: 'long',
    colours: { skin: SKIN.warm, hair: '#2a1d16', top: '#3d5a6e', sleeve: '#3d5a6e', bottom: '#2a2f3a', shin: '#2a2f3a', shoe: '#5a4232', eye: '#141110', lip: '#8a4a3e' },
    accent: ['#d9c7a0', '#c46a3a'], attach: ['beanie', 'muffler'], cap: { body: '#c46a3a' },
    status: 'stand-in', note: 'Padded winter jacket, knitted rust beanie and a cream muffler.',
  },
  {
    id: 'visitor_man', title: 'Visitor (parka)', group: 'Visitors', build: 'man', height: 1.75,
    sleeves: 'long', garment: 'trousers', hair: 'short',
    colours: { skin: SKIN.fair, hair: '#2a2018', top: '#5e6244', sleeve: '#5e6244', bottom: '#33363c', shin: '#33363c', shoe: '#3e2e22', eye: '#141110', lip: '#7a4636' },
    accent: ['#8f2d2d', '#d8cdb4'], attach: ['beanie', 'muffler'], cap: { body: '#5a5a5e' },
    status: 'stand-in', note: 'Olive parka, grey knitted cap, red wool muffler.',
  },
  {
    id: 'barista', title: 'Barista (International Café)', group: 'Visitors', build: 'woman', height: 1.62,
    sleeves: 'long', garment: 'trousers', hair: 'long',
    colours: { skin: SKIN.warm, hair: '#1f1712', top: '#3e2c22', sleeve: '#e0d4bf', bottom: '#2e2a28', shin: '#2e2a28', shoe: '#2a1f18', eye: '#141110', lip: '#8a4a3e' },
    accent: ['#b08a5a', '#e0d4bf'], attach: ['bun'], cap: { body: '#1f1712' },
    status: 'stand-in', note: 'Cream knitted sweater under a dark-brown apron, hair in a bun: the café serves coffee.',
  },
  {
    id: 'elder_host', title: 'Elderly woman host', group: 'Hosts', build: 'elder', height: 1.52,
    sleeves: 'long', garment: 'long', hair: 'long', shawl: 'long', border: true, stoop: 9,
    colours: { skin: SKIN.elder, hair: '#8e8880', top: '#6a2f2a', sleeve: '#6a2f2a', bottom: '#4a2a26', shin: '#4a2a26', shoe: '#2a1f18', shawl: '#e4dccb', eye: '#141110', lip: '#7e4a3e' },
    accent: ['#a3262e', '#2f6b3a'], attach: ['dhatu'], cap: { body: '#7a2e35' },
    status: 'design to be approved', note: 'Stand-in: maroon pattu dress to the shin, cream pattu shawl with woven bands, printed maroon dhatu, grey hair, a gentle stoop.',
  },
  {
    id: 'fairy', title: 'Fairy (Himalayan light spirit)', group: 'Hosts', build: 'fairy', height: 1.56,
    sleeves: 'long', garment: 'long', hair: 'long',
    colours: { skin: '#efdccb', hair: '#f1e2bc', top: '#f4f0fb', sleeve: '#eef0fb', bottom: '#e9e6f6', shin: '#e9e6f6', shoe: '#e9e6f6', eye: '#3a3040', lip: '#c48a7e' },
    accent: ['#d8c27a', '#a8c8e8'], attach: ['wings', 'aura'], glow: '#cfe0ff',
    status: 'design to be approved', note: 'Stand-in: a soft, light-filled spirit, not a cartoon: pale robes that glow faintly (emissive only, no lights), translucent veined wings, a halo of slow motes.',
  },
]

export const LOOK_BY_ID = new Map(LOOKS.map((l) => [l.id, l]))
