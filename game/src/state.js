// The battle itself: the units, whose turn it is, what each command does to them and when the
// causeway is held or lost. Commands change the battle in place and return what happened, so the
// renderer can show it and the autopilot in shots.js can drive the same rules.

import { BATTLES, CLASSES, COLS, MAX_TURNS, POPUP_MS, ROWS } from './config.js';
import { createRandom } from './rng.js';
import { adjacentFoes, inRange, livingOf, strike } from './rules.js';

export function createBattle(seed, mapIndex = 0) {
  const map = BATTLES[mapIndex];
  const tiles = map.rows.map((row) => row.split(''));
  const units = [];
  let id = 0;
  for (const spec of map.player) units.push(makeUnit(id++, spec, 'player'));
  for (const spec of map.enemy) units.push(makeUnit(id++, spec, 'enemy'));
  return {
    seed,
    mapIndex,
    mapName: map.name,
    mapSubtitle: map.subtitle,
    battleCount: BATTLES.length,
    rng: createRandom(seed),
    cols: COLS,
    rows: ROWS,
    tiles,
    units,
    turn: 1,
    maxTurns: MAX_TURNS,
    phase: 'player',
    result: null,
    clock: 0,
    enemyQueue: [],
    popups: [],
    log: [`${map.name}: defeat the Hollow Crown by turn ${MAX_TURNS}.`],
    banner: 'Turn 1: your company moves first',
    stats: { hits: 0, misses: 0, kills: 0, lost: 0, damage: 0 },
  };
}

function makeUnit(id, spec, side) {
  const cls = CLASSES[spec.cls];
  return {
    id,
    side,
    cls: spec.cls,
    name: spec.name,
    x: spec.x,
    y: spec.y,
    hp: cls.hp,
    maxHp: cls.hp,
    alive: true,
    acted: false,
    moved: false,
    braced: false,
    marked: false,
    moveAt: -1000,
    fromX: spec.x,
    fromY: spec.y,
  };
}

export function unitById(battle, id) {
  return battle.units.find((unit) => unit.id === id) || null;
}

export function note(battle, text) {
  battle.log.unshift(text);
  battle.log.length = Math.min(battle.log.length, 6);
}

function popup(battle, x, y, text, color) {
  battle.popups.push({ x, y, text, color, born: battle.clock, ttl: POPUP_MS });
}

/** Move a unit one command: the unit glides from where it stood. Allowed once per turn. */
export function moveUnit(battle, unit, x, y) {
  if (unit.moved || unit.acted) return false;
  unit.fromX = unit.x;
  unit.fromY = unit.y;
  unit.x = x;
  unit.y = y;
  unit.moved = true;
  unit.moveAt = battle.clock;
  return true;
}

/** Wait: the unit's action ends. A Warden that waits braces for its enemies' turn. */
export function waitUnit(battle, unit) {
  if (unit.acted) return false;
  unit.acted = true;
  if (unit.cls === 'warden') {
    unit.braced = true;
    note(battle, `${unit.name} braces behind the shield (+3 defence)`);
  } else {
    note(battle, `${unit.name} holds position`);
  }
  checkEnd(battle);
  return true;
}

/**
 * Strike `target` from where the attacker stands. Returns the events it produced: each blow,
 * the counter if the target survives and can reach back, and the splash of a mage.
 */
export function attack(battle, attacker, target) {
  const events = [];
  if (!inRange(attacker, attacker.x, attacker.y, target.x, target.y)) return events;
  attacker.acted = true;
  swing(battle, attacker, target, 1, events);
  if (target.alive && inRange(target, target.x, target.y, attacker.x, attacker.y)) {
    swing(battle, target, attacker, 1, events);
  }
  if (CLASSES[attacker.cls].splash) {
    for (const foe of adjacentFoes(battle, target, target.side)) {
      if (foe.alive) swing(battle, attacker, foe, 0.5, events);
    }
  }
  checkEnd(battle);
  return events;
}

function swing(battle, source, target, scale, events) {
  const s = strike(battle, source, target, target.x, target.y);
  const damage = Math.max(1, Math.floor(s.damage * scale));
  const roll = battle.rng() * 100;
  const who = source.side === 'player' ? source.name : source.name;
  if (roll < s.hit) {
    target.hp -= damage;
    battle.stats.hits += 1;
    battle.stats.damage += damage;
    popup(battle, target.x, target.y, `-${damage}`, '#ff7a6b');
    note(battle, `${who} hits ${target.name} for ${damage}${s.marked ? ' (marked)' : ''}`);
    events.push({ type: 'hit', target, damage });
    // A Ranger's hit marks its target; any other blow spends the mark.
    target.marked = source.cls === 'ranger' && target.hp > 0;
    if (target.marked) note(battle, `${target.name} is marked: the next blow does +2`);
    if (target.hp <= 0) {
      target.alive = false;
      target.hp = 0;
      if (target.side === 'enemy') battle.stats.kills += 1;
      else battle.stats.lost += 1;
      note(battle, `${target.name} falls`);
      events.push({ type: 'down', target });
    }
  } else {
    battle.stats.misses += 1;
    // Say why: the chance it had, and the cover that cut it down (or the lack of any).
    const cover = s.terrain.evade ? `${s.terrain.name.toLowerCase()} ${s.terrain.evade}% evade` : 'open ground';
    const reason = `${s.hit}%, ${cover}`;
    popup(battle, target.x, target.y, `MISS ${s.hit}%`, '#c9d3e6');
    note(battle, `${who} misses ${target.name} (${reason})`);
    events.push({ type: 'miss', target, reason });
  }
}

/** The player's turn ends; the Hollow Crown's units act one by one, in the order listed. */
export function endPlayerPhase(battle) {
  if (battle.phase !== 'player' || battle.result) return;
  battle.phase = 'enemy';
  battle.enemyQueue = livingOf(battle, 'enemy').map((unit) => unit.id);
  battle.banner = 'Hollow Crown moves';
  for (const unit of battle.units) unit.braced = unit.braced && unit.side === 'player';
}

/** One enemy acts (its move, then its attack). Returns the unit that acted and whether the phase is over. */
export function enemyStep(battle, planFor) {
  while (battle.enemyQueue.length > 0) {
    const unit = unitById(battle, battle.enemyQueue.shift());
    if (!unit || !unit.alive) continue;
    battle.lastActorId = unit.id;
    const plan = planFor(battle, unit);
    if (plan.x !== unit.x || plan.y !== unit.y) {
      unit.fromX = unit.x;
      unit.fromY = unit.y;
      unit.x = plan.x;
      unit.y = plan.y;
      unit.moveAt = battle.clock;
    }
    if (plan.target) {
      const events = attack(battle, unit, plan.target);
      return { actor: unit, events, done: battle.enemyQueue.length === 0 };
    }
    note(battle, `${unit.name} advances`);
    return { actor: unit, events: [], done: battle.enemyQueue.length === 0 };
  }
  return { actor: null, events: [], done: true };
}

/** A new round: the Hollow Crown's turn is over and the company acts again. Losing the turn limit ends the battle. */
export function beginPlayerPhase(battle) {
  battle.turn += 1;
  if (battle.turn > battle.maxTurns && !battle.result) {
    battle.result = 'lost';
    battle.banner = 'The causeway is lost: the turn limit has passed';
    return;
  }
  battle.phase = 'player';
  for (const unit of battle.units) {
    if (unit.side !== 'player') continue;
    unit.acted = false;
    unit.moved = false;
    unit.braced = false;
  }
  battle.banner = `Turn ${battle.turn}: your company acts`;
  checkEnd(battle);
}

export function checkEnd(battle) {
  if (battle.result) return;
  if (livingOf(battle, 'enemy').length === 0) {
    battle.result = 'won';
    battle.banner = 'The Hollow Crown is broken';
  } else if (livingOf(battle, 'player').length === 0) {
    battle.result = 'lost';
    battle.banner = 'Your company has fallen';
  }
}

/** For the shots and for a quick check: run the whole enemy phase at once, the same rules, no pacing. */
export function runEnemyPhaseNow(battle, planFor) {
  endPlayerPhase(battle);
  let guard = 0;
  while (battle.phase === 'enemy' && guard < 20) {
    guard += 1;
    const step = enemyStep(battle, planFor);
    if (step.done) break;
  }
  beginPlayerPhase(battle);
}

