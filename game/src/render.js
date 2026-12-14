// Everything the player sees, drawn on one canvas: the terrain and grid, the move and attack
// overlays (translucent, so the board stays readable under them), the units with their silhouettes,
// the turn-order strip, the floating damage numbers and the MISS notes, the side panel with the
// selected unit and the forecast, and the start and end screens.

import {
  BOARD_X,
  BOARD_Y,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CLASSES,
  COLS,
  END_BUTTON,
  GLIDE_MS,
  HINT_Y,
  MAX_TURNS,
  PANEL,
  ROWS,
  TILE,
} from './config.js';
import { inRange, inBounds, livingOf, terrainAt, unitAt } from './rules.js';

const C = {
  ink: '#0a0d13',
  topBar: '#0e1420',
  panel: '#131a27',
  panelEdge: '#2b3950',
  text: '#eef2f8',
  dim: '#93a0b6',
  blue: '#4ea8ff',
  blueDark: '#2c6fc7',
  red: '#ef5b4b',
  redDark: '#b53a2d',
  gold: '#ffd166',
  good: '#7fd98a',
  cream: '#f5f0e2',
};
const FONT = 'system-ui, "DejaVu Sans", Arial, sans-serif';

function ease(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

function text(ctx, value, x, y, { size = 14, weight = 400, color = C.text, align = 'left', baseline = 'alphabetic' } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(value, x, y);
}

function tileRect(x, y) {
  return { x: BOARD_X + x * TILE, y: BOARD_Y + y * TILE, size: TILE };
}

function tileCentre(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}

/** Where a unit is drawn: between its last tile and its current one while it glides. */
function unitDrawPos(unit, now) {
  const t = Math.max(0, Math.min(1, (now - unit.moveAt) / GLIDE_MS));
  const e = ease(t);
  const x = unit.fromX + (unit.x - unit.fromX) * e;
  const y = unit.fromY + (unit.y - unit.fromY) * e;
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}

function drawTerrainTile(ctx, code, x, y) {
  const r = tileRect(x, y);
  const { px, py } = tileCentre(x, y);
  if (code === 'f') {
    ctx.fillStyle = '#21422c';
    ctx.fillRect(r.x, r.y, r.size, r.size);
    for (const [ox, oy] of [[-11, -2], [4, -9], [-3, 9], [12, 8]]) {
      ctx.fillStyle = '#2f5e3b';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - 10);
      ctx.lineTo(px + ox - 7, py + oy + 4);
      ctx.lineTo(px + ox + 7, py + oy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4a3324';
      ctx.fillRect(px + ox - 1, py + oy + 4, 2, 4);
    }
  } else if (code === 'h') {
    ctx.fillStyle = '#6e5b3f';
    ctx.fillRect(r.x, r.y, r.size, r.size);
    ctx.fillStyle = '#8c7553';
    ctx.beginPath();
    ctx.ellipse(px, py + 12, 25, 15, 0, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,0.35)';
    ctx.beginPath();
    ctx.moveTo(px - 10, py + 2);
    ctx.lineTo(px + 2, py - 4);
    ctx.stroke();
  } else if (code === '~') {
    ctx.fillStyle = '#2a5f85';
    ctx.fillRect(r.x, r.y, r.size, r.size);
    ctx.strokeStyle = 'rgba(160,210,240,0.55)';
    ctx.lineWidth = 1.5;
    for (const oy of [-8, 8]) {
      ctx.beginPath();
      ctx.moveTo(px - 14, py + oy);
      ctx.quadraticCurveTo(px - 7, py + oy - 4, px, py + oy);
      ctx.quadraticCurveTo(px + 7, py + oy + 4, px + 14, py + oy);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (code === '#') {
    ctx.fillStyle = '#5a5f6c';
    ctx.fillRect(r.x, r.y, r.size, r.size);
    ctx.strokeStyle = 'rgba(20,22,28,0.45)';
    for (let row = 0; row < 4; row += 1) {
      const yy = r.y + 4 + row * 13;
      ctx.beginPath();
      ctx.moveTo(r.x, yy);
      ctx.lineTo(r.x + r.size, yy);
      ctx.stroke();
      const offset = row % 2 === 0 ? 14 : 6;
      ctx.beginPath();
      ctx.moveTo(r.x + offset, yy);
      ctx.lineTo(r.x + offset, yy + 13);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = (x + y) % 2 === 0 ? '#4b6b45' : '#446341';
    ctx.fillRect(r.x, r.y, r.size, r.size);
    ctx.fillStyle = 'rgba(180,220,150,0.22)';
    for (const [dx, dy] of [[-16, 10], [12, -12], [-6, -16], [16, 14]]) {
      ctx.fillRect(px + dx, py + dy, 2, 2);
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.size - 1, r.size - 1);
}

function drawBoard(ctx, battle, ui) {
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      drawTerrainTile(ctx, battle.tiles[y][x], x, y);
    }
  }
  // Overlays sit under the units and stay translucent: the board shows through them.
  if (ui.selected && ui.selected.alive && !ui.selected.acted) {
    const unit = ui.selected;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!inRange(unit, unit.x, unit.y, x, y) || (x === unit.x && y === unit.y)) continue;
        if (!inBounds(x, y) || !terrainAt(battle, x, y).passable) continue;
        const r = tileRect(x, y);
        const foe = unitAt(battle, x, y);
        const hitsFoe = Boolean(foe && foe.side === 'enemy');
        // Range is an outline with a faint wash, so the terrain stays readable under it.
        ctx.fillStyle = hitsFoe ? 'rgba(239,91,75,0.38)' : 'rgba(239,91,75,0.07)';
        ctx.fillRect(r.x + 1, r.y + 1, r.size - 2, r.size - 2);
        ctx.strokeStyle = hitsFoe ? 'rgba(255,120,100,0.95)' : 'rgba(255,110,90,0.75)';
        ctx.lineWidth = 2;
        ctx.strokeRect(r.x + 5, r.y + 5, r.size - 10, r.size - 10);
        ctx.lineWidth = 1;
      }
    }
  }
  if (ui.reach && ui.selected && !ui.selected.moved) {
    for (const [k] of ui.reach) {
      const [x, y] = k.split(',').map(Number);
      if (x === ui.selected.x && y === ui.selected.y) continue;
      const r = tileRect(x, y);
      ctx.fillStyle = 'rgba(90,175,255,0.2)';
      ctx.fillRect(r.x + 1, r.y + 1, r.size - 2, r.size - 2);
      ctx.strokeStyle = 'rgba(170,225,255,0.95)';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 2, r.y + 2, r.size - 4, r.size - 4);
      ctx.lineWidth = 1;
    }
  }
  if (ui.target) {
    const r = tileRect(ui.target.x, ui.target.y);
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 3;
    ctx.strokeRect(r.x + 3, r.y + 3, r.size - 6, r.size - 6);
    ctx.lineWidth = 1;
  }
  if (ui.hover) {
    const r = tileRect(ui.hover.x, ui.hover.y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x + 2, r.y + 2, r.size - 4, r.size - 4);
    ctx.lineWidth = 1;
  }
  if (ui.selected && ui.selected.alive) {
    const r = tileRect(ui.selected.x, ui.selected.y);
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 3;
    ctx.strokeRect(r.x + 3, r.y + 3, r.size - 6, r.size - 6);
    ctx.lineWidth = 1;
  }
  ctx.strokeStyle = '#0a0d13';
  ctx.lineWidth = 3;
  ctx.strokeRect(BOARD_X - 1.5, BOARD_Y - 1.5, COLS * TILE + 3, ROWS * TILE + 3);
  ctx.lineWidth = 1;
}

/** Silhouettes drawn in cream on each unit's base, so classes read apart at a glance. */
function drawSilhouette(ctx, cls, cx, cy) {
  ctx.strokeStyle = C.cream;
  ctx.fillStyle = C.cream;
  ctx.lineWidth = 2.5;
  if (cls === 'warden') {
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 8);
    ctx.lineTo(cx + 8, cy - 8);
    ctx.lineTo(cx + 8, cy + 1);
    ctx.quadraticCurveTo(cx + 6, cy + 9, cx, cy + 11);
    ctx.quadraticCurveTo(cx - 6, cy + 9, cx - 8, cy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2a2f3a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx, cy + 7);
    ctx.stroke();
  } else if (cls === 'ranger') {
    ctx.beginPath();
    ctx.arc(cx - 3, cy, 11, -1.2, 1.2);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 3 + 11 * Math.cos(-1.2), cy + 11 * Math.sin(-1.2));
    ctx.lineTo(cx - 3 + 11 * Math.cos(1.2), cy + 11 * Math.sin(1.2));
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy);
    ctx.lineTo(cx + 11, cy);
    ctx.stroke();
  } else if (cls === 'mage') {
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy + 11);
    ctx.lineTo(cx + 4, cy - 6);
    ctx.stroke();
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.arc(cx + 5, cy - 9, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (cls === 'brute') {
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 10, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 5);
    ctx.lineTo(cx - 11, cy - 13);
    ctx.lineTo(cx - 2, cy - 8);
    ctx.closePath();
    ctx.moveTo(cx + 7, cy - 5);
    ctx.lineTo(cx + 11, cy - 13);
    ctx.lineTo(cx + 2, cy - 8);
    ctx.closePath();
    ctx.fill();
  } else if (cls === 'skirmisher') {
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 8);
    ctx.lineTo(cx + 8, cy - 8);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 1);
    ctx.lineTo(cx + 1, cy + 6);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 10, 7, 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 8, cy + 6, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = 1;
}

function drawUnits(ctx, battle, ui) {
  for (const unit of battle.units) {
    if (!unit.alive) continue;
    const { px, py } = unitDrawPos(unit, ui.now);
    const isPlayer = unit.side === 'player';
    ctx.save();
    if (isPlayer && unit.acted) ctx.globalAlpha = 0.5;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(px, py + 19, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isPlayer ? C.blueDark : C.redDark;
    ctx.beginPath();
    ctx.arc(px, py, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isPlayer ? C.blue : C.red;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.lineWidth = 1;
    drawSilhouette(ctx, unit.cls, px, py);
    const bar = 36;
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(px - bar / 2 - 1, py + 24, bar + 2, 7);
    ctx.fillStyle = isPlayer ? C.good : '#f2b950';
    ctx.fillRect(px - bar / 2, py + 25, (bar * unit.hp) / unit.maxHp, 5);
    if (unit.braced) {
      ctx.strokeStyle = C.gold;
      ctx.beginPath();
      ctx.arc(px, py, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (unit.marked) {
      // A gold crosshair above the head: the next blow on this unit does extra damage.
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px + 15, py - 17, 6, 0, Math.PI * 2);
      ctx.moveTo(px + 15, py - 25);
      ctx.lineTo(px + 15, py - 9);
      ctx.moveTo(px + 7, py - 17);
      ctx.lineTo(px + 23, py - 17);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPopups(ctx, battle, now) {
  for (const p of battle.popups) {
    const age = now - p.born;
    if (age < 0 || age > p.ttl) continue;
    const t = age / p.ttl;
    const { px, py } = tileCentre(p.x, p.y);
    const rise = t * 26;
    const isMiss = p.text.startsWith('MISS');
    ctx.save();
    ctx.globalAlpha = 1 - t * 0.85;
    ctx.font = `800 ${isMiss ? 15 : 24}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0a0d13';
    ctx.strokeText(p.text, px, py - 26 - rise);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, px, py - 26 - rise);
    ctx.restore();
  }
}

function drawTopBar(ctx, battle) {
  ctx.fillStyle = C.topBar;
  ctx.fillRect(0, 0, CANVAS_WIDTH, 64);
  ctx.fillStyle = C.panelEdge;
  ctx.fillRect(0, 64, CANVAS_WIDTH, 2);
  text(ctx, battle.mapName, 40, 34, { size: 24, weight: 800, color: C.text });
  text(ctx, `Battle ${battle.mapIndex + 1} of ${battle.battleCount}  ·  Turn ${Math.min(battle.turn, battle.maxTurns)} of ${battle.maxTurns}  ·  ${battle.mapSubtitle}`, 40, 55, { size: 14, color: C.dim });
  const playerTurn = battle.phase === 'player' && !battle.result;
  const label = battle.result ? 'BATTLE OVER' : playerTurn ? 'YOUR TURN' : 'HOLLOW CREWN MOVES';
  text(ctx, label, 984, 33, { size: 17, weight: 800, color: playerTurn || battle.result ? C.blue : C.red, align: 'right' });
  const mine = livingOf(battle, 'player').length;
  const theirs = livingOf(battle, 'enemy').length;
  text(ctx, `Your company ${mine} standing  ·  Hollow Crown ${theirs} left`, 984, 55, { size: 14, color: C.dim, align: 'right' });
}

/** The turn order: every living unit in the order it acts this round. The unit acting now is ringed in gold. */
function drawTurnOrder(ctx, battle, ui) {
  text(ctx, 'TURN ORDER', 40, 90, { size: 12, weight: 800, color: C.dim });
  const order = [...livingOf(battle, 'player'), ...livingOf(battle, 'enemy')];
  let x = 132;
  for (const unit of order) {
    const isPlayer = unit.side === 'player';
    const done = isPlayer ? unit.acted : !battle.enemyQueue.includes(unit.id) && battle.phase === 'enemy';
    const acting = battle.phase === 'enemy' && battle.enemyQueue[0] === unit.id;
    ctx.save();
    ctx.globalAlpha = done ? 0.42 : 1;
    ctx.fillStyle = isPlayer ? C.blueDark : C.redDark;
    ctx.fillRect(x, 74, 86, 28);
    if (acting || (isPlayer && battle.phase === 'player' && ui.selected === unit)) {
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, 75.5, 83, 25);
      ctx.lineWidth = 1;
    }
    text(ctx, unit.name, x + 43, 92, { size: 13, weight: 800, color: '#ffffff', align: 'center' });
    ctx.restore();
    x += 90;
  }
}

function drawStatusLine(ctx, battle) {
  text(ctx, battle.banner, 40, 572, { size: 16, weight: 700, color: C.gold });
}

function drawPanel(ctx, battle, ui) {
  const { x, y, width } = PANEL;
  const card = (cy, h) => {
    ctx.fillStyle = C.panel;
    ctx.fillRect(x, cy, width, h);
    ctx.strokeStyle = C.panelEdge;
    ctx.strokeRect(x + 0.5, cy + 0.5, width - 1, h - 1);
  };

  // Selected unit.
  card(y, 128);
  const sel = ui.panelUnit || ui.selected;
  if (sel && sel.alive) {
    const cls = CLASSES[sel.cls];
    text(ctx, sel.name, x + 14, y + 26, { size: 19, weight: 800, color: sel.side === 'player' ? C.blue : C.red });
    text(ctx, cls.label, x + width - 14, y + 26, { size: 14, weight: 700, color: C.dim, align: 'right' });
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(x + 14, y + 36, width - 28, 10);
    ctx.fillStyle = sel.side === 'player' ? C.good : '#f2b950';
    ctx.fillRect(x + 14, y + 37, ((width - 28) * sel.hp) / sel.maxHp, 8);
    text(ctx, `HP ${sel.hp} / ${sel.maxHp}`, x + 14, y + 62, { size: 14, weight: 700 });
    text(ctx, `ATK ${cls.atk}   DEF ${cls.def}   MOVE ${cls.mov}   RANGE ${cls.range[0] === cls.range[1] ? cls.range[0] : `${cls.range[0]}-${cls.range[1]}`}`, x + 14, y + 82, { size: 14, color: C.text });
    text(ctx, cls.ability, x + 14, y + 101, { size: 13, color: C.dim });
    const state = sel.side !== 'player' ? 'Hollow Crown unit' : sel.acted ? 'Done this turn' : sel.moved ? 'Moved: attack or wait' : 'Ready: move, attack or wait';
    text(ctx, state, x + 14, y + 119, { size: 13, weight: 700, color: sel.acted ? C.dim : C.good });
  } else {
    text(ctx, 'No unit selected', x + 14, y + 26, { size: 18, weight: 800, color: C.dim });
    text(ctx, 'Click one of your blue units to see its reach.', x + 14, y + 52, { size: 14, color: C.dim });
    text(ctx, 'Blue tiles: where it can walk. Red: where it can strike.', x + 14, y + 74, { size: 14, color: C.dim });
    text(ctx, 'Gold ring: the selected unit. Red ring: a target.', x + 14, y + 96, { size: 14, color: C.dim });
  }

  // Forecast of the tile under the pointer or cursor.
  card(y + 136, 96);
  text(ctx, battle.phase === 'enemy' && !battle.result ? 'HOLLOW CREWN ACTS' : 'FORECAST', x + 14, y + 156, { size: 12, weight: 800, color: C.dim });
  const f = ui.forecastLines || [];
  f.slice(0, 3).forEach((line, i) => {
    text(ctx, line.text, x + 14, y + 176 + i * 20, { size: 14, weight: line.weight || 500, color: line.color || C.text });
  });

  // Roster.
  card(y + 240, 112);
  text(ctx, 'YOUR COMPANY', x + 14, y + 256, { size: 12, weight: 800, color: C.blue });
  text(ctx, 'HOLLOW CREWN', x + 196, y + 256, { size: 12, weight: 800, color: C.red });
  const players = battle.units.filter((u) => u.side === 'player');
  const enemies = battle.units.filter((u) => u.side === 'enemy');
  players.forEach((unit, i) => {
    const row = unit.alive ? `${unit.name}  ${unit.hp}/${unit.maxHp}` : `${unit.name}  fallen`;
    text(ctx, row, x + 14, y + 275 + i * 17, { size: 13, weight: 600, color: unit.alive ? C.text : C.dim });
  });
  enemies.forEach((unit, i) => {
    const row = unit.alive ? `${unit.name}  ${unit.hp}/${unit.maxHp}` : `${unit.name}  fallen`;
    text(ctx, row, x + 196, y + 275 + i * 17, { size: 13, weight: 600, color: unit.alive ? C.text : C.dim });
  });

  // Log.
  card(y + 358, 60);
  text(ctx, 'LOG', x + 14, y + 373, { size: 12, weight: 800, color: C.dim });
  battle.log.slice(0, 2).forEach((line, i) => {
    text(ctx, line, x + 14, y + 391 + i * 18, { size: 14, color: i === 0 ? C.text : C.dim });
  });

  // End turn button.
  ctx.fillStyle = battle.phase === 'player' && !battle.result ? '#2c6fc7' : '#2a3142';
  ctx.fillRect(END_BUTTON.x, END_BUTTON.y, END_BUTTON.width, END_BUTTON.height);
  text(ctx, 'End turn (E)', END_BUTTON.x + END_BUTTON.width / 2, END_BUTTON.y + 22, { size: 16, weight: 800, color: '#ffffff', align: 'center' });
}

function drawHint(ctx) {
  ctx.fillStyle = C.topBar;
  ctx.fillRect(0, HINT_Y - 8, CANVAS_WIDTH, CANVAS_HEIGHT - HINT_Y + 8);
  text(ctx, 'Click a unit to select it, a lit blue tile to move, a red-ringed enemy to attack. Enemy turns play out one unit at a time.', 40, HINT_Y + 16, { size: 13, color: C.text });
  text(ctx, 'Keys: arrows move the cursor · Enter or Space act · W wait · Tab next unit · E end turn · Esc clear · R restart', 40, HINT_Y + 38, { size: 13, color: C.dim });
}

function drawBoardFrame(ctx, battle) {
  ctx.fillStyle = C.ink;
  ctx.fillRect(BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12);
}

function drawStartScreen(ctx) {
  ctx.fillStyle = 'rgba(6,9,14,0.5)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const x = 176;
  const y = 152;
  const w = 672;
  const h = 336;
  ctx.fillStyle = 'rgba(14,20,32,0.96)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.lineWidth = 1;
  text(ctx, 'ASHFALL CAUSEWAY', 512, y + 60, { size: 40, weight: 900, color: C.gold, align: 'center' });
  text(ctx, 'A two-battle campaign: Ashfall Causeway, then Cinder Ford', 512, y + 92, { size: 18, color: C.dim, align: 'center' });
  const lines = [
    'Your company: Aud the Warden, Ysolt the Ember Mage, Tove the Ranger.',
    'The Hollow Crown: two Brutes, a Skirmisher and two Slingers, to the north-east.',
    'Defeat all five before the turn limit. Waiting braces a Warden.',
    'Forest gives 30% evade, hills +1 defence. Water and walls block.',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 36, y + 140 + i * 30, { size: 15, color: C.text }));
  text(ctx, 'Press Enter or click to begin', 512, y + 300, { size: 20, weight: 800, color: C.gold, align: 'center' });
}

function drawEndScreen(ctx, battle) {
  const won = battle.result === 'won';
  ctx.fillStyle = 'rgba(6,9,14,0.34)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const x = 216;
  const y = 176;
  const w = 592;
  const h = 288;
  ctx.fillStyle = 'rgba(14,20,32,0.96)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = won ? C.gold : C.red;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.lineWidth = 1;
  const lastBattle = battle.mapIndex + 1 >= battle.battleCount;
  text(ctx, `${battle.mapName}: ${won ? 'VICTORY' : 'DEFEAT'}`, 512, y + 62, { size: 30, weight: 900, color: won ? C.gold : C.red, align: 'center' });
  const s = battle.stats;
  const mine = livingOf(battle, 'player').length;
  const why = won
    ? 'The Hollow Crown has been broken on the stones.'
    : mine === 0
      ? 'Every unit of the company has fallen on the causeway.'
      : 'The company fell back before the turn limit.';
  text(ctx, why, 512, y + 96, { size: 17, color: C.dim, align: 'center' });
  const lines = [
    `Turns fought: ${Math.min(battle.turn, battle.maxTurns)} of ${MAX_TURNS}`,
    `Blows landed ${s.hits}  ·  missed ${s.misses}  ·  damage dealt ${s.damage}`,
    `Raiders downed ${s.kills} of 5  ·  company standing ${mine} of 3`,
  ];
  lines.forEach((line, i) => text(ctx, line, 512, y + 150 + i * 32, { size: 17, color: C.text, align: 'center' }));
  const prompt = !won
    ? 'Press R to try this battle again'
    : lastBattle
      ? 'Campaign complete. Press R to play it again from the start'
      : 'Press N for the next battle, or R to replay this one';
  text(ctx, prompt, 512, y + 254, { size: 17, weight: 800, color: C.gold, align: 'center' });
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  canvas.width = CANVAS_WIDTH * dpr;
  canvas.height = CANVAS_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return {
    /** Paint one frame of the battle. `ui` says what is selected, hovered and shown; `ui.screen` picks the overlay. */
    draw(battle, ui) {
      ctx.fillStyle = C.ink;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      drawTopBar(ctx, battle);
      drawTurnOrder(ctx, battle, ui);
      drawBoardFrame(ctx, battle);
      drawBoard(ctx, battle, ui);
      drawUnits(ctx, battle, ui);
      drawPopups(ctx, battle, ui.now);
      drawPanel(ctx, battle, ui);
      drawStatusLine(ctx, battle);
      drawHint(ctx);
      if (battle.result) drawEndScreen(ctx, battle);
      else if (ui.screen === 'start') drawStartScreen(ctx);
    },
  };
}
