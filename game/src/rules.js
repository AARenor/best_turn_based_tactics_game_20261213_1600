// The rules of the causeway, with no drawing and no timing: where a unit can walk, whether a blow
// lands, how hard it hits, and what a player is told before committing to it. Every function here
// reads the battle and returns numbers or new positions; state.js applies them.

import { BASE_HIT, BRACE_BONUS, CLASSES, MARK_BONUS, MAX_HIT, MIN_HIT, TERRAIN_BY_CODE, COLS, ROWS } from './config.js';

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

export function terrainAt(battle, x, y) {
  return TERRAIN_BY_CODE[battle.tiles[y][x]];
}

export function unitAt(battle, x, y) {
  return battle.units.find((unit) => unit.alive && unit.x === x && unit.y === y) || null;
}

export function livingOf(battle, side) {
  return battle.units.filter((unit) => unit.alive && unit.side === side);
}

export function distance(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/** True when `unit` standing on (x, y) can strike the tile (tx, ty) with its range. */
export function inRange(unit, x, y, tx, ty) {
  const d = distance(x, y, tx, ty);
  const [low, high] = CLASSES[unit.cls].range;
  return d >= low && d <= high;
}

/**
 * Every tile the unit can end its move on, with the movement it spends to get there. Allies can be
 * walked through, enemies cannot, and no unit can end on a tile another unit holds (its own tile
 * always counts, so it can stay where it is).
 */
export function reachableTiles(battle, unit) {
  const costs = new Map();
  const key = (x, y) => `${x},${y}`;
  costs.set(key(unit.x, unit.y), 0);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  const budget = CLASSES[unit.cls].mov;
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const current = frontier.shift();
    if (current.cost > costs.get(key(current.x, current.y))) continue;
    for (const [dx, dy] of STEPS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(battle, nx, ny);
      if (!terrain.passable) continue;
      const other = unitAt(battle, nx, ny);
      if (other && other.side !== unit.side) continue;
      const cost = current.cost + terrain.cost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (costs.has(k) && costs.get(k) <= cost) continue;
      costs.set(k, cost);
      frontier.push({ x: nx, y: ny, cost });
    }
  }
  const reach = new Map();
  for (const [k, cost] of costs) {
    const [x, y] = k.split(',').map(Number);
    if (x === unit.x && y === unit.y) reach.set(k, cost);
    else if (!unitAt(battle, x, y)) reach.set(k, cost);
  }
  return reach;
}

/** Keep a hit chance inside the band a player can always read (never certain, never hopeless). */
function clampHit(value) {
  return Math.max(MIN_HIT, Math.min(MAX_HIT, value));
}

/**
 * One blow from `source` against `target` standing on (tx, ty): its chance to land, the damage it
 * does and the terrain that made the difference. Used for the player's preview and the real roll.
 */
export function strike(battle, source, target, tx, ty) {
  const terrain = terrainAt(battle, tx, ty);
  const defence = CLASSES[target.cls].def + terrain.defense + (target.braced ? BRACE_BONUS : 0);
  return {
    hit: clampHit(BASE_HIT - terrain.evade),
    damage: Math.max(1, CLASSES[source.cls].atk - defence + (target.marked ? MARK_BONUS : 0)),
    marked: Boolean(target.marked),
    terrain,
  };
}

/** The preview a player sees before committing: the main blow, a counter if it survives, and splash. */
export function forecast(battle, attacker, target, fromX, fromY) {
  const main = strike(battle, attacker, target, target.x, target.y);
  const lethal = main.damage >= target.hp;
  const counter =
    !lethal && inRange(target, target.x, target.y, fromX, fromY)
      ? strike(battle, target, { ...attacker, x: fromX, y: fromY }, fromX, fromY)
      : null;
  const splash = CLASSES[attacker.cls].splash
    ? adjacentFoes(battle, target, attacker.side === 'player' ? 'enemy' : 'player')
    : [];
  return { main, lethal, counter, splash, fromX, fromY };
}

/** Living units of `side` standing beside `unit`: the tiles a mage's burst also reaches. */
export function adjacentFoes(battle, unit, side) {
  return battle.units.filter(
    (other) => other.alive && other.side === side && other !== unit && distance(other.x, other.y, unit.x, unit.y) === 1,
  );
}

/**
 * The best tile from which `attacker` can strike `target` this turn, scored from the preview: the
 * damage it deals, a kill, the counter it risks and the cover the tile gives. Null when none is in reach.
 */
export function bestTileFor(battle, attacker, target, reach) {
  let best = null;
  for (const [k] of reach) {
    const [x, y] = k.split(',').map(Number);
    if (!inRange(attacker, x, y, target.x, target.y)) continue;
    const f = forecast(battle, attacker, target, x, y);
    const score = scoreForecast(f, x, y, battle);
    if (!best || score > best.score) best = { x, y, score, forecast: f };
  }
  return best;
}

/** How much a forecast is worth to the side that makes it: landed damage, kills, counters risked. */
export function scoreForecast(f, x, y, battle) {
  let score = (f.main.hit * f.main.damage) / 100;
  if (f.lethal) score += 4;
  score += f.splash.length * 1.5;
  if (f.counter) score -= (f.counter.hit * f.counter.damage) / 100 * 0.6;
  score += terrainAt(battle, x, y).defense * 0.5 + terrainAt(battle, x, y).evade * 0.02;
  return score;
}
