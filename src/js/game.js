// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    tick: 0,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
      color: g.color,
      phase: 'waiting',
      releaseDelay: g.releaseDelay,
      releaseFrame: g.releaseDelay,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman:     bloqueado por pared (1) y puerta (3)
//   ghost-pen:  bloqueado solo por pared (1); puede cruzar la puerta
//   ghost-free: bloqueado por pared (1) y puerta (3); no puede volver a la pen
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor !== 'ghost-pen' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

// Orden de desempate fijo del original.
const DIR_ORDER = [ 'up', 'left', 'down', 'right' ];

// Elige, entre las direcciones validas sin invertir, la que minimiza la
// distancia Manhattan al objetivo. Desempate fijo up -> left -> down -> right.
function chooseDirToward( grid, x, y, dir, target, actor ) {
  const options = DIR_ORDER.filter(
    ( d ) => d !== OPPOSITE[ dir ] && canMove( grid, x, y, d, actor )
  );
  // Sin salida (callejon): permitir el giro de 180.
  const choices = options.length ? options : [ OPPOSITE[ dir ] ];

  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const d of choices ) {
    const nx = x + DIRS[ d ].x;
    const ny = y + DIRS[ d ].y;
    const dist = Math.abs( nx - target.x ) + Math.abs( ny - target.y );
    if ( dist < bestDist ) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

// Objetivo de cada personalidad. Coordenadas de celda; ambusher y flanker
// pueden apuntar fuera del laberinto a proposito (Manhattan lo tolera).
function ghostTarget( game, g ) {
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const d = DIRS[ p.dir ];

  switch ( g.kind ) {
    case 'ambusher':
      // 4 celdas por delante de Pac-Man segun su direccion actual.
      return { x: px + d.x * 4, y: py + d.y * 4 };
    case 'flanker': {
      // Punto simetrico: 2 celdas por delante, duplicado respecto al chaser.
      const chaser = game.ghosts.find( ( o ) => o.kind === 'chaser' );
      const ahead = { x: px + d.x * 2, y: py + d.y * 2 };
      return {
        x: ahead.x * 2 - Math.round( chaser.x ),
        y: ahead.y * 2 - Math.round( chaser.y ),
      };
    }
    case 'wanderer': {
      // Persigue de lejos; si esta a 8 celdas Manhattan o menos, huye a la esquina.
      const dist =
        Math.abs( Math.round( g.x ) - px ) + Math.abs( Math.round( g.y ) - py );
      return dist > 8 ? { x: px, y: py } : { x: 1, y: 29 };
    }
    default: // chaser
      return { x: px, y: py };
  }
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  // En la pen esperando su turno: inmóvil.
  if ( g.phase === 'waiting' ) return;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );

    // Ha llegado a la salida: ya esta libre.
    if ( g.phase === 'exiting' && g.x === PEN_EXIT.x && g.y === PEN_EXIT.y ) {
      g.phase = 'free';
    }

    const actor = g.phase === 'free' ? 'ghost-free' : 'ghost-pen';
    if ( g.phase === 'exiting' ) {
      g.dir = chooseDirToward( grid, g.x, g.y, g.dir, PEN_EXIT, actor );
    } else {
      g.dir = chooseDirToward( grid, g.x, g.y, g.dir, ghostTarget( game, g ), actor );
    }
    if ( !canMove( grid, g.x, g.y, g.dir, actor ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
    g.phase = 'waiting';
    g.releaseDelay = GHOST_STARTS[ i ].releaseDelay;
    g.releaseFrame = game.tick + g.releaseDelay;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  game.tick++;

  // Salida escalonada: los que ya cumplieron su espera empiezan a buscar la salida.
  for ( const g of game.ghosts ) {
    if ( g.phase === 'waiting' && game.tick >= g.releaseFrame ) g.phase = 'exiting';
  }

  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    if ( collides( game.pacman, g ) ) {
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
