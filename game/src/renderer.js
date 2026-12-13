// Canvas rendering for the game
// Renders the game board with grid, units, obstacles, and UI overlays
// Handles all visual aspects: checkerboard grid, unit sprites, HP bars, movement/attack previews
// Coordinates: canvas coordinate system scaled to game grid with center alignment

export class Renderer {
export class Renderer {
  constructor(ctx, width, height) {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
    this.colors = {
      bg: '#1a1a2e',
      gridLight: '#2a2a3e',
      gridDark: '#1f1f2e',
      gridLine: '#444',
      blue: '#0066ff',
      red: '#ff3333',
      blueLight: '#3399ff',
      redLight: '#ff6666',
      green: '#00cc00',
      yellow: '#ffcc00',
      white: '#ffffff',
      black: '#000000',
      terrain: '#555555'
    };
  }

  clear() {
    this.ctx.fillStyle = this.colors.bg;
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  render(gameState) {
    // Calculate board dimensions
    const boardWidth = gameState.boardWidth;
    const boardHeight = gameState.boardHeight;
    
    // Calculate cell size to fit board on screen with padding
    const padding = 40;
    const availWidth = this.width - (padding * 2);
    const availHeight = this.height - (padding * 2);
    
    const cellWidth = Math.floor(availWidth / boardWidth);
    const cellHeight = Math.floor(availHeight / boardHeight);
    const cellSize = Math.min(cellWidth, cellHeight);
    
    // Center the board
    const boardPixelWidth = cellSize * boardWidth;
    const boardPixelHeight = cellSize * boardHeight;
    const boardX = (this.width - boardPixelWidth) / 2;
    const boardY = (this.height - boardPixelHeight) / 2;
    
    // Update input handler with board offset
    if (window.gameInstance && window.gameInstance.inputHandler) {
      window.gameInstance.inputHandler.updateBoardOffset(cellSize, boardX, boardY);
    }
    
    // Draw background grid
    this.drawGrid(boardX, boardY, cellSize, boardWidth, boardHeight, gameState);
    
    // Draw valid moves
    this.drawValidMoves(gameState, boardX, boardY, cellSize);
    
    // Draw valid attacks
    this.drawValidAttacks(gameState, boardX, boardY, cellSize);
    
    // Draw units
    this.drawUnits(gameState, boardX, boardY, cellSize);
    
    // Draw selection highlight
    if (gameState.selectedUnit) {
      this.drawUnitHighlight(gameState.selectedUnit, boardX, boardY, cellSize, '#ffff00');
    }
  }

  drawGrid(x, y, cellSize, width, height, gameState) {
    // Draw checkerboard background
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const isLight = (row + col) % 2 === 0;
        this.ctx.fillStyle = isLight ? this.colors.gridLight : this.colors.gridDark;
        
        const px = x + col * cellSize;
        const py = y + row * cellSize;
        
        this.ctx.fillRect(px, py, cellSize, cellSize);
        
        // Draw grid lines
        this.ctx.strokeStyle = this.colors.gridLine;
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(px, py, cellSize, cellSize);
        
        // Draw terrain
        if (gameState.terrain[row] && gameState.terrain[row][col] === 1) {
          this.ctx.fillStyle = this.colors.terrain;
          this.ctx.fillRect(px + 2, py + 2, cellSize - 4, cellSize - 4);
          this.ctx.fillStyle = '#777';
          this.ctx.font = 'bold ' + Math.floor(cellSize * 0.6) + 'px Arial';
          this.ctx.textAlign = 'center';
          this.ctx.textBaseline = 'middle';
          this.ctx.fillText('█', px + cellSize/2, py + cellSize/2);
        }
      }
    }
  }

  drawValidMoves(gameState, boardX, boardY, cellSize) {
    for (const move of gameState.validMoves) {
      const x = boardX + move.x * cellSize;
      const y = boardY + move.y * cellSize;
      
      this.ctx.fillStyle = 'rgba(0, 200, 100, 0.4)';
      this.ctx.fillRect(x, y, cellSize, cellSize);
      
      // Draw circle indicator
      this.ctx.fillStyle = this.colors.green;
      this.ctx.beginPath();
      this.ctx.arc(x + cellSize / 2, y + cellSize / 2, cellSize * 0.15, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  drawValidAttacks(gameState, boardX, boardY, cellSize) {
    for (const unit of gameState.validAttacks) {
      const x = boardX + unit.x * cellSize;
      const y = boardY + unit.y * cellSize;
      
      this.ctx.fillStyle = 'rgba(255, 100, 0, 0.3)';
      this.ctx.fillRect(x, y, cellSize, cellSize);
      
      // Draw attack indicator
      this.ctx.strokeStyle = this.colors.yellow;
      this.ctx.lineWidth = 3;
      this.ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
    }
  }

  drawUnits(gameState, boardX, boardY, cellSize) {
    for (const unit of gameState.units) {
      if (unit.hp <= 0) continue;
      
      const x = boardX + unit.x * cellSize;
      const y = boardY + unit.y * cellSize;
      
      this.drawUnit(x, y, cellSize, unit);
    }
  }

  drawUnit(x, y, cellSize, unit) {
    const isBlue = unit.team === 0;
    const color = isBlue ? this.colors.blue : this.colors.red;
    const lightColor = isBlue ? this.colors.blueLight : this.colors.redLight;
    
    // Draw unit background circle
    this.ctx.fillStyle = color;
    const radius = cellSize * 0.35;
    this.ctx.beginPath();
    this.ctx.arc(x + cellSize / 2, y + cellSize / 2, radius, 0, Math.PI * 2);
    this.ctx.fill();
    
    // Draw unit icon based on type
    this.ctx.fillStyle = this.colors.white;
    this.ctx.font = 'bold ' + Math.floor(cellSize * 0.5) + 'px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    
    const icon = unit.type === 'warrior' ? '⚔' : '🏹';
    this.ctx.fillText(icon, x + cellSize / 2, y + cellSize / 2);
    
    // Draw HP bar
    const barWidth = cellSize * 0.6;
    const barHeight = 4;
    const barX = x + (cellSize - barWidth) / 2;
    const barY = y + cellSize - 8;
    
    this.ctx.fillStyle = '#333';
    this.ctx.fillRect(barX, barY, barWidth, barHeight);
    
    const hpPercent = unit.hp / unit.maxHp;
    this.ctx.fillStyle = hpPercent > 0.5 ? this.colors.green : this.colors.yellow;
    this.ctx.fillRect(barX, barY, barWidth * hpPercent, barHeight);
    
    // Draw HP text
    this.ctx.fillStyle = this.colors.white;
    this.ctx.font = 'bold 10px Arial';
    this.ctx.fillText(unit.hp + '/' + unit.maxHp, x + cellSize / 2, barY - 4);
  }

  drawUnitHighlight(unit, boardX, boardY, cellSize, color) {
    const x = boardX + unit.x * cellSize;
    const y = boardY + unit.y * cellSize;
    
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 4;
    this.ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
  }
}
