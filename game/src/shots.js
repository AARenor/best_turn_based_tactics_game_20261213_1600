// The three staged scenes behind ?shot=start, ?shot=play and ?shot=end. Each plays the real rules
// forward from a fresh battle for the same seed, so a seed always gives the same frame: the start
// scene is the briefing over the untouched board, the play scene is the second turn with a unit
// selected and a strike forecast, and the end scene is the battle played out to its result.

import { CLASSES } from './config.js';
import { livingOf, reachableTiles, bestTileFor, inRange, distance } from './rules.js';
import { attack, beginPlayerPhase, createBattle, endPlayerPhase, enemyStep, moveUnit, waitUnit, runEnemyPhaseNow } from './state.js';
import { planEnemy } from './ai.js';

/** A simple, fixed player plan: strike the best target in reach, otherwise close in and brace. */
export function autoPlayerTurn(battle) {
  // The Ranger shoots first, so its mark is on the target before the others strike.
  const order = livingOf(battle, 'player').sort((a, b) => (b.cls === 'ranger') - (a.cls === 'ranger'));
  for (const unit of order) {
    if (battle.result) return;
    if (unit.acted) continue;
    const reach = reachableTiles(battle, unit);
    let best = null;
    for (const foe of livingOf(battle, 'enemy')) {
      const tile = bestTileFor(battle, unit, foe, reach);
      if (tile && (!best || tile.score > best.score)) best = { ...tile, foe };
    }
    if (best) {
      moveUnit(battle, unit, best.x, best.y);
      attack(battle, unit, best.foe);
      if (!unit.acted) waitUnit(battle, unit);
      continue;
    }
    const foes = livingOf(battle, 'enemy');
    let advance = null;
    for (const [k] of reach) {
      const [x, y] = k.split(',').map(Number);
      const nearest = Math.min(...foes.map((foe) => distance(x, y, foe.x, foe.y)));
      if (!advance || nearest < advance.nearest) advance = { x, y, nearest };
    }
    if (advance) moveUnit(battle, unit, advance.x, advance.y);
    waitUnit(battle, unit);
  }
}

/**
 * The Hollow Crown mid-turn: play the company's turns until an enemy has just struck while others
 * are still waiting to act, then stop there with its damage number on the board.
 */
function stageEnemyTurn(battle, ui) {
  for (let round = 0; round < 6 && !battle.result; round += 1) {
    autoPlayerTurn(battle);
    if (battle.result) return;
    endPlayerPhase(battle);
    let strikes = 0;
    while (battle.enemyQueue.length > 0) {
      const step = enemyStep(battle, planEnemy);
      if (step.events.length > 0) strikes += 1;
      if (strikes >= 1 && step.events.length > 0 && battle.enemyQueue.length >= 2) {
        // Freeze here: the blow just landed, two more raiders still to move.
        for (const p of battle.popups) p.born = FREEZE_AT - 320;
        battle.popups = battle.popups.filter((p) => p.born === FREEZE_AT - 320).slice(-3);
        battle.banner = `${step.actor.name} strikes`;
        ui.selectedId = null;
        return;
      }
    }
    beginPlayerPhase(battle);
  }
}

/** The clock the staged scenes freeze at, in ms: main.js paints every shot at this moment. */
export const FREEZE_AT = 5000;

/** A unit that can already strike an enemy from where it stands, with that enemy. */
function strikingPair(battle) {
  // Ranged units first, so the scene shows a longer range overlay.
  const ordered = livingOf(battle, 'player').sort((a, b) => CLASSES[b.cls].range[1] - CLASSES[a.cls].range[1]);
  for (const unit of ordered) {
    if (unit.acted) continue;
    for (const foe of livingOf(battle, 'enemy')) {
      if (inRange(unit, unit.x, unit.y, foe.x, foe.y)) return { unit, foe };
    }
  }
  // Otherwise the unit whose best move-and-strike scores highest, so the forecast names a real plan.
  let pick = null;
  for (const unit of ordered) {
    if (unit.acted) continue;
    const reach = reachableTiles(battle, unit);
    for (const foe of livingOf(battle, 'enemy')) {
      const tile = bestTileFor(battle, unit, foe, reach);
      if (tile && (!pick || tile.score > pick.score)) pick = { unit, foe, score: tile.score };
    }
  }
  return pick ? { unit: pick.unit, foe: pick.foe } : null;
}

/** Play a whole battle with the autopilot on the given seed and return it, finished or at the turn limit. */
function playOut(seed) {
  const battle = createBattle(seed);
  for (let round = 0; round < 16 && !battle.result; round += 1) {
    autoPlayerTurn(battle);
    if (battle.result) break;
    runEnemyPhaseNow(battle, planEnemy);
  }
  battle.popups = [];
  return battle;
}

/**
 * Stage one scene into `ui` and return the battle to draw: `battle` itself, advanced to the scene,
 * or (for the end scene) the first battle from the seeds seed, seed+1, ... that the autopilot wins,
 * so the closing frame is a victory and still the same every run. The caller freezes the clock so
 * every glide has finished and every popup is in its place.
 */
export function stageShot(name, battle, ui) {
  if (name !== 'play' && name !== 'end' && name !== 'enemy') {
    ui.screen = 'start';
    return battle;
  }
  ui.screen = 'play';
  if (name === 'enemy') {
    stageEnemyTurn(battle, ui);
    return battle;
  }
  if (name === 'end') {
    for (let offset = 0; offset < 40; offset += 1) {
      const played = playOut(battle.seed + offset);
      if (played.result === 'won') {
        ui.selectedId = null;
        return played;
      }
    }
    return playOut(battle.seed);
  }
  if (name === 'play') {
    for (let round = 0; round < 4 && !battle.result; round += 1) {
      if (battle.turn >= 2) {
        const pair = strikingPair(battle);
        if (pair) {
          battle.popups = [];
          ui.selectedId = pair.unit.id;
          ui.hover = { x: pair.foe.x, y: pair.foe.y };
          return battle;
        }
      }
      autoPlayerTurn(battle);
      runEnemyPhaseNow(battle, planEnemy);
    }
    battle.popups = [];
    ui.selectedId = null;
  }
  return battle;
}
