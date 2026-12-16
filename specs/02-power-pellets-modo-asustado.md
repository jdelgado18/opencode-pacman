# SPEC 02 — Power Pellets y modo asustado

> **Status:** Implemented
> **Depends on:** SPEC 01
> **Date:** 2026-12-15
> **Objective:** Añadir cuatro Power Pellets que permiten a Pac-Man comerse a los fantasmas durante un modo asustado temporal.

## Scope

**In:**

- Cuatro Power Pellets en las celdas `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`, que reemplazan a los dots de esas posiciones.
- Nuevo tile `4` (`o` en `MAZE_STR`) para representar un Power Pellet en la grilla.
- Al comer un Power Pellet: suma 50 puntos, descuenta 1 de `dotsRemaining` y activa/reinicia el modo asustado por 360 frames.
- Modo asustado global con temporizador por frames (`game.frightenedUntil`).
- Durante el modo asustado, todos los fantasmas no comidos se dibujan con contorno punteado azul y fondo transparente, manteniendo los ojos blancos.
- Al activarse o reiniciarse el modo asustado, los fantasmas en fase `free` invierten su dirección.
- Durante el modo asustado, los fantasmas `free` eligen dirección aleatoria en intersecciones (sin invertir, salvo callejón).
- Si Pac-Man toca un fantasma asustado, lo come: suma 200 puntos y el fantasma vuelve a su celda inicial de la pen en fase `waiting`, no asustado, con `releaseFrame = game.tick + releaseDelay`.
- Si Pac-Man toca un fantasma no asustado, se mantiene la pérdida de vida actual.
- Al perder una vida, se limpia el modo asustado y los fantasmas vuelven a su estado inicial normal.

**Out of scope (for future specs):**

- Puntuación secuencial por fantasma comido (200/400/800/1600).
- Parpadeo/aviso visual de fin del modo asustado.
- Sonido, animaciones nuevas o HUD del temporizador.
- Cambios de velocidad de fantasmas o de Pac-Man durante el modo asustado.
- Ojos "solo ojos" al regresar a la pen (el fantasma comido reaparece por escalonado normal).
- Fruta, niveles o cambios en el número de vidas.

## Data model

Archivos que cambian: `src/js/maze.js`, `src/js/game.js` y `src/js/render.js`. No cambian `src/index.html` ni `src/css/style.css`.

Datos nuevos en `src/js/maze.js`:

```js
// Tile nuevo en parseTile:
//   'o' => 4  (Power Pellet)

const POWER_PELLET_TILES = [
  { x: 1, y: 3 },
  { x: 26, y: 3 },
  { x: 1, y: 23 },
  { x: 26, y: 23 },
];
```

Las cuatro celdas anteriores se escriben como `o` en `MAZE_STR` (reemplazando el `.` existente). `MAZE` sigue siendo la plantilla pristina; `createGame()` la copia a `game.grid`.

Constantes nuevas en `src/js/game.js`:

```js
const FRIGHTENED_DURATION = 360; // frames (~6 s a 60 fps)
const POWER_PELLET_SCORE = 50;
const GHOST_EAT_SCORE = 200;
```

Estado global nuevo en `createGame()`:

```js
{
  // ...campos existentes...
  frightenedUntil: 0, // tick en el que termina el modo asustado (0 = inactivo)
}
```

Estado nuevo por fantasma en `createGame()`:

```js
{
  // ...campos existentes...
  frightened: false, // true mientras el fantasma es comestible
}
```

Reglas de estado:

- Un Power Pellet es un tile de valor `4` en `game.grid`. Cuenta dentro de `dotsRemaining`.
- Comer un Power Pellet: `grid[y][x] = 0`, `score += 50`, `dotsRemaining--`, `frightenedUntil = tick + 360`, y cada fantasma pasa a `frightened = true`.
- Al activarse/reiniciarse el modo asustado, los fantasmas con `phase === 'free'` invierten `dir` a su opuesto.
- El modo asustado termina cuando `game.tick >= game.frightenedUntil`; al terminar, todos los fantasmas pasan a `frightened = false`.
- Comer un fantasma asustado: `score += 200`; el fantasma vuelve a su entrada de `GHOST_STARTS[i]` (`x`, `y`), `dir = 'up'`, `phase = 'waiting'`, `frightened = false`, `releaseFrame = game.tick + g.releaseDelay`.
- Los fantasmas en `waiting` no se mueven. Los fantasmas en `exiting` siguen saliendo hacia `PEN_EXIT`. Los fantasmas en `free` y asustados eligen una dirección aleatoria válida (sin invertir, salvo callejón).
- La condición de victoria no cambia: `dotsRemaining <= 0`.

## Implementation plan

1. **Tile y datos del Power Pellet.** En `src/js/maze.js`, cambiar `parseTile` para que `'o'` devuelva `4` y reemplazar por `o` las celdas `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)` en `MAZE_STR`. Exportar `POWER_PELLET_TILES` (o dejar las coordenadas documentadas en la constante) si hace falta para pruebas manuales; como mínimo dejar el tile `4` disponible en `MAZE`. En `src/js/game.js`, hacer que `createGame()` cuente `4` dentro de `dotsRemaining` igual que `2`.
   Prueba manual: abrir `src/index.html`, el mapa carga sin errores y `dotsRemaining` es el mismo total que antes (los 4 pellets reemplazan dots).

2. **Render del Power Pellet.** En `src/js/render.js`, dibujar los tiles `4` como un círculo sólido centrado en la celda, radio `6`, color `#ffb897`. Mantener los dots normales (`2`) como hasta ahora.
   Prueba manual: se ven 4 círculos grandes en las cuatro esquinas y los dots pequeños en el resto.

3. **Estado asustado y consumo del pellet.** En `src/js/game.js`, añadir `FRIGHTENED_DURATION`, `POWER_PELLET_SCORE`, `GHOST_EAT_SCORE` y el campo `frightenedUntil` en `createGame()`. Añadir `frightened: false` a cada fantasma. En `movePacman()`, al pisar un tile `4`: aplicar los mismos efectos base que un dot (`grid = 0`, `dotsRemaining--`) pero sumar `POWER_PELLET_SCORE`, activar `frightenedUntil = game.tick + FRIGHTENED_DURATION`, marcar todos los fantasmas como `frightened = true` e invertir `dir` de los fantasmas en fase `free`. En `update()`, al inicio del tick, si el modo asustado está activo y `game.tick >= game.frightenedUntil`, poner `frightenedUntil = 0` y `frightened = false` en todos los fantasmas.
   Prueba manual: comer un pellet suma 50, el contador de dots baja y el modo asustado expira tras ~6 segundos.

4. **Colisión, movimiento asustado y render de fantasmas.** En `src/js/game.js`, modificar `moveGhost()` para que un fantasma `free` y `frightened` elija una dirección aleatoria válida (sin invertir, salvo callejón). Modificar la colisión en `update()`: si el fantasma está `frightened`, sumar `GHOST_EAT_SCORE` y resetear solo ese fantasma a su inicio de pen (`waiting`, no asustado, `releaseFrame = game.tick + releaseDelay`); si no está asustado, mantener la lógica actual de perder vida y `resetPositions()`. En `resetPositions()`, limpiar también `frightenedUntil = 0` y `frightened = false` de cada fantasma. En `src/js/render.js`, si el fantasma está `frightened`, dibujar el cuerpo como contorno punteado azul (`#2121ff`) con fondo transparente y conservar los ojos blancos; si no, dibujarlo como hoy.
   Prueba manual: al comer un pellet los fantasmas se ven con contorno punteado azul y ojos blancos, se mueven al azar, Pac-Man puede comerlos por 200 puntos, el fantasma comido vuelve a la pen y reaparece luego con su escalonado; tocar un fantasma no asustado sigue quitando vida.

## Acceptance criteria

- [ ] Al abrir `src/index.html` se ven 4 Power Pellets (círculos grandes) en `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`.
- [ ] La consola no muestra errores y `MAZE` conserva sus valores originales.
- [ ] Comer un Power Pellet suma 50 puntos y reduce `dotsRemaining` en 1.
- [ ] Comer un Power Pellet activa el modo asustado por 360 frames; comer otro durante el modo reinicia el temporizador a 360 frames.
- [ ] Al activarse o reiniciarse el modo asustado, los fantasmas en fase `free` invierten su dirección de inmediato.
- [ ] Durante el modo asustado, todos los fantasmas no comidos se dibujan con contorno punteado azul, fondo transparente y ojos blancos visibles.
- [ ] Durante el modo asustado, los fantasmas `free` se mueven de forma aleatoria en intersecciones (sin invertir salvo callejón) y mantienen velocidad `0.1`.
- [ ] Si Pac-Man toca un fantasma asustado, suma 200 puntos, el fantasma vuelve a su celda inicial de pen en `waiting` no asustado y reaparece con `releaseFrame = game.tick + releaseDelay`.
- [ ] Un fantasma ya comido deja de verse asustado aunque el modo asustado global siga activo.
- [ ] Si Pac-Man toca un fantasma no asustado, pierde una vida, se reinician posiciones, se limpia el modo asustado y se conserva el escalonado de reinicio actual.
- [ ] Al terminar los 360 frames, los fantasmas no comidos vuelven a su aspecto y comportamiento normal.
- [ ] La victoria sigue ocurriendo al llegar `dotsRemaining` a 0 (incluyendo los 4 Power Pellets).
- [ ] Las reglas existentes siguen intactas: dot normal = 10 puntos, 3 vidas, túnel, puerta de pen y overlays `GANASTE`/`PERDISTE`.

## Decisions

- **Sí:** 4 Power Pellets en `(1,3)`, `(26,3)`, `(1,23)`, `(26,23)`. Reemplazan dots existentes, quedan simétricos y son la ubicación clásica.
- **Sí:** tile propio `4` (`o` en `MAZE_STR`). Hace explícita la diferencia entre dot y Power Pellet en datos y render.
- **Sí:** el Power Pellet cuenta en `dotsRemaining` y suma 50 puntos. Mantiene la condición de victoria actual y el valor arcade.
- **Sí:** duración del modo asustado de 360 frames. Encaja con el reloj por frames del juego.
- **Sí:** comer otro Power Pellet reinicia el temporizador a 360 frames.
- **Sí:** al activarse/reiniciarse el modo asustado, los fantasmas `free` invierten dirección. Da feedback inmediato del cambio de estado.
- **Sí:** fantasmas asustados `free` se mueven al azar en intersecciones, sin invertir salvo callejón. Mantiene alineación y simplifica la IA.
- **Sí:** comer un fantasma asustado da 200 puntos fijos y lo devuelve a la pen en `waiting` no asustado con `releaseFrame = game.tick + releaseDelay`.
- **No:** puntuación secuencial 200/400/800/1600. Añade estado extra y queda fuera del alcance pedido.
- **Sí:** aspecto asustado = contorno punteado azul (`#2121ff`), fondo transparente, ojos blancos visibles. Respeta el pedido del usuario y conserva legibilidad.
- **Sí:** todos los fantasmas no comidos se ven asustados (incluidos los de la pen). El estado visual es consistente con el estado global.
- **Sí:** Power Pellet dibujado como círculo sólido grande (radio 6, `#ffb897`). Mínimo y claro.
- **No:** parpadeo del pellet o aviso de fin de modo asustado. Es pulido adicional para otra spec.

## Risks

| Risk | Mitigation |
| --- | --- |
| El estado asustado global y el estado por fantasma se desincronizan (fantasma comido queda asustado o al revés). | Usar una sola fuente para el fin global (`frightenedUntil`) y limpiar `frightened` por fantasma al comerlo, al expirar y en `resetPositions()`. |
| Un fantasma comido dentro de la pen genera un caso raro de colisión/estado. | Pac-Man no entra a la pen; además la colisión con fantasma asustado solo aplica el reset del fantasma, sin depender de su fase. |
| Invertir dirección al asustar puede elegir una dirección inválida en un caso borde. | La inversión solo se aplica a fantasmas `free` y en el siguiente `moveGhost()` se vuelve a validar dirección en celda alineada; si la opuesta no es válida, la lógica actual elige una opción válida. |
| A 120 Hz el modo dura ~3 s en vez de ~6 s. | Aceptado: todo el juego ya corre por frames, igual que el escalonado de SPEC 01. |

## What is **not** in this spec

- Puntuación secuencial 200/400/800/1600 por cadena de fantasmas.
- Parpadeo o aviso visual del fin del modo asustado.
- Sonidos, música o animaciones nuevas.
- Cambios de velocidad por modo asustado.
- Regreso "solo ojos" del fantasma comido a la pen.
- Fruta, niveles, combos o cambios de vidas.

Cada uno de esos puntos, si llega, va en su propia spec.
