// Boot and the one loop. The battle waits for the player; the Hollow Crown's units act one at a time,
// one every 700 ms, so each enemy move and strike can be watched. ?seed=N fixes the hit rolls, and
// ?shot=start|play|end (with &seed=N) stages that scene instead of running the loop, paints it, and
// sets window.__shotReady for a screenshot.

import { BATTLES, COLS, ENEMY_STEP_MS, ROWS } from './config.js';
import { createBattle, attack, beginPlayerPhase, endPlayerPhase, enemyStep, moveUnit, unitById, waitUnit } from './state.js';
import { bestTileFor, forecast, inRange, livingOf, reachableTiles, terrainAt, unitAt } from './rules.js';
import { planEnemy } from './ai.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { FREEZE_AT, stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

// ?map=2 opens the second battle directly (1 is the first).
const mapParam = Number.parseInt(params.get('map') ?? '', 10);
const firstMap = Number.isInteger(mapParam) ? Math.max(0, Math.min(BATTLES.length - 1, mapParam - 1)) : 0;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

let battle = createBattle(seed + firstMap * 101, firstMap);
const ui = {
  selectedId: null,
  hover: null,
  screen: 'start',
  now: 0,
  nextEnemyAt: 0,
  autoEndAt: null,
  selected: null,
  panelUnit: null,
  reach: null,
  target: null,
  forecastLines: [],
};

function selected() {
  const unit = ui.selectedId === null ? null : unitById(battle, ui.selectedId);
  return unit && unit.alive ? unit : null;
}

function reachFor(unit) {
  if (!unit || unit.side !== 'player' || unit.acted) return null;
  if (unit.moved) return new Map([[`${unit.x},${unit.y}`, 0]]);
  return reachableTiles(battle, unit);
}

function say(line) {
  battle.log.unshift(line);
  battle.log.length = Math.min(battle.log.length, 6);
}

function forecastBlock(sel, target, f, how) {
  const lines = [];
  lines.push({
    text: `${sel.name} strikes ${target.name}: ${f.main.hit}% to hit, ${f.main.damage} damage${f.main.marked ? ' (marked +2)' : ''}${f.lethal ? ', lethal' : ''}`,
    weight: 700,
    color: f.lethal ? '#ffd166' : '#eef2f8',
  });
  if (f.counter) {
    lines.push({ text: `Counter from ${target.name}: ${f.counter.hit}% for ${f.counter.damage}`, color: '#93a0b6' });
  } else {
    lines.push({ text: f.lethal ? 'No counter: the target falls' : 'No counter from this range', color: '#93a0b6' });
  }
  lines.push({ text: how, color: '#93a0b6' });
  return lines;
}

/** What the forecast panel says about the tile under the pointer or cursor. */
function previewFor(tile) {
  if (!tile) return [];
  const sel = selected();
  const occupant = unitAt(battle, tile.x, tile.y);
  const terrain = terrainAt(battle, tile.x, tile.y);
  if (sel && occupant && occupant.side !== sel.side && !sel.acted) {
    if (inRange(sel, sel.x, sel.y, occupant.x, occupant.y)) {
      const f = forecast(battle, sel, occupant, sel.x, sel.y);
      return forecastBlock(sel, occupant, f, `Strike from ${terrainAt(battle, sel.x, sel.y).name.toLowerCase()} where it stands`);
    }
    const best = bestTileFor(battle, sel, occupant, reachFor(sel));
    if (best) {
      return forecastBlock(sel, occupant, best.forecast, `Move to the lit tile, then strike`);
    }
    return [{ text: `${occupant.name} is out of reach this turn`, color: '#93a0b6' }];
  }
  const lines = [
    {
      text: `${terrain.name} tile${terrain.evade ? `, ${terrain.evade}% evade` : ''}${terrain.defense ? `, +${terrain.defense} defence` : ''}`,
      weight: 700,
    },
  ];
  if (occupant) {
    lines.push({ text: `${occupant.name}: ${occupant.hp} of ${occupant.maxHp} HP`, color: '#93a0b6' });
  } else if (sel && reachFor(sel) && reachFor(sel).has(`${tile.x},${tile.y}`)) {
    lines.push({ text: 'Walkable: click to move here', color: '#93a0b6' });
  }
  return lines;
}

function doAttack(attacker, target) {
  const events = attack(battle, attacker, target);
  for (const event of events) {
    if (event.type === 'down') battle.banner = `${event.target.name} falls`;
  }
  if (!battle.result && battle.phase === 'player') {
    battle.banner = `${attacker.name} has acted`;
  }
}

function doWait(unit) {
  waitUnit(battle, unit);
  battle.banner = unit.braced ? `${unit.name} braces` : `${unit.name} holds`;
}

function endTurn(now) {
  if (battle.phase !== 'player' || battle.result) return;
  endPlayerPhase(battle);
  ui.selectedId = null;
  ui.autoEndAt = null;
  ui.nextEnemyAt = now + 600;
}

function onTile(x, y) {
  if (battle.result || battle.phase !== 'player' || ui.screen !== 'play') return;
  const occupant = unitAt(battle, x, y);
  const sel = selected();
  if (sel && occupant && occupant.side === 'enemy') {
    if (sel.acted) {
      say(`${sel.name} has already acted this turn`);
      return;
    }
    if (inRange(sel, sel.x, sel.y, x, y)) {
      doAttack(sel, occupant);
      return;
    }
    const best = bestTileFor(battle, sel, occupant, reachFor(sel));
    if (best) {
      moveUnit(battle, sel, best.x, best.y);
      doAttack(sel, occupant);
      return;
    }
    say(`${occupant.name} is out of reach for ${sel.name}`);
    return;
  }
  if (occupant && occupant.side === 'player') {
    ui.selectedId = occupant.id;
    return;
  }
  if (sel && !sel.acted && sel.x === x && sel.y === y) {
    doWait(sel);
    return;
  }
  if (sel && !sel.acted && !sel.moved) {
    const reach = reachableTiles(battle, sel);
    if (reach.has(`${x},${y}`)) {
      moveUnit(battle, sel, x, y);
      battle.banner = `${sel.name} moved: attack an enemy in red range, or wait`;
      return;
    }
  }
  ui.selectedId = null;
}

/** Start battle `mapIndex` of the campaign afresh, on the same seed so a replay rolls the same dice. */
function startBattle(mapIndex) {
  battle = createBattle(seed + mapIndex * 101, mapIndex);
  ui.selectedId = null;
  ui.hover = null;
  ui.screen = 'play';
  ui.autoEndAt = null;
  ui.nextEnemyAt = 0;
  battle.banner = 'Turn 1: your company acts';
}

/** After a result: next battle on a win, the same battle on a loss, the first again when the campaign is done. */
function continueAfterResult() {
  if (battle.result === 'won' && battle.mapIndex + 1 < battle.battleCount) startBattle(battle.mapIndex + 1);
  else startBattle(battle.result === 'won' ? 0 : battle.mapIndex);
}

function moveCursor(dx, dy) {
  const current = ui.hover || { x: 0, y: 5 };
  const next = { x: Math.max(0, Math.min(COLS - 1, current.x + dx)), y: Math.max(0, Math.min(ROWS - 1, current.y + dy)) };
  ui.hover = next;
}

function cycleSelection() {
  const mine = livingOf(battle, 'player').filter((unit) => !unit.acted);
  if (mine.length === 0) return;
  const at = mine.findIndex((unit) => unit.id === ui.selectedId);
  ui.selectedId = mine[(at + 1) % mine.length].id;
}

createInput(canvas, {
  hover(tile) {
    ui.hover = tile;
  },
  tile(x, y) {
    if (ui.screen === 'start') {
      ui.screen = 'play';
      return;
    }
    if (battle.result) {
      continueAfterResult();
      return;
    }
    onTile(x, y);
  },
  endTurn() {
    if (ui.screen === 'start') {
      ui.screen = 'play';
      return;
    }
    endTurn(ui.now);
  },
  key(name) {
    if (ui.screen === 'start') {
      if (name === 'Enter' || name === ' ') ui.screen = 'play';
      return;
    }
    if (name === 'r' || name === 'R') {
      if (battle.result) startBattle(battle.result === 'won' && battle.mapIndex + 1 >= battle.battleCount ? 0 : battle.mapIndex);
      return;
    }
    if ((name === 'n' || name === 'N') && battle.result === 'won' && battle.mapIndex + 1 < battle.battleCount) {
      startBattle(battle.mapIndex + 1);
      return;
    }
    if (battle.result) return;
    if (name === 'ArrowUp') moveCursor(0, -1);
    else if (name === 'ArrowDown') moveCursor(0, 1);
    else if (name === 'ArrowLeft') moveCursor(-1, 0);
    else if (name === 'ArrowRight') moveCursor(1, 0);
    else if (name === 'Enter' || name === ' ') {
      const at = ui.hover || { x: 0, y: 5 };
      onTile(at.x, at.y);
    } else if (name === 'Tab') cycleSelection();
    else if (name === 'Escape') ui.selectedId = null;
    else if (name === 'w' || name === 'W') {
      const sel = selected();
      if (sel && !sel.acted && battle.phase === 'player') doWait(sel);
    } else if (name === 'e' || name === 'E') endTurn(ui.now);
  },
});

function frameState(now) {
  battle.clock = now;
  ui.now = now;
  ui.selected = selected();
  // While the Hollow Crown acts, the panel follows the unit that just moved.
  ui.panelUnit = ui.selected || (battle.phase === 'enemy' ? unitById(battle, battle.lastActorId) : null);
  ui.reach = ui.selected && ui.screen === 'play' ? reachFor(ui.selected) : null;
  const hovered = ui.hover ? unitAt(battle, ui.hover.x, ui.hover.y) : null;
  ui.target = hovered && ui.selected && hovered.side === 'enemy' && !ui.selected.acted ? { x: hovered.x, y: hovered.y } : null;
  ui.forecastLines = ui.screen === 'play' ? previewFor(ui.hover) : [];
  if (battle.phase === 'enemy' && !battle.result) {
    ui.forecastLines = battle.log.slice(0, 3).map((line, i) => ({ text: line, weight: i === 0 ? 700 : 500, color: i === 0 ? '#eef2f8' : '#93a0b6' }));
  }
}

function advance(now) {
  if (battle.result || ui.screen !== 'play') return;
  if (battle.phase === 'enemy') {
    if (now < ui.nextEnemyAt) return;
    if (battle.enemyQueue.length > 0) {
      const step = enemyStep(battle, planEnemy);
      ui.nextEnemyAt = now + ENEMY_STEP_MS;
      if (step.actor) {
        battle.banner = step.events.length > 0 ? `${step.actor.name} strikes` : `${step.actor.name} advances`;
      }
      return;
    }
    beginPlayerPhase(battle);
    ui.nextEnemyAt = 0;
    if (!battle.result) battle.banner = `Turn ${battle.turn}: your company acts`;
    return;
  }
  const mine = livingOf(battle, 'player');
  if (mine.length > 0 && mine.every((unit) => unit.acted)) {
    if (ui.autoEndAt === null) ui.autoEndAt = now + 900;
    if (now >= ui.autoEndAt) endTurn(now);
  }
}

// A read-only view for browser automation and curious players: window.__battle() returns the live battle.
window.__battle = () => battle;

function loop(now) {
  advance(now);
  frameState(now);
  renderer.draw(battle, ui);
  if (status.textContent !== battle.banner) status.textContent = battle.banner;
  requestAnimationFrame(loop);
}

if (shot) {
  battle = stageShot(shot, battle, ui);
  const frozen = FREEZE_AT;
  battle.clock = frozen;
  ui.now = frozen;
  frameState(frozen);
  let painted = 0;
  const paint = () => {
    frameState(frozen);
    renderer.draw(battle, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  ui.screen = 'start';
  requestAnimationFrame(loop);
}
