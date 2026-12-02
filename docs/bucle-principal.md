# Bucle principal y tiempo

**Objetivo.** Explica el modelo de tiempo del proyecto: el game loop de paso
fijo con acumulador e interpolación ([src/core/Game.ts](../src/core/Game.ts)),
el orden exacto de las fases de cada frame dentro del nivel
([src/levels/Level.ts](../src/levels/Level.ts)) y el flujo de entrada desde el
DOM hasta su consumo en el bucle ([src/systems/InputManager.ts](../src/systems/InputManager.ts)).
Incluye los diagramas F1, F2 y F3 del catálogo, la API pública de las clases
involucradas y los invariantes que, si se rompen, corrompen la simulación o la
interpolación de forma silenciosa.

Relacionado: [arquitectura.md](arquitectura.md) (capas, contratos y ADR),
[portales.md](portales.md) (qué hace `portals.update` / `renderViews` por
dentro), [glossario.md](glossario.md) (términos). Los detalles de
`Player.preStep`, la gun y las props se documentan en
[jugador-y-fisica.md](jugador-y-fisica.md); aquí solo se citan como
consumidores del bucle.

Fuentes principales: [src/core/Game.ts](../src/core/Game.ts),
[src/levels/Level.ts](../src/levels/Level.ts),
[src/gameplay/Entity.ts](../src/gameplay/Entity.ts),
[src/gameplay/Player.ts](../src/gameplay/Player.ts),
[src/systems/InputManager.ts](../src/systems/InputManager.ts),
[src/config.ts](../src/config.ts:1).

---

## Modelo de tiempo: dos frecuencias

El bucle corre a **dos frecuencias distintas** que no deben confundirse:

| Frecuencia | Conduce | Con qué `dt`/`alpha` |
|---|---|---|
| **Render** (cadencia del monitor, `requestAnimationFrame`) | `Game.start()` → `tick()` | 1 `render(alpha)` por frame de pantalla. |
| **Simulación** (fija, 60 Hz) | `Game.advance()` → acumulador | N `update(FIXED_STEP)` por frame; `FIXED_STEP = 1/60` s. |

- [`FIXED_STEP = 1/60`](../src/config.ts:1) y [`MAX_FRAME_TIME = 0.25`](../src/config.ts:2)
  viven en [src/config.ts](../src/config.ts). El mundo de Rapier usa el mismo
  paso: [`PhysicsWorld.step(dt)`](../src/systems/PhysicsWorld.ts:51) asigna
  `world.timestep = dt` antes de integrar.
- La frecuencia de pantalla **no importa a la simulación**: un monitor a 144 Hz
  o a 60 Hz produce la misma secuencia de pasos de física; solo cambia cuántas
  veces se interpola el render. Es la razón de ser del paso fijo
  ([ADR-004](adr/ADR-004-paso-fijo.md)): con paso variable el cruce de portales
  —que compara poses de dos pasos consecutivos— se vuelve inestable.
- `alpha ∈ [0, 1)` es la fracción de paso restante (`acc / FIXED_STEP`); es lo
  que permite al render mostrar un estado "entre" dos pasos de física.

```
frame de pantalla (raf)
┌──────────────────────────────────────────────────────────────────────┐
│ advance(frameTime)                                                   │
│   acc += min(frameTime, 0.25)                                        │
│   while acc >= 1/60:  update(1/60)   ← 0, 1 o N veces               │
│   alpha = acc / (1/60)                                               │
│ render(alpha)                                                        │
└──────────────────────────────────────────────────────────────────────┘
```

---

## Mapa de módulos

| Módulo | Archivo | API pública | Rol en el bucle |
|---|---|---|---|
| Game loop | [src/core/Game.ts](../src/core/Game.ts) | [`IGame`](../src/types/contracts.ts:37): `advance / start / stop / paused` | Acumulador de paso fijo + lazo `raf`. |
| Escenas | [src/core/SceneManager.ts](../src/core/SceneManager.ts) | [`ISceneManager`](../src/types/contracts.ts:31) | Reenvía `update(dt)` / `render(alpha)` a la escena actual. |
| Nivel | [src/levels/Level.ts](../src/levels/Level.ts) | [`ILevel`](../src/types/contracts.ts:165) | Define el **orden** de las fases de `update` y `render`. |
| Entidad base | [src/gameplay/Entity.ts](../src/gameplay/Entity.ts) | [`Entity`](../src/types/contracts.ts:110): `captureState / syncMesh / resetInterpolation` | Interpolación de mallas (prev→current). |
| Jugador | [src/gameplay/Player.ts](../src/gameplay/Player.ts) | [`IPlayer`](../src/types/contracts.ts:124) | `preStep` (movimiento kinemático); `syncMesh` (cámara + look). |
| Mecanismos | [src/gameplay/Door.ts](../src/gameplay/Door.ts:48), [src/gameplay/Button.ts](../src/gameplay/Button.ts:55), [src/gameplay/ExitZone.ts](../src/gameplay/ExitZone.ts:42) | `Entity` | `Door`: `preStep` (movimiento cinemático); `Button`/`ExitZone`: `update` (sensores). |
| Props | [src/gameplay/Prop.ts](../src/gameplay/Prop.ts:43) | [`IProp`](../src/types/contracts.ts:132) | `update`: detección de impacto por desaceleración. |
| Controllers | [src/gameplay/PortalGun.ts](../src/gameplay/PortalGun.ts:41), [src/gameplay/FootstepController.ts](../src/gameplay/FootstepController.ts:36), [src/gameplay/PropHolder.ts](../src/gameplay/PropHolder.ts:47) | [`Controller`](../src/types/contracts.ts:164) | `update`: disparo, audio de locomoción, agarre. |
| Entrada | [src/systems/InputManager.ts](../src/systems/InputManager.ts:32) | [`IInput`](../src/types/contracts.ts:54) | Eventos DOM → estado `down` / `pressed` / look acumulado. |
| Física | [src/systems/PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:51) | [`IPhysicsWorld`](../src/types/contracts.ts:79) | `step` (Rapier), `moveCharacter`, `moveKinematic`. |
| Portales | [src/systems/PortalSystem.ts](../src/systems/PortalSystem.ts:131) | [`IPortalSystem`](../src/types/contracts.ts:139) | `update`: cruce/teletransporte; `renderViews`: clones + vistas. |
| Render | [src/systems/Renderer.ts](../src/systems/Renderer.ts) | [`IRenderer`](../src/types/contracts.ts:99) | `render()` de la escena; `renderTo` para los RT de los portales. |

---

## F1 — Game loop (paso fijo con acumulador)

Secuencia por frame de pantalla
([Game.start()](../src/core/Game.ts:50), [Game.advance()](../src/core/Game.ts:35)):

```mermaid
sequenceDiagram
    participant RAF as requestAnimationFrame
    participant G as Game
    participant SM as SceneManager
    participant LV as Level
    RAF->>G: tick()
    G->>G: frameTime = now() - lastTime (0 en el primer frame)
    G->>G: t = min(frameTime, MAX_FRAME_TIME = 0.25)
    alt Game.paused
        G->>G: 0 pasos, el acumulador queda congelado
    else normal
        G->>G: acc += t
        loop while acc >= FIXED_STEP (1/60)
            G->>SM: update(FIXED_STEP)
            SM->>LV: update(dt) [ver F2]
            G->>G: acc -= FIXED_STEP
        end
    end
    G->>G: alpha = acc / FIXED_STEP
    G->>SM: render(alpha)
    SM->>LV: render(alpha)
    G->>RAF: raf(tick) si sigue running
```

Detalles que el diagrama no muestra:

- **Anti *spiral of death*** ([Game.ts:39](../src/core/Game.ts:39)):
  `frameTime` se recorta a `MAX_FRAME_TIME = 0.25 s`. Si la pestaña estuvo
  oculta 5 s, el frame siguiente ejecuta como mucho 15 pasos (0.25 · 60) y no
  se queda "atrasando" en una espiral de simulación cada vez más larga.
- **Primer frame**: `start()` pone `lastTime = null`, por lo que el primer
  `frameTime` es `0` (sin paso de física, solo `render(0)`).
- **Pausa** ([Game.ts:36](../src/core/Game.ts:36)): `advance` devuelve
  `{ steps: 0, alpha: acc / FIXED_STEP }` —el acumulador **no se modifica**—,
  así que al reanudar no hay "salto" de simulación. `tick` sigue llamando a
  `render(alpha)` con ese alpha congelado (la escena se ve quieta, no se
  detiene el render). *Estado real*: `Game.paused` existe y está testeado, pero
  hoy **no hay nada en la app que lo active**; la acción `'pause'` (emite el
  `InputManager` al liberar el pointer lock) aún no tiene consumidor —la UI de
  pausa es parte de la fase de `ui/` pendiente. Ver
  [guia-desarrollo.md](guia-desarrollo.md) (estado de `main.ts`).
- **Error en `update` no se captura**: si una entidad lanza, el error sube por
  `advance` y rompe el lazo (comportamiento probado en
  [tests/core/Game.test.ts](../tests/core/Game.test.ts)); es intencional —un
  paso corrupto no debe interpolarse.
- **Injectabilidad**: el constructor acepta `GameOptions { now, raf, caf }`
  ([Game.ts:9](../src/core/Game.ts:9)) para probar el lazo con reloj y `raf`
  falsos, sin `performance` ni DOM.
- **`stop()`** ([Game.ts:68](../src/core/Game.ts:68)) cancela el frame
  pendiente con `caf` y limpia `lastTime`; un `start()` posterior reanuda con
  `frameTime = 0`.

---

## F2 — Orden de un frame dentro del nivel

Cada `update(dt)` del loop es un **paso de simulación completo** de
[`Level.update()`](../src/levels/Level.ts:82); cada `render(alpha)` es la
pasada de [`Level.render()`](../src/levels/Level.ts:93). `SceneManager` es
transparente: solo reenvía a la escena actual
([SceneManager.update()](../src/core/SceneManager.ts:34),
[SceneManager.render()](../src/core/SceneManager.ts:40)).

```mermaid
sequenceDiagram
    participant LV as Level
    participant E as Entidades
    participant PHY as PhysicsWorld (Rapier)
    participant PS as PortalSystem
    participant C as Controllers
    participant IN as InputManager
    participant RV as Renderer
    Note over LV,IN: update(dt = 1/60) — N veces por frame
    LV->>E: 1. captureState() de todas (prev = pose actual)
    LV->>E: 2. preStep?.(dt) — Player: velocidad→moveCharacter→setNextKinematic, Door: moveKinematic
    LV->>PHY: 3. physics.step(FIXED_STEP) — integra, aplica las traducciones kinemáticas
    LV->>PS: 4. portals.update(dt) — cruce: compare prev vs pose nueva, teletransporta
    PS->>E: resetInterpolation() + onTeleport?(T) + evento portal:crossed
    LV->>E: 5. update(dt) — sensores: Button (queryOverlaps), ExitZone, Prop (impacto)
    LV->>C: 6. controllers.update(dt) — PortalGun (fire), Footsteps, PropHolder
    LV->>IN: 7. input.endStep() — limpia el set pressed
    Note over LV,RV: render(alpha) — 1 vez por frame de pantalla
    LV->>E: 8. syncMesh(alpha) — lerp/slerp prev→pose, Player: consumeLook + cámara
    LV->>RV: 9. camera.updateMatrixWorld(true)
    LV->>PS: 10. portals.renderViews — clones.update (tras syncMesh) + pasadas ping-pong
    LV->>RV: 11. renderer.render()
```

### Por qué ese orden

1. **`captureState` antes de `physics.step`** ([Level.ts:84](../src/levels/Level.ts:84)):
   cada entidad guarda su pose actual en `prevPosition/prevRotation`
   ([BaseEntity.captureState()](../src/gameplay/Entity.ts:33)). El paso de
   física la mueve; el render luego interpola entre "antes del paso" y "después
   del paso". Si faltara, `prev` se duplicaría con `curr` y la interpolación
   no suavizaría nada.
2. **`preStep` antes de `physics.step`** ([Level.ts:85](../src/levels/Level.ts:85)):
   las entidades **kinemáticas** deciden su movimiento *antes* de integrar.
   `Player.preStep` ([Player.ts:47](../src/gameplay/Player.ts:47)) calcula la
   velocidad deseada, llama a
   [`PhysicsWorld.moveCharacter()`](../src/systems/PhysicsWorld.ts:136)
   (`computeColliderMovement` del `KinematicCharacterController` +
   `setNextKinematicTranslation`); `Door.preStep`
   ([Door.ts:48](../src/gameplay/Door.ts:48)) fija su posición objetivo con
   [`moveKinematic()`](../src/systems/PhysicsWorld.ts:156). `physics.step`
   entonces aplica esas traducciones e integra el resto del mundo. Este es el
   patrón estándar de Rapier para personajes: la resolución de colisión del
   personaje se calcula contra el estado del paso *anterior*.
3. **`portals.update` después de `physics.step`** ([Level.ts:87](../src/levels/Level.ts:87)):
   la detección de cruce ([PortalSystem.update()](../src/systems/PortalSystem.ts:131))
   compara la pose anterior (guardada en `tracked` con la pose que *terminó*
   el paso previo) con la pose resultante de *este* paso; si se evaluara
   antes, decidiría sobre un estado ya vencido y el cruce se desfasaría un
   paso.
4. **Sensores después del cruce** ([Level.ts:88](../src/levels/Level.ts:88)):
   `Button.update` y `ExitZone.update` usan `queryOverlaps` sobre el estado ya
   teletransportado; así un jugador que cruza hacia una zona de salida la
   completa en el mismo paso, y una prop que cae sobre un botón lo aprieta con
   la posición final del paso.
5. **`input.endStep` al final de cada paso** ([Level.ts:90](../src/levels/Level.ts:90)):
   el set `pressed` (edges) se limpia **una vez por paso de simulación**, no
   una vez por frame: cada `update` consume lo que hubo hasta ese momento. Ver
   F3.
6. **Render: `syncMesh` antes de `renderViews`** ([Level.ts:94](../src/levels/Level.ts:94),
   [PortalSystem.renderViews()](../src/systems/PortalSystem.ts:186)): los
   clones del cuerpo partido leen `matrixWorld` **ya interpolado**, y las
   pasadas de vistas deben renderizar la escena con los clones recortados. El
   detalle completo vive en [portales.md](portales.md) (orden del render).

### Fases por responsabilidad (resumen)

| Fase | Quién la ejecuta | Qué hace |
|---|---|---|
| `captureState` | Todas las [`Entity`](../src/types/contracts.ts:110) | Guarda `prev` de pose para la interpolación. |
| `preStep` | [`Player`](../src/gameplay/Player.ts:47), [`Door`](../src/gameplay/Door.ts:48) | Movimiento kinemático (jugar = `moveCharacter`; puerta = `moveKinematic`). |
| `physics.step` | [`PhysicsWorld`](../src/systems/PhysicsWorld.ts:51) | Integra Rapier (gravidad, colisiones, CCD); aplica kinemáticas. |
| `portals.update` | [`PortalSystem`](../src/systems/PortalSystem.ts:131) | Detección de cruce y teletransporte conservando el momento. |
| `update` (entidades) | [`Button`](../src/gameplay/Button.ts:55), [`ExitZone`](../src/gameplay/ExitZone.ts:42), [`Prop`](../src/gameplay/Prop.ts:43) | Sensores y eventos (`button:*`, `level:completed`, `prop:impact`). |
| `update` (controllers) | [`PortalGun`](../src/gameplay/PortalGun.ts:41), [`FootstepController`](../src/gameplay/FootstepController.ts:36), [`PropHolder`](../src/gameplay/PropHolder.ts:47) | Disparo (consume edges), audio de locomoción, agarre/liberación. |
| `endStep` | [`InputManager`](../src/systems/InputManager.ts:83) | Limpia `pressed`. |
| `syncMesh` | Todas las entidades; `Player` además mueve la cámara | Interpolación `prev → pose` con `alpha`; consume el look acumulado. |
| `renderViews` / `render` | [`PortalSystem`](../src/systems/PortalSystem.ts:186), [`Renderer`](../src/systems/Renderer.ts) | Clones + vistas de portal; frame final a pantalla. |

Los `Controller` ([`Controller`](../src/types/contracts.ts:164)) son
"entidades sin cuerpo" que se registran con
[`Level.addController()`](../src/levels/Level.ts:78) y reciben `update(dt)` en
el mismo paso; el orden exacto en el que se crean en
[main.ts](../src/main.ts:45) es `PortalGun → FootstepController → PropHolder`.

---

## Interpolación de mallas (`alpha`)

Vive en [BaseEntity](../src/gameplay/Entity.ts:18); las tres piezas:

| Método | Cuándo | Qué hace |
|---|---|---|
| [`captureState()`](../src/gameplay/Entity.ts:33) | Inicio de **cada paso fijo** (`Level.update`) | Copia la pose actual del cuerpo a `prevPosition`/`prevRotation`. |
| [`syncMesh(alpha)`](../src/gameplay/Entity.ts:40) | **Cada frame de render** (`Level.render`) | Lee la pose *viva* del cuerpo y hace `lerp(prev, curr, alpha)` en posición y `slerp` en rotación de la malla. |
| [`resetInterpolation()`](../src/gameplay/Entity.ts:56) | Tras cada teletransporte (`PortalSystem.teleport`) | Re-copia la pose nueva a `prev`; sin esto la malla "se estira" entre ambos portales en el siguiente `syncMesh`. |

Consecuencias prácticas:

- **Con 0 pasos en el frame** (frecuencia de pantalla menor que 60 Hz)
  `prev` y `curr` son la misma pose y el `lerp` es neutro: la imagen se
  mantiene estable y `alpha` crece hasta el siguiente paso.
- **Con N > 1 pasos** (frecuencia mayor, o frame largo) solo el último paso
  aporta estado nuevo; los intermedios simplemente no se ven —la simulación
  no se pierde.
- [`Player.syncMesh()`](../src/gameplay/Player.ts:115) sobrescribe la base:
  interpola la **cámara** (no una malla) entre `prev` y `curr`, suma
  `PLAYER.eyeOffset`, aplica `rotation.set(pitch, yaw, 0, 'YXZ')` y —solo aquí—
  consume el look con [`consumeLook()`](../src/systems/InputManager.ts:71).
  El look se aplica **en el render, no en el paso de física**: si un frame
  tiene dos pasos de simulación, la mira no se aplica dos veces.

---

## F3 — Entrada (pointer lock y acciones)

El [`InputManager`](../src/systems/InputManager.ts:32) traduce eventos DOM
(asíncronos, fuera del bucle) en tres estados que el bucle consume:

```mermaid
flowchart TD
    subgraph DOM["Eventos DOM (asíncronos, fuera del bucle)"]
        KD["keydown / keyup<br/>KEY_MAP: W/S/A/D + flechas, Space, E"]
        MD["mousedown / mouseup<br/>solo si isLocked · botón 0 / 2"]
        MM["mousemove<br/>solo si isLocked · lookX += movementX"]
        PLC["pointerlockchange<br/>liberado → pressed.add('pause')"]
        BL["blur → limpia teclas down"]
        CM["contextmenu → preventDefault"]
    end
    subgraph ST["Estado de InputManager"]
        DN["Set down · acciones mantenidas"]
        PR["Set pressed · edges pendientes de consumir"]
        ACC["lookX / lookY · mira acumulada"]
    end
    subgraph CON["Consumo dentro del bucle"]
        PRE["preStep (cada paso fijo):<br/>getMoveAxis() · wasPressed('jump')"]
        CTL["controllers.update (cada paso fijo):<br/>wasPressed('firePrimary' / 'fireSecondary') · wasPressed('interact')"]
        SYN["Player.syncMesh (render):<br/>consumeLook() → yaw / pitch"]
        END["input.endStep() (fin de cada paso fijo):<br/>pressed.clear()"]
    end
    KD -->|down.add, pressed.add si !ev.repeat| ST
    MD -->|down.add + pressed.add| ST
    MM --> ACC
    PLC -->|down.clear + look a 0| ST
    BL --> ST
    DN --> PRE
    PR --> PRE
    PR --> CTL
    ACC --> SYN
    END -. una vez por paso fijo .-> PR
```

Detalles:

- **`down` vs `pressed`** ([InputManager.ts:35](../src/systems/InputManager.ts:35)):
  `down` es el estado sostenido (se lee con `isDown` y lo usa
  [`getMoveAxis()`](../src/systems/InputManager.ts:64), que normaliza
  diagonales). `pressed` es el *edge* de pulsación (se lee con
  [`wasPressed()`](../src/systems/InputManager.ts:60)) y se limpia en
  [`endStep()`](../src/systems/InputManager.ts:83) **al final de cada paso
  fijo** —no por frame. Por eso un clic entre pasos de física no se pierde: el
  edge espera al siguiente `update` y solo lo consume una vez.
- **Teclas**: el mapa [`KEY_MAP`](../src/systems/InputManager.ts:12) traduce
  `ev.code` a acción; `pressed` solo se marca si `!ev.repeat` (autorrepetición
  del SO no re-salta). `blur` limpia las teclas sostenidas para que no queden
  "pegadas" al volver a la pestaña.
- **Ratón**: los clics de disparo **solo cuentan con pointer lock activo**
  ([onMouseDown](../src/systems/InputManager.ts:114)); sin lock, el clic del
  canvas se usa para *pedir* el lock ([main.ts:64](../src/main.ts:64)).
  `mousemove` acumula `movementX/Y` **solo con lock** ([onMouseMove](../src/systems/InputManager.ts:127));
  el consumo y la sensibilidad (`PLAYER.lookSensitivity`) viven en
  [`Player.look()`](../src/gameplay/Player.ts:97), aplicado en `syncMesh`.
- **Pointer lock**: [`lockPointer()`](../src/systems/InputManager.ts:79) pide
  el lock; [`onPointerLockChange()`](../src/systems/InputManager.ts:138) al
  liberarlo agrega `'pause'` a `pressed` y resetea `down`/look. Hoy `'pause'`
  no tiene consumidor (ver "Pausa" en F1); es el hook preparado para la UI.
- **Bloqueo del menú contextual**: `contextmenu` se previene en el canvas
  ([onContextMenu](../src/systems/InputManager.ts:134)) para que el clic
  derecho dispare portal naranja sin abrir el menú del navegador.
- **Disposición**: [`dispose()`](../src/systems/InputManager.ts:87) quita
  todos los listeners registrados; lo llama el cierre de la app.

---

## API pública de las clases

| Clase | Constructor | Métodos relevantes |
|---|---|---|
| [`Game`](../src/core/Game.ts:15) | `new Game({ update(dt), render(alpha) }, opts?)` con `opts = { now, raf, caf }` | [`advance(frameTime)`](../src/core/Game.ts:35) → `{ steps, alpha }`; [`start()`](../src/core/Game.ts:50); [`stop()`](../src/core/Game.ts:68); `paused: boolean` |
| [`SceneManager`](../src/core/SceneManager.ts:3) | `new SceneManager()` | [`change(scene)`](../src/core/SceneManager.ts:11) (token de cancelación); `update(dt)`; `render(alpha)`; `current` |
| [`Level`](../src/levels/Level.ts:13) | `new Level(deps, data)` con [`LevelDeps`](../src/types/contracts.ts:163) | [`update(dt)`](../src/levels/Level.ts:82); [`render(alpha)`](../src/levels/Level.ts:93); `add / remove / addController / getEntity / dispose` |
| [`BaseEntity`](../src/gameplay/Entity.ts:18) | `super(id, kind, deps)` | [`captureState()`](../src/gameplay/Entity.ts:33); [`syncMesh(alpha)`](../src/gameplay/Entity.ts:40); [`resetInterpolation()`](../src/gameplay/Entity.ts:56); `update(dt)` (no-op por defecto) |
| [`InputManager`](../src/systems/InputManager.ts:32) | `new InputManager({ target, canvas, doc })` | [`isDown(a)`](../src/systems/InputManager.ts:56); [`wasPressed(a)`](../src/systems/InputManager.ts:60); [`getMoveAxis()`](../src/systems/InputManager.ts:64); [`consumeLook()`](../src/systems/InputManager.ts:71); [`lockPointer()`](../src/systems/InputManager.ts:79); [`endStep()`](../src/systems/InputManager.ts:83); `isLocked`; `dispose()` |
| [`PhysicsWorld`](../src/systems/PhysicsWorld.ts) | `await PhysicsWorld.create()` | [`step(dt)`](../src/systems/PhysicsWorld.ts:51); [`moveCharacter(body, desired, dt)`](../src/systems/PhysicsWorld.ts:136); [`moveKinematic(body, position)`](../src/systems/PhysicsWorld.ts:156); `getPose / setPose / setVelocity / …` |
| [`PortalSystem`](../src/systems/PortalSystem.ts) | `new PortalSystem({ physics, bus, renderer })` | [`update(dt)`](../src/systems/PortalSystem.ts:131); [`renderViews(renderer, camera)`](../src/systems/PortalSystem.ts:186); `place / track / untrack / …` |

En el arranque, [`main.ts`](../src/main.ts:58) conecta todo así:
`new Game({ update: (dt) => scenes.update(dt), render: (alpha) =>
scenes.render(alpha) }).start()`. El HUD (contador de FPS/posición) corre en
un **segundo `requestAnimationFrame` independiente** ([main.ts:121](../src/main.ts:121))
solo para lectura —no participa del bucle de simulación (ver
[guia-desarrollo.md](guia-desarrollo.md), estado de `main.ts`).

---

## Tests del módulo

- Bucle y acumulador (con `raf`/reloj falsos):
  [tests/core/Game.test.ts](../tests/core/Game.test.ts) — 1/60 → 1 paso,
  1/30 → 2 pasos, recorte de `MAX_FRAME_TIME` (5 s → 15 pasos), remanente entre
  llamadas, pausa (acumulador congelado), `stop`/doble `start`, propagación de
  errores.
- Orden de nivel y limpieza: [tests/levels/Level.test.ts](../tests/levels/Level.test.ts),
  [tests/levels/LevelDispose.test.ts](../tests/levels/LevelDispose.test.ts).
- Entrada: [tests/systems/InputManager.test.ts](../tests/systems/InputManager.test.ts)
  (maps de teclas, `down`/`pressed`, `endStep`, pointer lock, `blur`).
- Interpolación: [tests/gameplay/Entity.test.ts](../tests/gameplay/Entity.test.ts).
- Cruce en el orden real del bucle (Rapier WASM):
  [tests/systems/PortalSystemCrossing.test.ts](../tests/systems/PortalSystemCrossing.test.ts),
  [tests/systems/PlayerCrossing.test.ts](../tests/systems/PlayerCrossing.test.ts).

---

## Puntos frágiles e invariantes

Si se rompen, la simulación o el render se corrompen **silenciosamente**:

1. **`captureState()` antes de `physics.step` de cada paso**
   ([Level.ts:84](../src/levels/Level.ts:84)): si falta, `prev` se iguala a
   `curr` y la interpolación deja de suavizar (o, peor, usa estado de un paso
   atrás y el movimiento "danza" a 30 Hz).
2. **Orden completo de `Level.update`** ([Level.ts:82](../src/levels/Level.ts:82)):
   `portals.update` necesita el resultado de `physics.step` (poses del paso
   actual), y los sensores necesitan el resultado del cruce. Mover cualquiera
   de las tres una posición desfasa el cruce un paso o pierde triggers de
   botón/salida.
3. **`resetInterpolation()` + `Player.onTeleport` tras cada teletransporte**
   ([PortalSystem.teleport()](../src/systems/PortalSystem.ts:154),
   [Player.onTeleport()](../src/gameplay/Player.ts:85)): sin `prev`
   re-sincronizado, el siguiente `syncMesh` interpola entre el lado antiguo y
   el nuevo y la malla se "estira" a través de la pared.
4. **`input.endStep()` una vez por paso fijo, al final**
   ([Level.ts:90](../src/levels/Level.ts:90)): si se llama por frame de
   render, un frame con 2 pasos perdería el edge del segundo; si no se llama,
   `jump`/disparo se repiten cada paso mientras la tecla quede en `pressed`.
5. **Look se consume solo en `Player.syncMesh`**
   ([Player.ts:116](../src/gameplay/Player.ts:116)): `consumeLook()` zera el
   acumulador; llamarlo dos veces por frame (o dejar de llamarlo) duplica o
   acumula la rotación de la cámara. La sensibilidad y el clamp de pitch viven
   solo en `Player.look`.
6. **`MAX_FRAME_TIME` es un contrato del bucle** ([config.ts:2](../src/config.ts:2)):
   el test "5 s → 15 pasos" lo fija; subir el clamp hace que un regreso de
   pestaña oculta dispare cientos de pasos seguidos (y suene todo el audio de
   una vez).
7. **Un solo `KinematicCharacterController` por `PhysicsWorld`**
   ([PhysicsWorld.ts:38](../src/systems/PhysicsWorld.ts:38)):
   `moveCharacter` lo usa el jugador; añadir más jugadores requeriría
   generalizar la fachada (documentar la limitación, invariantes generales §6.8
   del plan).
8. **`FIXED_STEP` es compartido**: el acumulador de `Game`, el
   `world.timestep` de Rapier y los umbrales de impacto/pasos del audio
   asumen 60 Hz; cambiar la frecuencia exige revisar
   [`config.ts`](../src/config.ts) y los tests que codifican `1/60`.
9. **`Game` no captura errores de `update`** (intencional): el lazo muere a
   propósito ante un paso corrupto; no envolverlo en `try/catch` "para que no
   se caiga" sin pensarlo.
