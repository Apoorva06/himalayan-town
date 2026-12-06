// A02.5 / ASSET-01 / ASSET-02 / SND-LIC-01: the sound library on disk, the catalogue and the manifest agree;
// licences are allowed; event hooks and the example soundscape only reference real sounds or labelled slots.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import catalogueJson from '../../src/audio/catalogue.json'
import { AUDIO_EVENTS } from '../../src/audio/events'
import { FOOTSTEP_SOUND } from '../../src/audio/policy'
import type { Catalogue, SoundscapeConfig } from '../../src/audio/types'
import example from '../../src/audio/soundscape.example.json'

const cat = catalogueJson as unknown as Catalogue
const ASSETS = path.resolve(__dirname, '../../public/assets')
const ids = new Set(cat.sounds.map((s) => s.id))
const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS, 'assets.manifest.json'), 'utf8')) as { assets: { file: string; license: string; attributionText?: string; source: string; author: string }[] }
const audioEntries = new Map(manifest.assets.filter((a) => a.file.startsWith('audio/')).map((a) => [a.file, a]))

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]))
}

describe('sound library files', () => {
  it('every catalogue variant exists in both formats and has a manifest entry with an allowed licence', () => {
    for (const s of cat.sounds) for (const v of s.variants) for (const ext of ['webm', 'mp3'] as const) {
      const file = `${v.file}.${ext}`
      expect(fs.existsSync(path.join(ASSETS, file)), file).toBe(true)
      expect(fs.statSync(path.join(ASSETS, file)).size).toBe(v.bytes[ext])
      const e = audioEntries.get(file)
      expect(e, `manifest entry for ${file}`).toBeTruthy()
      expect(['CC0-1.0', 'CC-BY-4.0', 'own-work']).toContain(e!.license)
      expect(e!.author.length).toBeGreaterThan(0)
      if (e!.license === 'CC-BY-4.0') expect(e!.attributionText).toMatch(/CC BY 4\.0/)
      if (e!.license !== 'own-work') expect(e!.source).toMatch(/^https:\/\/freesound\.org\//)
    }
  })
  it('every audio file on disk is in the catalogue (no strays)', () => {
    const known = new Set(cat.sounds.flatMap((s) => s.variants.flatMap((v) => [`${v.file}.webm`, `${v.file}.mp3`])))
    for (const f of walk(path.join(ASSETS, 'audio'))) expect(known.has(path.relative(ASSETS, f).split(path.sep).join('/')), f).toBe(true)
  })
  it('loops have sample-accurate loop points inside the file; levels are sane', () => {
    for (const s of cat.sounds) for (const v of s.variants) {
      expect(v.truePeak).toBeLessThanOrEqual(-1)
      if (s.loop) {
        expect(v.loopStart).toBeGreaterThan(0)
        expect(v.loopEnd!).toBeLessThan(v.dur)
        expect(v.loopEnd! - v.loopStart!).toBeGreaterThan(5)
      }
    }
  })
  it('the adrak pool has ≥ 8 strikes per character and ≥ 3 scrapes (TECHNICAL_SPEC §6.2)', () => {
    const n = (id: string) => cat.sounds.find((s) => s.id === id)?.variants.length ?? 0
    expect(n('cafe.adrak.steel')).toBeGreaterThanOrEqual(8)
    expect(n('cafe.adrak.stone')).toBeGreaterThanOrEqual(8)
    expect(n('cafe.adrak.scrape')).toBeGreaterThanOrEqual(3)
  })
  it('music has only labelled, empty placeholder slots', () => {
    for (const s of cat.sounds.filter((x) => x.category === 'music')) {
      expect(s.kind).toBe('slot')
      expect(s.variants).toHaveLength(0)
      expect(s.title).toMatch(/^PLACEHOLDER/)
    }
  })
})

describe('references', () => {
  it('event hooks and footsteps only use catalogue sounds', () => {
    for (const ev of Object.values(AUDIO_EVENTS)) for (const s of ev.sounds) expect(ids.has(s), s).toBe(true)
    for (const s of Object.values(FOOTSTEP_SOUND)) expect(ids.has(s), s).toBe(true)
  })
  it('the example soundscape only uses catalogue sounds and known collections', () => {
    const cfg = example as unknown as SoundscapeConfig
    const beds = [...cfg.outdoor.beds, ...cfg.zones.flatMap((z) => z.beds)].map((b) => b.sound)
    for (const s of [...beds, ...cfg.sources.map((x) => x.sound), ...(cfg.emitters ?? []).map((e) => e.sound)]) expect(ids.has(s), s).toBe(true)
    for (const c of [...(cfg.outdoor.collections ?? []), ...cfg.zones.flatMap((z) => z.collections ?? [])]) expect(c in cat.collections, c).toBe(true)
  })
})
