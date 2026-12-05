/**
 * Arrangement report (layout revision 2, approved 5 Dec 2026): visibility, corridors, overlaps, blocked fronts and the
 * valley rule for the current town (on its ground) and revision 2 (on its own ground). Writes
 * docs/layout/proposal/rev2_rules.json:
 *   node scripts/vitest.mjs tests/unit/town-rules-report.test.ts --reporter=verbose
 * (Revision 1's generator, propose.ts, is kept for the record only; townBuildings.proposal.json now comes from
 * tools/layout/rev2_proposal.py.)
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import data from '../../src/world/config/townBuildings.json';
import suggestedData from '../../src/world/config/townBuildings.proposal.json';
import ground from '../../src/world/config/townGround.json';
import groundRev2 from '../../src/world/config/townGround.proposal.json';
import { parseTownLayout } from '../../src/world/town/layout';
import { RULES, blockedFronts, corridorIntrusions, offValley, overlaps, samplePoints, visibilityScores } from '../../src/world/town/rules';
import type { TownGroundData } from '../../src/world/town/ground';

it('arrangement report: current and revision 2', () => {
  const pct = (v: Record<string, number>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.round(x * 1000) / 10]));
  const out: Record<string, unknown> = {};
  for (const [name, layout, g] of [['current', data, ground], ['revision2', suggestedData, groundRev2]] as const) {
    const b = parseTownLayout(layout);
    const gd = g as unknown as TownGroundData;
    const pts = samplePoints(gd.paths, gd.square.outline);
    const vis = pct(visibilityScores(b, pts));
    const commercial = RULES.commercial.filter((id) => b.some((x) => x.id === id));
    const avg = Math.round(commercial.reduce((s, id) => s + vis[id], 0) / commercial.length * 10) / 10;
    out[name] = {
      walkingPoints: pts.length, visibility: vis, visibilityAverage: avg,
      corridors: corridorIntrusions(b, gd.corridors ?? RULES.corridors),
      overlaps: overlaps(b, gd.paths.filter((p) => !p.name.endsWith('door path'))),
      blockedFronts: blockedFronts(b), offValley: offValley(b),
      // the International café's door and sign face south (its layout angle, -90, is the model's own frame, not its front)
      cafeVisibilityRealFront: pct(visibilityScores(b.map((x) => (x.id === 'international_cafe' ? { ...x, rotationY: 0 } : x)), pts)).international_cafe,
    };
    console.log(name, JSON.stringify(out[name]));
  }
  writeFileSync('docs/layout/proposal/rev2_rules.json', JSON.stringify(out, null, 1) + '\n');
}, 300000);
