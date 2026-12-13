// Tactical Grid Battle - A turn-based tactics game
// Rules: Move units, attack enemies, win by defeating all opposing forces

import { GameState } from './gamestate.js';
import { Renderer } from './renderer.js';
import { InputHandler } from './input.js';

class TacticalGame {
  constructor() {
    this.canvas = document.getElementById('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.gameState = new GameState();
    this.renderer = new Renderer(this.ctx, this.canvas.width, this.canvas.height);
    this.inputHandler = new InputHandler(this.canvas, this.gameState);
    
    // Store instance globally so input handler can access it
    window.gameInstance = this;
    
    this.gameState.initialize();
    this.gameLoop();
  }

  gameLoop() {
    this.update();
    this.render();
    requestAnimationFrame(() => this.gameLoop());
  }

  update() {
    this.gameState.update();
  }

  render() {
    this.renderer.clear();
    this.renderer.render(this.gameState);
    this.updateUI();
  }

  updateUI() {
    const turnInfo = document.getElementById('turnInfo');
    const infoDiv = document.getElementById('info');
    
    const currentTeam = this.gameState.currentTeam === 0 ? 'Blue' : 'Red';
    const turn = this.gameState.turn;
    turnInfo.textContent = `Turn: ${turn} | ${currentTeam}'s Turn`;
    
    if (this.gameState.gameOver) {
      const winner = this.gameState.winner === 0 ? 'Blue Wins!' : 'Red Wins!';
      infoDiv.textContent = winner + ' Press R to restart.';
      infoDiv.style.background = this.gameState.winner === 0 ? 'rgba(0,100,0,0.7)' : 'rgba(100,0,0,0.7)';
    } else {
      infoDiv.textContent = this.gameState.selectedUnit ? 
        `Unit selected: Moves: ${this.gameState.selectedUnit.movesLeft} | Range: ${this.gameState.selectedUnit.range}` :
        'Click unit to select';
      infoDiv.style.background = 'rgba(0,0,0,0.5)';
    }
  }
}

new TacticalGame();
