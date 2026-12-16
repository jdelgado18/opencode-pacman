# SPEC 01 — Cuatro fantasmas con personalidad propia

> **Status:** Implemented
> **Depends on:** Ninguna
> **Date:** 2026-12-12
> **Objective:** Dar al juego cuatro fantasmas con comportamientos distintos —persecución directa, emboscada, flanqueo y huida— manteniendo las reglas actuales de movimiento, puntuación y vidas.

## Por qué existe esta spec

Hoy hay dos fantasmas (`hunter` y `random`) y el comportamiento aleatorio no aporta identidad. Esta spec convierte a los fantasmas en el corazón del juego: cada uno persigue un objetivo distinto mediante una regla común, sencilla y determinista.

## Scope

**In:**

- Cuatro fantasmas en cada partida, con un comportamiento fijo por fantasma.
- Cuatro personalidades: `chaser` (persecución directa), `ambusher` (emboscada), `flanker` (flanqueo) y `wanderer` (huida cuando está cerca).
- Una única regla greedy Manhattan compartida para elegir dirección, con desempate fijo.
- Salida escalonada de la pen: 0, 180, 360 y 540 frames.
- Regla de puerta: un fantasma libre no puede volver a la pen.
- Color fijo por personalidad, definido con los datos del fantasma.
- Reinicio de posiciones tras perder una vida conservando el escalonado.

**Out of scope (for future specs):**

- Modos alternos de persecución/dispersión (scatter/chase) del original.
- Modo asustado, power pellets y fantasmas comestibles.
- Pathfinding real (BFS/A\*).
- Fruta, niveles, puntuaciones extra o cambios en vidas/velocidad.
- Sonidos, animaciones nuevas o diálogos.
- Panel o editor de comportamientos.

## Data model

Archivos que cambian: `src/js/maze.js`, `src/js/game.js` y `src/js/render.js`. No cambian `src/index.html` ni `src/css/style.css`.

Datos nuevos en `src/js/maze.js`:

```js
// Celda de salida de la pen: primer pasillo transitable sobre la puerta.
const PEN_EXIT = { x: 13, y: 11 };

// Una entrada por fantasma. x/y son celdas interiores de la pen (11..16 × 13..15).
// releaseDelay: frames desde el inicio de la partida (o del reinicio) para empezar a salir.
const GHOST_STARTS = [
  { x: 13, y: 14, kind: 'chaser',   color: '#ff0000', releaseDelay: 0 },
  { x: 14, y: 14, kind: 'ambusher', color: '#ffb8ff', releaseDelay: 180 },
  { x: 12, y: 14, kind: 'flanker',  color: '#00ffff', releaseDelay: 360 },
  { x: 15, y: 14, kind: 'wanderer', color: '#ffb852', releaseDelay: 540 },
];
```

Estado del fantasma en `createGame()` de `src/js/game.js`:

```js
// Un fantasma
{
  x, y,                 // celda actual (coordenadas continuas, como hoy)
  dir: 'up',
  speed: GHOST_SPEED,   // 0.1 celdas/frame para los cuatro
  kind,                 // 'chaser' | 'ambusher' | 'flanker' | 'wanderer'
  color,                // copiado de GHOST_STARTS
  phase: 'waiting',     // 'waiting' -> inmóvil | 'exiting' -> busca PEN_EXIT | 'free' -> personalidad
  releaseDelay,         // copiado de GHOST_STARTS
  releaseFrame,         // releaseDelay al crear; en un reinicio: game.tick + releaseDelay
}
```

Estado global nuevo: `game.tick = 0`, incrementado al inicio de `update()`. Solo cuenta frames en estado `playing`.

Objetivos por personalidad (coordenadas de celda, pueden quedar fuera del laberinto a propósito):

| `kind`     | Objetivo                                                                 |
| ---------- | ------------------------------------------------------------------------ |
| `chaser`   | Posición actual de Pac-Man.                                              |
| `ambusher` | 4 celdas por delante de Pac-Man, según su `dir` actual.                  |
| `flanker`  | Punto simétrico: 2 celdas por delante de Pac-Man, duplicado respecto a la posición del `chaser`. |
| `wanderer` | Pac-Man si está a más de 8 celdas (Manhattan); si no, la esquina `{ x: 1, y: 29 }`. |

Convenciones que no cambian: origen arriba-izquierda, velocidades en celdas/frame, `MAZE` es inmutable.

## Implementation plan

1. **Datos de los cuatro fantasmas.** Ampliar `GHOST_STARTS` a cuatro entradas con `kind`, `color` y `releaseDelay`; añadir `PEN_EXIT`. En `createGame()` copiar `kind` y `color`. En `render.js` pintar cada fantasma con `g.color` en vez de `GHOST_COLORS[i]`.
   Prueba manual: al abrir `src/index.html` se ven cuatro fantasmas en la pen con cuatro colores distintos.

2. **Ciclo de vida y salida de la pen.** Añadir `game.tick`, los campos `phase`, `releaseDelay` y `releaseFrame`. En `update()`: incrementar `tick`, pasar `waiting → exiting` cuando `tick >= releaseFrame`, y en `moveGhost` pasar `exiting → free` al alcanzar `PEN_EXIT`. Mientras está en `exiting`, el objetivo es `PEN_EXIT`. `isWall` acepta los actores `'pacman'`, `'ghost-pen'` y `'ghost-free'`: solo `'ghost-free'` trata la puerta (`3`) como muro. En `resetPositions()`, devolver a los cuatro a `phase: 'waiting'` con `releaseFrame = game.tick + releaseDelay`.
   Prueba manual: al empezar sale uno y los demás esperan; una vez fuera, ninguno vuelve a entrar; tras perder una vida se repite el escalonado.

3. **Motor greedy y tres personalidades.** Sustituir `decideGhost` por `ghostTarget(game, g)` más un selector común: entre las direcciones válidas sin invertir, elegir la que minimice la distancia Manhattan al objetivo, con desempate fijo `up → left → down → right`; si no hay ninguna, permitir el giro de 180. Implementar los objetivos de `chaser`, `ambusher` y `flanker`; `wanderer` sigue temporalmente con objetivo de Pac-Man.
   Prueba manual: el `chaser` recorta distancia a Pac-Man; el `ambusher` tiende a aparecer delante, no detrás; el `flanker` ataca por el lado opuesto al `chaser`.

4. **Personalidad `wanderer` y limpieza.** Añadir la regla de distancia ≤ 8 celdas Manhattan y la esquina `{ x: 1, y: 29 }`. Eliminar `GHOST_COLORS` de `render.js`. Revisar que no queden restos de `kind: 'hunter'` ni `'random'`.
   Prueba manual: el naranja persigue de lejos y se aleja hacia la esquina inferior izquierda cuando se acerca.

## Acceptance criteria

- [ ] Al abrir `src/index.html` aparecen exactamente cuatro fantasmas dentro de la pen, con colores rojo, rosa, cian y naranja.
- [ ] La consola no muestra errores y `MAZE` conserva sus valores originales.
- [ ] Al empezar, solo se mueve el rojo; el rosa, el cian y el naranja permanecen inmóviles hasta los ~3, ~6 y ~9 segundos respectivamente.
- [ ] Cada fantasma abandona la pen cruzando la puerta y, una vez fuera, no puede volver a entrar.
- [ ] El `chaser` elige siempre, entre las direcciones válidas sin invertir, la de menor distancia Manhattan a Pac-Man.
- [ ] Ante distancias empatadas, el fantasma prefiere `up`, luego `left`, luego `down`, luego `right`, de forma repetible.
- [ ] El `ambusher` calcula su objetivo 4 celdas por delante de la dirección actual de Pac-Man.
- [ ] El `flanker` calcula su objetivo duplicando el vector desde el `chaser` hacia el punto situado 2 celdas por delante de Pac-Man.
- [ ] El `wanderer` persigue a Pac-Man cuando está a más de 8 celdas Manhattan y se dirige a `{ x: 1, y: 29 }` cuando está a 8 o menos.
- [ ] Los cuatro fantasmas se mueven a `0.1` celdas/frame y se mantienen alineados con la cuadrícula.
- [ ] Ningún fantasma atraviesa paredes (`1`) ni sale del lienzo, salvo por el túnel de la fila 14.
- [ ] El contacto con cualquiera de los cuatro descuenta una vida, devuelve a todos a la pen y reinicia el escalonado.
- [ ] Las reglas existentes siguen intactas: dot = 10 puntos, 3 vidas, victoria con 0 dots y overlays `GANASTE`/`PERDISTE`.
- [ ] Un fantasma dentro de la pen nunca se queda atascado: siempre encuentra la salida hacia `PEN_EXIT`.

## Decisions

- **Sí:** cuatro fantasmas. El requisito pide cuatro personalidades y el laberinto ya tiene espacio interior para cuatro posiciones.
- **Sí:** nombres semánticos (`chaser`, `ambusher`, `flanker`, `wanderer`) en lugar de los del original (Blinky, Pinky, Inky, Clyde). El `kind` describe el comportamiento y es lo que el código consulta; los nombres del original solo sirven como referencia.
- **Sí:** una única regla greedy Manhattan compartida. Coherente con el código actual, determinista y sin dependencias.
- **No:** BFS/pathfinding. Añade complejidad y casos límite (túnel, pen, puerta) sin ser necesario para que se noten cuatro comportamientos.
- **Sí:** desempate fijo `up → left → down → right`, como el original. Hace el movimiento reproducible y verificable.
- **Sí:** misma velocidad para los cuatro (`0.1`). Mantiene la alineación de celdas y no altera el equilibrio actual.
- **Sí:** salida escalonada por `game.tick` (0/180/360/540). El juego ya mide todo en frames, así que no hace falta un reloj real.
- **Sí:** tres fases (`waiting`, `exiting`, `free`). Distinguen esperar, buscar la salida y ya estar cazando sin banderas sueltas.
- **Sí:** la puerta solo es transitable en `waiting`/`exiting`; en `free` es muro. Evita que un fantasma se encierre solo.
- **Sí:** al perder una vida, `releaseFrame = game.tick + releaseDelay`. El escalonado se repite sin tocar el reloj global.
- **Sí:** color fijo en `GHOST_STARTS` y render desde `g.color`. El color identifica la personalidad y elimina el array por índice.
- **Sí:** objetivos fuera del laberinto permitidos (`ambusher`, `flanker`). La distancia Manhattan funciona igual y nunca produce un error.
- **No:** fantasma `random`. Se sustituye por `wanderer`, que sí tiene una regla clara.
- **No:** modos scatter/chase ni fantasmas asustados. Cada spec, su alcance.

## Risks

| Risk                                                                | Mitigation                                                                                       |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| El greedy determinista puede hacer que un fantasma orbite una manzana | Desempate fijo y prueba manual en las cuatro esquinas; si molesta, se aborda en otra spec.       |
| Cuatro fantasmas con 3 vidas pueden hacer el juego demasiado difícil | Las reglas de vidas y velocidad no cambian aquí; el ajuste de dificultad va en una spec futura.  |
| En pantallas de 120 Hz, 180 frames son ~1,5 s en vez de ~3 s         | Aceptado: el juego entero ya corre por frames, así que la salida es proporcional al resto.        |
| Un `ambusher` con Pac-Man mirando a una pared apunta a una celda absurda | La distancia Manhattan sigue guiando al fantasma; no hay bloqueo ni error.                       |

## What is **not** in this spec

- Modo asustado, power pellets y fantasmas comestibles.
- Ciclos de dispersión y persecución del arcade original.
- Pathfinding BFS/A\*.
- Fruta, niveles, puntuación extra o cambios de dificultad.
- Sonidos, animaciones nuevas o textos de interfaz.
- Editor o configuración externa de comportamientos.

Cada uno de esos puntos, si llega, va en su propia spec.
