// Game state management and turn logic
// Manages the game board state, unit positions, HP, and turn progression
// Implements turn-based mechanics where blue and red teams alternate
// Handles unit movement with pathfinding, attack validation, and damage application
// Checks win conditions (all enemies defeated or turn limit reached)


export class Unit {
  constructor(x, y, team, type) {
    this.x = x;
    this.y = y;
    this.team = team; // 0 = blue, 1 = red
    this.type = type; // 'warrior', 'archer'
    this.hp = type === 'warrior' ? 3 : 2;
    this.maxHp = this.hp;
    this.moved = false;
    this.attacked = false;
    
    // Unit stats by type
    if (type === 'warrior') {
      this.range = 1;
      this.damage = 2;
      this.speed = 3; // squares per turn
    } else { // archer
      this.range = 3;
      this.damage = 1;
      this.speed = 2;
    }
    this.movesLeft = this.speed;
  }

  reset() {
    this.moved = false;
    this.attacked = false;
    this.movesLeft = this.speed;
  }

  takeDamage(damage) {
    this.hp -= damage;
    return this.hp <= 0;
  }
}

export class GameState {
  constructor() {
    this.boardWidth = 8;
    this.boardHeight = 6;
    this.units = [];
    this.currentTeam = 0; // 0 = blue, 1 = red
    this.turn = 1;
    this.selectedUnit = null;
    this.validMoves = [];
    this.validAttacks = [];
    this.gameOver = false;
    this.winner = null;
    this.terrain = [];
  }

  initialize() {
    // Create terrain (some obstacles)
    this.terrain = Array(this.boardHeight).fill(null).map(() => Array(this.boardWidth).fill(0));
    
    // Add some obstacles
    this.terrain[2][4] = 1;
    this.terrain[3][4] = 1;
    this.terrain[2][3] = 1;

    // Create blue team (left side)
    this.units.push(new Unit(0, 1, 0, 'warrior'));
    this.units.push(new Unit(1, 2, 0, 'archer'));
    this.units.push(new Unit(0, 3, 0, 'warrior'));

    // Create red team (right side)
    this.units.push(new Unit(7, 1, 1, 'archer'));
    this.units.push(new Unit(6, 2, 1, 'warrior'));
    this.units.push(new Unit(7, 3, 1, 'warrior'));
  }

  getUnitAt(x, y) {
    return this.units.find(u => u.x === x && u.y === y && u.hp > 0);
  }

  selectUnit(x, y) {
    const unit = this.getUnitAt(x, y);
    if (unit && unit.team === this.currentTeam && !this.gameOver) {
      this.selectedUnit = unit;
      this.calculateValidMoves();
      this.calculateValidAttacks();
      return true;
    }
    return false;
  }

  calculateValidMoves() {
    this.validMoves = [];
    if (!this.selectedUnit || this.selectedUnit.moved) return;

    const visited = new Set();
    const queue = [[this.selectedUnit.x, this.selectedUnit.y, 0]];

    while (queue.length > 0) {
      const [x, y, dist] = queue.shift();
      if (dist > this.selectedUnit.movesLeft) continue;
      
      const key = `${x},${y}`;
      if (visited.has(key)) continue;
      visited.add(key);

      if (dist > 0) {
        this.validMoves.push({x, y});
      }

      // Check all 4 directions
      for (const [dx, dy] of [[0,1],[1,0],[0,-1],[-1,0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < this.boardWidth && ny >= 0 && ny < this.boardHeight) {
          if (this.terrain[ny][nx] === 0 && !this.getUnitAt(nx, ny)) {
            const nkey = `${nx},${ny}`;
            if (!visited.has(nkey)) {
              queue.push([nx, ny, dist + 1]);
            }
          }
        }
      }
    }
  }

  calculateValidAttacks() {
    this.validAttacks = [];
    if (!this.selectedUnit || this.selectedUnit.attacked) return;

    const range = this.selectedUnit.range;
    for (const unit of this.units) {
      if (unit.team !== this.selectedUnit.team && unit.hp > 0) {
        const dist = Math.abs(unit.x - this.selectedUnit.x) + Math.abs(unit.y - this.selectedUnit.y);
        if (dist <= range && dist > 0) {
          this.validAttacks.push(unit);
        }
      }
    }
  }

  moveSelectedUnit(x, y) {
    if (!this.selectedUnit) return false;
    
    const isValid = this.validMoves.some(m => m.x === x && m.y === y);
    if (!isValid) return false;

    this.selectedUnit.x = x;
    this.selectedUnit.y = y;
    this.selectedUnit.moved = true;
    this.selectedUnit.movesLeft = 0;
    this.selectedUnit = null;
    this.validMoves = [];
    return true;
  }

  attackWithSelectedUnit(targetUnit) {
    if (!this.selectedUnit) return false;
    
    const isValid = this.validAttacks.includes(targetUnit);
    if (!isValid) return false;

    // Deal damage with some randomness
    const baseDamage = this.selectedUnit.damage;
    const variance = Math.floor(Math.random() * 2) - 1; // -1, 0, or 1
    const totalDamage = Math.max(1, baseDamage + variance);
    
    targetUnit.takeDamage(totalDamage);
    this.selectedUnit.attacked = true;
    this.selectedUnit = null;
    this.validMoves = [];
    this.validAttacks = [];
    
    return true;
  }

  endTurn() {
    // Check if any units can still act
    const currentTeamUnits = this.units.filter(u => u.team === this.currentTeam && u.hp > 0);
    const hasActed = currentTeamUnits.some(u => u.moved || u.attacked);
    
    if (!hasActed) {
      // No units acted, force end turn
      this.nextTurn();
    }
  }

  nextTurn() {
    this.selectedUnit = null;
    this.validMoves = [];
    this.validAttacks = [];

    // Reset units for next team
    const nextTeam = 1 - this.currentTeam;
    for (const unit of this.units) {
      if (unit.team === nextTeam && unit.hp > 0) {
        unit.reset();
      }
    }

    this.currentTeam = nextTeam;
    
    // Increment turn counter only after red team completes
    if (this.currentTeam === 0) {
      this.turn++;
    }

    this.checkWinCondition();
  }

  checkWinCondition() {
    const blueUnits = this.units.filter(u => u.team === 0 && u.hp > 0).length;
    const redUnits = this.units.filter(u => u.team === 1 && u.hp > 0).length;

    if (blueUnits === 0) {
      this.gameOver = true;
      this.winner = 1;
    } else if (redUnits === 0) {
      this.gameOver = true;
      this.winner = 0;
    } else if (this.turn > 20) { // Turn limit
      this.gameOver = true;
      // Winner is team with more units
      this.winner = blueUnits > redUnits ? 0 : 1;
    }
  }

  update() {
    // AI for red team
    if (this.currentTeam === 1 && !this.gameOver) {
      this.aiTurn();
    }
  }

  aiTurn() {
    // Simple AI: find units that can act and have them attack or move
    const redUnits = this.units.filter(u => u.team === 1 && u.hp > 0 && (!u.moved || !u.attacked));
    
    if (redUnits.length === 0) {
      this.nextTurn();
      return;
    }

    const unit = redUnits[0];
    this.selectedUnit = unit;
    this.calculateValidAttacks();

    // Try to attack
    if (this.validAttacks.length > 0) {
      this.attackWithSelectedUnit(this.validAttacks[0]);
      return;
    }

    // Try to move towards closest enemy
    this.calculateValidMoves();
    if (this.validMoves.length > 0) {
      let closestMove = this.validMoves[0];
      let minDist = Infinity;

      for (const move of this.validMoves) {
        for (const enemy of this.units.filter(u => u.team === 0 && u.hp > 0)) {
          const dist = Math.abs(move.x - enemy.x) + Math.abs(move.y - enemy.y);
          if (dist < minDist) {
            minDist = dist;
            closestMove = move;
          }
        }
      }
      this.moveSelectedUnit(closestMove.x, closestMove.y);
    } else {
      this.selectedUnit = null;
    }

    // End AI turn when all units have acted
    const actedUnits = this.units.filter(u => u.team === 1 && u.hp > 0 && (u.moved || u.attacked)).length;
    if (actedUnits === redUnits.length) {
      this.nextTurn();
    }
  }

  restart() {
    this.units = [];
    this.currentTeam = 0;
    this.turn = 1;
    this.selectedUnit = null;
    this.validMoves = [];
    this.validAttacks = [];
    this.gameOver = false;
    this.winner = null;
    this.initialize();
  }
}
