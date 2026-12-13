// Input handling for the game

export class InputHandler {
  constructor(canvas, gameState) {
    this.canvas = canvas;
    this.gameState = gameState;
    this.cellSize = 0;
    this.boardX = 0;
    this.boardY = 0;
    
    this.canvas.addEventListener('click', (e) => this.onCanvasClick(e));
    this.canvas.addEventListener('mousemove', (e) => this.onCanvasMouseMove(e));
    document.addEventListener('keydown', (e) => this.onKeyDown(e));
  }

  updateBoardOffset(cellSize, boardX, boardY) {
    this.cellSize = cellSize;
    this.boardX = boardX;
    this.boardY = boardY;
  }

  getGridCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Scale to canvas coordinates
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    
    const boardX = (x * scaleX - this.boardX) / this.cellSize;
    const boardY = (y * scaleY - this.boardY) / this.cellSize;
    
    return {
      x: Math.floor(boardX),
      y: Math.floor(boardY)
    };
  }

  onCanvasClick(e) {
    const coords = this.getGridCoords(e);
    
    // Check if click is within board bounds
    if (coords.x < 0 || coords.x >= this.gameState.boardWidth ||
        coords.y < 0 || coords.y >= this.gameState.boardHeight) {
      return;
    }

    // Check if clicking on a valid move
    if (this.gameState.selectedUnit && this.gameState.validMoves.some(m => m.x === coords.x && m.y === coords.y)) {
      this.gameState.moveSelectedUnit(coords.x, coords.y);
      return;
    }

    // Check if clicking on a valid attack
    if (this.gameState.selectedUnit && this.gameState.validAttacks.length > 0) {
      const target = this.gameState.validAttacks.find(u => u.x === coords.x && u.y === coords.y);
      if (target) {
        this.gameState.attackWithSelectedUnit(target);
        return;
      }
    }

    // Try to select a unit
    if (this.gameState.selectedUnit && this.gameState.selectedUnit.x === coords.x && 
        this.gameState.selectedUnit.y === coords.y) {
      this.gameState.selectedUnit = null;
      this.gameState.validMoves = [];
      this.gameState.validAttacks = [];
    } else {
      this.gameState.selectUnit(coords.x, coords.y);
    }
  }

  onCanvasMouseMove(e) {
    // Could be used for hover effects in the future
  }

  onKeyDown(e) {
    switch(e.key) {
      case 'Enter':
      case ' ':
        this.gameState.endTurn();
        break;
      case 'r':
      case 'R':
        this.gameState.restart();
        break;
      case 'Escape':
        this.gameState.selectedUnit = null;
        this.gameState.validMoves = [];
        this.gameState.validAttacks = [];
        break;
    }
  }
}
