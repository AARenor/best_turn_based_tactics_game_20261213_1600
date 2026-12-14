// The Hollow Crown's plan for one unit on its turn: the tile and the target that score best from
// the same forecast the player sees, or, when nothing is in reach, the cover that closes in on the
// nearest of the company. Pure: it reads the battle and returns a plan that state.js applies.

import { bestTileFor, distance, livingOf, reachableTiles, terrainAt } from './rules.js';

export function planEnemy(battle, unit) {
  const foes = livingOf(battle, 'player');
  if (foes.length === 0) return { x: unit.x, y: unit.y, target: null };
  const reach = reachableTiles(battle, unit);

  let best = null;
  for (const foe of foes) {
    const tile = bestTileFor(battle, unit, foe, reach);
    if (tile && (!best || tile.score > best.score)) best = { x: tile.x, y: tile.y, score: tile.score, target: foe };
  }
  if (best) return { x: best.x, y: best.y, target: best.target };

  let advance = null;
  for (const [k] of reach) {
    const [x, y] = k.split(',').map(Number);
    const nearest = Math.min(...foes.map((foe) => distance(x, y, foe.x, foe.y)));
    const cover = terrainAt(battle, x, y);
    const score = -nearest + cover.defense * 0.3 + cover.evade * 0.01;
    if (!advance || score > advance.score) advance = { x, y, score };
  }
  return { x: advance.x, y: advance.y, target: null };
}
