// Mouse and keyboard, turned into the handful of things a player can ask for: hover a tile, click a
// tile, press the end-turn button, or press a key. The game decides what each one means.

import { BOARD_X, BOARD_Y, CANVAS_HEIGHT, CANVAS_WIDTH, COLS, END_BUTTON, ROWS, TILE } from './config.js';

const KEYS_HANDLED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter', 'Tab', 'Escape']);

function inside(point, box) {
  return point.x >= box.x && point.x < box.x + box.width && point.y >= box.y && point.y < box.y + box.height;
}

/** Wire the canvas and the keyboard to `handlers`: hover(tile), tile(x, y), endTurn(), key(name, shift). */
export function createInput(canvas, handlers) {
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * CANVAS_WIDTH) / rect.width,
      y: ((event.clientY - rect.top) * CANVAS_HEIGHT) / rect.height,
    };
  };
  const tileAt = (point) => {
    const col = Math.floor((point.x - BOARD_X) / TILE);
    const row = Math.floor((point.y - BOARD_Y) / TILE);
    if (point.x < BOARD_X || point.y < BOARD_Y || col < 0 || row < 0 || col >= COLS || row >= ROWS) return null;
    return { x: col, y: row };
  };

  canvas.addEventListener('pointermove', (event) => {
    handlers.hover(tileAt(toCanvas(event)));
  });
  canvas.addEventListener('pointerleave', () => handlers.hover(null));
  canvas.addEventListener('pointerdown', (event) => {
    const point = toCanvas(event);
    if (inside(point, END_BUTTON)) {
      handlers.endTurn();
      return;
    }
    const tile = tileAt(point);
    if (tile) handlers.tile(tile.x, tile.y);
  });
  window.addEventListener('keydown', (event) => {
    if (KEYS_HANDLED.has(event.key)) event.preventDefault();
    handlers.key(event.key, event.shiftKey);
  });
}
