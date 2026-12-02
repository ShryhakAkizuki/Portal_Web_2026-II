# Jugador y física

**Objetivo.** Describe el control de personaje (kinemático con
`KinematicCharacterController`), los grupos de colisión y los `userData.kind`
que alimentan todas las consultas de física, los mecanismos
(botón→puerta **solo por bus**, diagrama E1), el agarre de props
(diagrama E2), la portal gun (diagrama E3), la entrada
(teclado/ratón/pointer lock) y los controllers de locomoción/audio. Cada
diagrama cita sus archivos fuente; si cambia el código, se actualiza su
diagrama en el mismo PR.

Relacionado: [bucle-principal.md](bucle-principal.md) (cuándo se llama
`preStep`/`update`/`syncMesh`; el diagrama F3 completo de la entrada),
[portales.md](portales.md) (qué hace `portals.place` y `onTeleport` por
dentro), [bus-de-eventos.md](bus-de-eventos.md) (tabla completa de eventos),
[niveles.md](niveles.md) (de dónde salen las entidades), [guia-desarrollo.md](guia-desarrollo.md)
(controles y estado provisional de `main.ts`, D5), [glossario.md](glossario.md)
(términos).

Fuentes principales: [src/gameplay/Player.ts](../src/gameplay/Player.ts),
[src/systems/PhysicsWorld.ts](../src/systems/PhysicsWorld.ts),
[src/gameplay/Button.ts](../src/gameplay/Button.ts),
[src/gameplay/Door.ts](../src/gameplay/Door.ts),
[src/gameplay/Prop.ts](../src/gameplay/Prop.ts),
[src/gameplay/PropHolder.ts](../src/gameplay/PropHolder.ts),
[src/gameplay/PortalGun.ts](../src/gameplay/PortalGun.ts),
[src/systems/InputManager.ts](../src/systems/InputManager.ts),
[src/config.ts](../src/config.ts).

---

## Mapa de módulos

| Módulo | Archivo | Interfaz / API pública | Rol |
|---|---|---|---|
| Jugador | [src/gameplay/Player.ts](../src/gameplay/Player.ts) | [`IPlayer`](../src/types/contracts.ts:124) | Personaje kinemático en primera persona. |
| Física (fachada) | [src/systems/PhysicsWorld.ts](../src/systems/PhysicsWorld.ts) | [`IPhysicsWorld`](../src/types/contracts.ts:79) | Encapsula Rapier: cuerpos, raycasts, overlaps, controlador de personaje. |
| Botón | [src/gameplay/Button.ts](../src/gameplay/Button.ts) | extiende `Mechanism` (`kind: 'button'`) | Sensor de presión → `button:pressed/released`. |
| Puerta | [src/gameplay/Door.ts](../src/gameplay/Door.ts) | extiende `Mechanism` (`kind: 'door'`) | Lógica `all`/`any` sobre botones → `door:changed`. |
| Prop (cubo) | [src/gameplay/Prop.ts](../src/gameplay/Prop.ts) | [`IProp`](../src/types/contracts.ts:132) | Cubo dinámico agarrable; detección de impacto. |
| Agarre | [src/gameplay/PropHolder.ts](../src/gameplay/PropHolder.ts) | [`Controller`](../src/types/contracts.ts:164) | Raycast de interacción, seguimiento, liberación. |
| Portal gun | [src/gameplay/PortalGun.ts](../src/gameplay/PortalGun.ts) | [`Controller`](../src/types/contracts.ts:164) | Disparo por ray; viewmodel anclado a cámara. |
| Viewmodel | [src/gameplay/portalGunViewmodel.ts](../src/gameplay/portalGunViewmodel.ts) | interno | Retroceso, flash y tinte por color. |
| Pasos (audio) | [src/gameplay/FootstepController.ts](../src/gameplay/FootstepController.ts) | `Controller` | Paso/salto/aterrizaje desde el estado del jugador. |
| Entrada | [src/systems/InputManager.ts](../src/systems/InputManager.ts) | [`IInput`](../src/types/contracts.ts:54), [`Action`](../src/types/contracts.ts:53) | Teclado/ratón, Pointer Lock, `down`/`pressed`. |
| Contratos | [src/types/contracts.ts](../src/types/contracts.ts:66) | `BodyUserData`, `RayHit`, `ShapeDesc`, `BodyDesc` | Tipos compartidos de física. |
| Constantes | [src/config.ts](../src/config.ts:8) | `PLAYER`, `GROUPS`, `ALL_GROUPS`, `interactionGroups`, `INTERACT_RANGE`, `HOLD_DISTANCE`, `PROP_IMPACT`, `FOOTSTEP_*` | Ajuste centralizado. |

---

## Jugador: personaje kinemático

El jugador **no** es un cuerpo dinámico: es una cápsula *kinematic position
based* que se mueve con un `KinematicCharacterController` de Rapier. La física
resuelve colisión contra el mundo (no cae a través del piso, sube escalones,
resbala en pendientes), pero la **orientación** no la lleva la física: la
maneja `Player` con `yaw`/`pitch` (el jugador nunca "gira" como objeto 3D; la
cámara rota).

### Cuerpo

[Player](../src/gameplay/Player.ts:17) crea un único cuerpo
([constructor](../src/gameplay/Player.ts:28)):

| Propiedad | Valor | Fuente |
|---|---|---|
| Tipo | `kinematic` | [Player.ts](../src/gameplay/Player.ts:33) |
| Forma | cápsula `radius 0.3` + `halfHeight 0.6` (alto total 1.8 m, "pies" a −0.9 del centro) | [`PLAYER`](../src/config.ts:8) |
| Posición inicial | `spawn.position + [0, 0.9, 0]` (pies → centro) | [Player.ts](../src/gameplay/Player.ts:34) |
| Ojo | centro + `eyeOffset` 0.7 m | [Player.eyePosition](../src/gameplay/Player.ts:80) |
| `userData` | `{ entityId: 'player', kind: 'player' }` | [Player.ts](../src/gameplay/Player.ts:40) |
| Malla | avatar placeholder, **solo visible a través de los portales** (capa `LAYER_AVATAR`) | [Player.ts](../src/gameplay/Player.ts:44) |

### Controlador de personaje (único, en la fachada)

[PhysicsWorld](../src/systems/PhysicsWorld.ts:38) crea **un solo**
`KinematicCharacterController` para todo el mundo:

| Parámetro | Valor | Fuente |
|---|---|---|
| `stepHeight` base | 0.01 m (≈ ninguna; todo el escalonamiento lo hace el autostep) | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:38) |
| Autostep | 0.3 m de subida máxima (peldaños de la test-room de 0.2–0.25 m; el de 0.35 m se salta) | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:39) |
| Snap-to-ground | 0.2 m (se "pega" al suelo al aterrizar) | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:40) |
| Deslizamiento | habilitado | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:41) |
| Pendiente máxima a escalar | 50° | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:42) |
| Pendiente mínima para resbalar | 60° | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:43) |

> **Invariante:** solo hay **un** controlador por `PhysicsWorld` (lo usa el
> jugador). Si se añaden múltiples jugadores, la fachada debe documentar la
> limitación y crear uno por personaje.

### Flujo por paso: `Player.preStep`

Se ejecuta **antes** de `physics.step` en cada paso fijo
(orden completo en [bucle-principal.md](bucle-principal.md), F2):

1. **Eje de movimiento** desde la entrada: `input.getMoveAxis()`
   (`x` derecha, `y` adelante; diagonales normalizadas).
2. **Velocidad horizontal** en el marco del yaw:
   `v = rotY(yaw) · axis · walkSpeed` (5 m/s) —
   [Player.preStep()](../src/gameplay/Player.ts:47).
3. **Gravedad**: `v.y += −9.81 · dt`; si está en el suelo y caía, `v.y = 0`.
4. **Salto**: `wasPressed('jump') && grounded` → `v.y = 5` (edge: solo un
   salto por pulsación).
5. **`moveCharacter`** ([PhysicsWorld.moveCharacter()](../src/systems/PhysicsWorld.ts:136)):
   `computeColliderMovement` → `setNextKinematicTranslation(
   pos + movement)`. Rapier resuelve el movimiento contra el mundo y devuelve
   `movement` real (lo que *pudo* moverse) y `grounded`.
6. **Ajuste de "tope"**: si subía (`v.y > 0`) pero el movimiento vertical real
   quedó por debajo de lo deseado (tolerancia `1e-4`), `v.y = 0` — el jugador
   golpeó un techo y deja de "pegarse" a él.
7. La orientación la aplica `syncMesh(alpha)` (cada frame, no cada paso):
   copia la posición interpolada a la cámara y le pone
   `rotation = (pitch, yaw, 0, 'YXZ')` — [Player.syncMesh()](../src/gameplay/Player.ts:115).

La velocidad del jugador vive **en el objeto `Player`** (no en el cuerpo):
`readonly velocity: Vec3`, `grounded: boolean` — los controllers
(`FootstepController`) la leen de ahí.

---

## Grupos de colisión y `userData.kind`

### Los grupos

[src/config.ts](../src/config.ts:126):

```ts
export const GROUPS = { WORLD: 0x0001, PLAYER: 0x0002, PROP: 0x0004, SENSOR: 0x0008 } as const;
export const ALL_GROUPS = 0xffff;
export const interactionGroups = (membership: number, filter: number): number =>
  (((membership & 0xffff) << 16) | (filter & 0xffff)) >>> 0;
```

- Cada bit de un grupo es un *canal*: un collider pertenece a los canales de
  su `membership` y solo colisiona con los de su `filter`.
- [`defaultGroupForKind()`](../src/systems/PhysicsWorld.ts:14) asigna el grupo
  por `userData.kind` si `BodyDesc.groups` no lo sobreescribe:
  `player`→`PLAYER`, `prop`→`PROP`, `sensor`→`SENSOR`,
  `world`/`door`/demás→`WORLD`.
- En [`createBody()`](../src/systems/PhysicsWorld.ts:81) **todos** los colliders
  se crean con `filter = ALL_GROUPS`
  (`interactionGroups(membership, ALL_GROUPS)`).

**Estado real (importante):** como el filtro es `ALL_GROUPS` para todos,
hoy **todo colisiona con todo**; los grupos de *membership* funcionan como
metadata preparada (viaja con `userData` y en los resultados de raycast) que
permitirá afinar la colisión sin tocar el código de las entidades. Las
exclusiones reales se hacen a nivel de **consulta**:

| Consulta | Exclusiones | Fuente |
|---|---|---|
| `raycast()` | `EXCLUDE_SENSORS` (los sensores son transparentes a los rayos) + `excludeBody` opcional (el cuerpo del jugador) | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:116) |
| `moveCharacter()` | `EXCLUDE_SENSORS` (el personaje atraviesa sensores/puertas-sensor) | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:140) |
| `queryOverlaps()` | `EXCLUDE_SENSORS` (un sensor pregunta contra el mundo, no contra otros sensores) | [PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:232) |

### `userData.kind`: quién es quién

[`BodyUserData`](../src/types/contracts.ts:66) es la etiqueta que cada entidad
pone en su cuerpo y que **se propaga a los resultados**
([`RayHit.userData`](../src/types/contracts.ts:78)); es lo que la lógica de
gameplay lee para decidir:

| `kind` | Lo crea | Grupo | Efectos |
|---|---|---|---|
| `world` | [`StaticBox`](../src/gameplay/StaticBox.ts:15) (geometría del nivel), base del botón | `WORLD` | Sólido; si `portalable` es `true`, admite portales (ver [niveles.md](niveles.md), `surfaceId`). |
| `player` | `Player` | `PLAYER` | Kinemático; el sensor de botón lo cuenta como "presión". |
| `prop` | `Prop` | `PROP` | Dinámico; agarrable; cuenta como "presión" del botón. |
| `sensor` | `ExitZone`, sensor del botón | `SENSOR` | **Invisible a raycasts, `moveCharacter` y `queryOverlaps`**; solo se detecta por overlap desde otro cuerpo (el overlap lo hace el *dueño* del sensor con `queryOverlaps`). |
| `door` | `Door` | `WORLD` | Kinemática animada; sólida para el jugador. |

> **Invariante:** el raycast de la portal gun y el de interacción **excluyen**
> el cuerpo del jugador (`excludeBody`) y todos los raycasts/overlaps **excluyen
> sensores** (`EXCLUDE_SENSORS`). Quitar cualquiera de las dos exclusiones
> rompe colocar portales "desde dentro" o apretar botones con el cubo.

---

## Mecanismo botón → puerta (diagrama E1)

La comunicación entre ambos va **solo por el bus de eventos**
([ADR-006](adr/ADR-006-eventos.md)): la puerta no conoce al botón, el botón no
conoce a la puerta; solo comparten el `id` del botón vía `DoorDef.opensOn`
(validado en [niveles.md](niveles.md)).

### Botón

[Button](../src/gameplay/Button.ts:13) (extiende `Mechanism`) tiene **dos
cuerpos**:

| Cuerpo | Forma | `kind` | Rol |
|---|---|---|---|
| Base | caja 1.0 × 0.1 × 1.0 m, fija | `world` | Sólida (el cubo puede descansar sobre ella). |
| Sensor | caja 0.8 × 0.3 × 0.8 m a `y + 0.2`, `sensor: true` | `sensor` | Zona de detección (el cubo o el jugador "sientan" sobre él). |

[`Button.update()`](../src/gameplay/Button.ts:55) (cada paso, fase
`entity.update`): `queryOverlaps(sensorBody)` → si hay algún cuerpo con
`kind === 'prop'` o `'player'` **y** no estaba presionado →
[`activate()`](../src/gameplay/Button.ts:65) (placa verde y baja 0.05 m,
emite `button:pressed { id }`); al desaparecer el overlap →
[`deactivate()`](../src/gameplay/Button.ts:72) (placa roja y sube, emite
`button:released { id }`). `dispose()` elimina también el cuerpo del sensor
([Button.dispose()](../src/gameplay/Button.ts:79)).

### Puerta

[Door](../src/gameplay/Door.ts:7) (extiende `Mechanism`) es una caja
**kinemática** (`kind: 'door'`, grupo `WORLD`) que **se suscribe al bus en el
constructor** ([Door.ts](../src/gameplay/Door.ts:42)):

- [`preStep(dt)`](../src/gameplay/Door.ts:48) (cada paso, fase `preStep`):
  `openAmount` avanza/retrocede a `1/0.5 = 2/s` (abre/cierra en 0.5 s) y
  `moveKinematic` sube la puerta desde `position` hasta
  `position + size[1]` (sube en línea recta; el "marco" lo pone el diseño del
  nivel).
- [`onButton(id, pressed)`](../src/gameplay/Door.ts:79): ignora ids no
  declarados en `opensOn`; mantiene un `Set` `active` de botones presionados;
  abre según el modo: `any` → `active.size > 0`; `all` →
  `active.size === opensOn.length` (default `all` si `mode` omitido).
- [`setOpen(open)`](../src/gameplay/Door.ts:99): emite `door:changed
{ id, open }` **solo si cambió el estado** (no por cada paso).
- [`dispose()`](../src/gameplay/Door.ts:71): invoca los *unsubscribe*
  guardados en `unsubs` (invariante del bus; ver
  [bus-de-eventos.md](bus-de-eventos.md)).

### Diagrama E1 — Mecanismo botón→puerta por eventos

```mermaid
sequenceDiagram
    autonumber
    participant Obj as prop / player
    participant Q as queryOverlaps(sensor)
    participant B as Button.update()
    participant Bus as EventBus
    participant D as Door.onButton()
    participant A as AudioSystem

    Note over Obj,Q: el cuerpo entra/sale de la zona sensor (0.8x0.3x0.8 m a y+0.2)
    B->>Q: queryOverlaps(sensorBody) — excluye sensores
    Q-->>B: cuerpos con userData.kind
    alt overlap con prop o player Y no estaba presionado
        B->>Bus: emit button:pressed {id}
        Bus->>D: button:pressed
        D->>D: active.add(id) — open = any? size>0 : size==len(opensOn)
        opt estado abierto cambió
            D->>Bus: emit door:changed {id, open}
        end
        Bus->>A: door:changed — sonido de puerta
    else sin overlap Y estaba presionado
        B->>Bus: emit button:released {id}
        Bus->>D: button:released
        D->>D: active.delete(id) — reevalúa modo any/all
        opt estado cerrado cambió
            D->>Bus: emit door:changed {id, open}
        end
    end
    Note over D: preStep(dt): moveKinematic — sube/baja en 0.5 s
```

*Fuentes: [src/gameplay/Button.ts](../src/gameplay/Button.ts:55),
[src/gameplay/Door.ts](../src/gameplay/Door.ts:79),
[src/systems/PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:213),
[src/types/contracts.ts](../src/types/contracts.ts:9).*

---

## Agarre de props (diagrama E2)

### `Prop` (el cubo)

[Prop](../src/gameplay/Prop.ts:8) (`IProp`, `canCross = true`): caja
dinámica 0.6 m, `friction 0.6`, `ccd: true` (contra túneles al ser
lanzado), `kind: 'prop'`, grupo `PROP`.

- [`grab(by)`](../src/gameplay/Prop.ts:88): `held = true`,
  `setGravityScale(body, 0)` (flota mientras se sostiene), emite
  `prop:grabbed { id }`.
- [`release()`](../src/gameplay/Prop.ts:96): `held = false`,
  `setGravityScale(body, 1)`, **límite de velocidad** a 10 m/s
  (`RELEASE_SPEED_LIMIT`, [Prop.ts](../src/gameplay/Prop.ts:6)) y emite
  `prop:released { id }` — evita lanzarlo a 50 m/s tras un arrastre rápido.
- **Impacto sin eventos de contacto**: la fachada no expone colisiones
  discretas; `update()` mide la **desaceleración** del paso (Δ|v| ≥
  `minDelta 1.8`, con `cooldown 0.09 s` y saturación en `maxDelta 9`) y emite
  `prop:impact { id, strength }` — [Prop.update()](../src/gameplay/Prop.ts:43).
  Por eso [`onTeleport()`](../src/gameplay/Prop.ts:76) y `grab` resincronizan
  `prevVel` (o el cruce de portal dispararía un impacto fantasma).

### `PropHolder` (el controller del agarre)

[PropHolder](../src/gameplay/PropHolder.ts:25) (`Controller`, vive en el
nivel; se crea en [main.ts](../src/main.ts:47)). Constantes:
[`INTERACT_RANGE = 2.5`](../src/config.ts:14),
[`HOLD_DISTANCE = 1.5`](../src/config.ts:15),
`FOLLOW_STIFFNESS = 15`, `MAX_HOLD_SPEED = 20`, `STUCK_DISTANCE = 3`
([PropHolder.ts](../src/gameplay/PropHolder.ts:13)).

[`update(dt)`](../src/gameplay/PropHolder.ts:47):

1. **`interact` (tecla `E`)** — edge `wasPressed`:
   - si ya hay cubo agarrado → `releaseHeld()`;
   - si no → [`raycastProp()`](../src/gameplay/PropHolder.ts:121): ray desde
     el ojo, `INTERACT_RANGE`, `excludeBody = player.body`; si el hit es
     `kind === 'prop'` y no está `held` → `prop.grab(player)`.
2. **Seguimiento** (si hay `held`): punto objetivo =
   `ojo + lookDir · HOLD_DISTANCE`; `v = (objetivo − pos) · 15` limitado a
   `20 m/s`; `setVelocity(v, angular 0)`. Si la distancia supera
   `STUCK_DISTANCE` (el cubo se atascó contra una pared) →
   `releaseHeld()` automático.
3. **`canGrab`** (getter): ¿hay un prop a la vista dentro del rango? —
   para un HUD futuro de "punto de interacción".
4. [`dispose()`](../src/gameplay/PropHolder.ts:108): `releaseHeld()` (el cubo
   no queda flotando al cambiar de nivel).

### Diagrama E2 — Agarre y liberación de prop

```mermaid
stateDiagram-v2
    [*] --> Libre
    Libre --> Agarrado: E y raycast (2.5 m) con kind = prop
    Agarrado --> Agarrado: seguimiento v = d x 15 (max 20 m/s)
    Agarrado --> Libre: E (interact)
    Agarrado --> Libre: atascado (d > 3 m) — auto-release
    Agarrado --> [*]: dispose del nivel — releaseHeld
    note right of Agarrado
        gravity = 0
        prop:grabbed
    end note
    note left of Libre
        release: gravity = 1
        velocidad limitada a 10 m/s
        prop:released
    end note
```

*Fuentes: [src/gameplay/PropHolder.ts](../src/gameplay/PropHolder.ts:47),
[src/gameplay/Prop.ts](../src/gameplay/Prop.ts:88).*

---

## Portal gun (diagrama E3)

[PortalGun](../src/gameplay/PortalGun.ts:24) (`Controller`, se crea en
[main.ts](../src/main.ts:45)):

- [`update(dt)`](../src/gameplay/PortalGun.ts:41): actualiza el viewmodel y
  **solo con pointer lock** (`input.isLocked`) consume `wasPressed`:
  `firePrimary` (clic izq) → `'blue'`, `fireSecondary` (clic der) →
  `'orange'`. Sin lock, los clics son para la UI (p. ej. `lockPointer` al
  hacer click en el canvas, [main.ts](../src/main.ts:64)).
- [`fire(color)`](../src/gameplay/PortalGun.ts:51):
  1. `viewmodel.fire(color)` — retroceso/flash/tinte **aunque no se coloque**
     (siempre hubo disparo).
  2. Raycast desde el ojo, `RAY_MAX_DIST = 100` m, `excludeBody = player.body`
     (y `EXCLUDE_SENSORS` global) — ver [invariantes](#puntos-fr%C3%A1giles-e-invariantes).
  3. `portals.place(color, hit, dir)` — la validación y la mecánica completa
     (portalable, normal a eje, `fitPortalOnFace`, anti-solape, huecos) están
     en [portales.md](portales.md), flujo P1.
  4. Emite `gun:fired { color, placed }` **siempre** (el sonido del láser va
     con el disparo, no con el éxito) y devuelve `placed`.
- **Viewmodel** ([PortalGunViewmodel](../src/gameplay/portalGunViewmodel.ts:26)):
  grupo hijo de la cámara (se mueve con la vista), capa `LAYER_VIEWMODEL`
  (la cámara principal sí lo ve; las cámaras de portal **no**), retroceso
  `recoilKick 0.08` con recuperación `12/s`, flash de luz y tinte de anillos
  por color (`PORTAL_COLORS`, [config.ts](../src/config.ts:52)); modelo
  procedural en [src/gameplay/models/portalGunModel.ts](../src/gameplay/models/portalGunModel.ts).

### Diagrama E3 — Disparo de la portal gun

```mermaid
flowchart TD
    A["clic izq (firePrimary) o der (fireSecondary)"] --> B{"input.isLocked?"}
    B -->|no| Z["se ignora — el clic es de la UI"]
    B -->|si| C["viewmodel.fire(color): retroceso, flash, tinte"]
    C --> D["raycast desde el ojo, 100 m<br>excludeBody = jugador"]
    D --> E{"hit?"}
    E -->|no| F["emit gun:fired {color, placed: false}"]
    E -->|si| G["portals.place(color, hit, viewDir)"]
    G --> H{"¿superficie válida?<br>(portalable, eje, anti-solape)"}
    H -->|si| I["emit gun:fired {color, placed: true}"]
    H -->|no| F
```

*Fuentes: [src/gameplay/PortalGun.ts](../src/gameplay/PortalGun.ts:51),
[src/systems/PhysicsWorld.ts](../src/systems/PhysicsWorld.ts:102),
[src/systems/PortalSystem.ts](../src/systems/PortalSystem.ts:75).*

---

## Entrada (`InputManager`)

[InputManager](../src/systems/InputManager.ts:32) (`IInput`) traduce eventos
del DOM a **acciones** ([`Action`](../src/types/contracts.ts:53)). El flujo
completo (diagrama F3) vive en [bucle-principal.md](bucle-principal.md);
aquí, lo que importa para el gameplay:

### Mapa de acciones

| Tecla / botón | Acción | Consumo |
|---|---|---|
| `W`/`↑`, `S`/`↓`, `A`/`←`, `D`/`→` | `forward`/`back`/`left`/`right` | `Player.preStep` (vía `getMoveAxis`) |
| `Space` | `jump` | `Player.preStep` (edge `wasPressed`) |
| `E` | `interact` | `PropHolder.update` (edge) |
| Clic izq (0) | `firePrimary` (azul) | `PortalGun.update` (edge) |
| Clic der (2) | `fireSecondary` (naranja) | `PortalGun.update` (edge) |
| (al liberar el pointer lock) | `pause` | **aún sin consumir** (ver más abajo) |

Mapas: [`KEY_MAP`](../src/systems/InputManager.ts:12) y
[`MOUSE_MAP`](../src/systems/InputManager.ts:25).

### `down` vs `pressed`

- **`down`** (estado): `keydown`/`mousedown` añaden, `keyup`/`mouseup`
  quitan. Lo leen las acciones *continuas* (`getMoveAxis`, `isDown`).
- **`pressed`** (edge): se añade en el evento (`keydown` sin `repeat`;
  `mousedown` **solo con lock**) y se limpia al final de cada paso fijo con
  [`endStep()`](../src/systems/InputManager.ts:83). Un edge es visible para
  **todos** los consumidores de ese paso y muere ahí.
- **Look**: `mousemove` (solo con lock) acumula `movementX/Y`; se consume
  *por frame* (no por paso) con `consumeLook()` en `Player.syncMesh`.
- **Hygiene**: `blur` limpia los `down` de teclado (no quedan teclas
  "pegadas" si la ventana pierde foco); `contextmenu` se bloquea en el canvas
  (el clic der es portal, no menú); [`onPointerLockChange()`](../src/systems/InputManager.ts:138)
  al **liberar** el lock: `pressed.add('pause')`, `down.clear()`, look a cero.

> **Nota de estado:** `pause` se emite pero **nadie lo consume todavía**:
> [`Game.paused`](../src/core/Game.ts:33) existe como flag público, pero
> `main.ts` no lo settea (la UI de pausa es criterio pendiente; el flujo del
> bucle pausado está documentado en [bucle-principal.md](bucle-principal.md),
> F1). El estado provisional del HUD vive en
> [guia-desarrollo.md](guia-desarrollo.md) (D5).

### Llamada a `lockPointer`

`lockPointer()` pide el pointer lock al canvas; en la app lo invoca el click
en el canvas ([main.ts](../src/main.ts:64)), que también despierta el
`AudioContext` (`audio.unlock()`).

---

## Controllers de locomoción y audio

Los `Controller` del nivel son la capa "glue" que convierte **estado** en
**efectos** (audio) sin tocar las entidades — el patrón que evita meter el
bus en `Player`:

- [`FootstepController`](../src/gameplay/FootstepController.ts:24):
  [update(dt)](../src/gameplay/FootstepController.ts:36) deriva todo de
  `player.velocity`/`player.grounded`:
  - **Paso**: acumulador con cadencia `FOOTSTEP_INTERVAL = 0.45 s` mientras
    camina en el suelo (`≥ 0.5 m/s` horizontales).
  - **Salto**: transición suelo→aire con `v.y > 0`.
  - **Aterrizaje**: transición aire→suelo; guarda la mayor velocidad de
    caída en el vuelo y solo suena si `≥ LAND_MIN_FALL_SPEED = 2 m/s`
    (bajar un escalón no "golpea"); el volumen escala con la fuerza.
- [`AudioSystem`](../src/systems/AudioSystem.ts) (sistemas, no gameplay):
  escucha el bus ([subscribe()](../src/systems/AudioSystem.ts:159)) —
  `gun:fired`→láser, `prop:grabbed`→loop de contención, `prop:released`→
  stop+clack, `prop:impact(strength)`→golpe, `door:changed(open)`→puerta —
  y expone `playFootstep/playJump/playLand` para `FootstepController`. Los
  assets son CC0 (Kenney) en `public/audio/` (política de assets en
  [README.md](../README.md)).

---

## API pública de las clases

### [`Player`](../src/gameplay/Player.ts:17) (`IPlayer`)

| Miembro | Firma | Nota |
|---|---|---|
| constructor | `(deps: { physics, renderer, input }, feetPosition: Vec3, yaw = 0)` | Cápsula kinemática; id fijo `'player'`. |
| `velocity` / `grounded` | `readonly Vec3` / `boolean` | Estado que leen los controllers. |
| `yaw` / `pitch` | `number` | Orientación en primera persona (no la lleva la física). |
| `eyePosition` | `Vec3` (getter) | Centro del cuerpo + 0.7 m. |
| `look(dx, dy)` / `lookDirection()` | `void` / `Vec3` | Acumula look (sensibilidad 0.0022, pitch ±1.553). |
| `preStep(dt)` | `void` | velocity → `moveCharacter` → tope (ver arriba). |
| `onTeleport(T)` | `void` | Transforma velocidad y mira; `grounded = false` (ver [portales.md](portales.md)). |
| `syncMesh(alpha)` | `void` | Copia pose interpolada a la cámara (y al avatar). |

### [`Prop`](../src/gameplay/Prop.ts:8) (`IProp`)

| Miembro | Firma |
|---|---|
| constructor | `(deps, bus, id, position)` — cubo 0.6 m dinámico, `ccd`. |
| `held` | `boolean` |
| `grab(by: IPlayer)` / `release()` | `void` — gravedad 0/1 + eventos. |
| `onTeleport(T)` | `void` — resincroniza `prevVel` + cooldown. |

### [`PropHolder`](../src/gameplay/PropHolder.ts:25) (`Controller`)

| Miembro | Firma | Nota |
|---|---|---|
| constructor | `(deps: { physics, input, player, bus, getEntity })` | `getEntity` inyectado (no conoce `Level`). |
| `canGrab` | `boolean` (getter) | ¿Prop a la vista en 2.5 m? |
| `update(dt)` / `dispose()` | `void` | Agarre/seguimiento/liberación; `dispose` suelta. |

### [`PortalGun`](../src/gameplay/PortalGun.ts:24) (`Controller`)

| Miembro | Firma | Nota |
|---|---|---|
| constructor | `(deps: { physics, input, portals, player, renderer, bus? })` | Crea el viewmodel (hijo de cámara). |
| `fire(color)` | `boolean` | Ray 100 m → `portals.place`; emite `gun:fired` siempre. |
| `update(dt)` / `dispose()` | `void` | Solo con lock; `dispose` limpia el viewmodel. |

### [`Button`](../src/gameplay/Button.ts:13) / [`Door`](../src/gameplay/Door.ts:7)

| Miembro | `Button` | `Door` |
|---|---|---|
| constructor | `(deps, def: ButtonDef)` — base + sensor | `(def: DoorDef, deps)` — caja kinemática + suscripción al bus |
| estado | `pressed` | `open`, `openAmount` |
| `activate()` / `deactivate()` | emite `button:pressed/released` | abre/cierra (lo llama `onButton`) |
| `preStep(dt)` | — | animación 0.5 s (`moveKinematic`) |
| `update(dt)` | overlap → `activate/deactivate` | — |
| `dispose()` | también quita el cuerpo del sensor | invoca los *unsubscribe* y super |

### [`InputManager`](../src/systems/InputManager.ts:32) (`IInput`)

| Miembro | Firma |
|---|---|
| `isDown(a)` / `wasPressed(a)` | `boolean` — estado / edge (mueren en `endStep`). |
| `getMoveAxis()` | `{ x, y }` — diagonales normalizadas. |
| `consumeLook()` | `{ dx, dy }` — acumulado por frame. |
| `isLocked` | `boolean` — `pointerLockElement === canvas`. |
| `lockPointer()` / `endStep()` / `dispose()` | `void` |

### [`PhysicsWorld`](../src/systems/PhysicsWorld.ts:29) (`IPhysicsWorld`) — subset relevante

| Miembro | Firma | Nota |
|---|---|---|
| `create()` | `static Promise<PhysicsWorld>` | Inicializa el WASM (`rapier3d-compat`). |
| `createBody(desc)` / `removeBody(body)` | `PhysicsBody` / `void` | Grupos por `userData.kind` (ver arriba). |
| `raycast(origin, dir, maxDist, opts?)` | `RayHit \| null` | `EXCLUDE_SENSORS` + `excludeBody?`. |
| `moveCharacter(body, desired, dt)` | `{ movement, grounded }` | El controlador kinemático (único). |
| `queryOverlaps(sensor)` | `PhysicsBody[]` | `EXCLUDE_SENSORS`; deduplica por body. |
| `getPose/setPose/getVelocity/setVelocity/setGravityScale` | — | Accesos al estado. |

---

## Tests del módulo

- Jugador y controlador: [tests/gameplay/Player.test.ts](../tests/gameplay/Player.test.ts),
  [tests/systems/PhysicsWorldCharacter.test.ts](../tests/systems/PhysicsWorldCharacter.test.ts)
  (autostep/snap/pendientes), [tests/systems/PhysicsWorld.test.ts](../tests/systems/PhysicsWorld.test.ts).
- Cruce del jugador con Rapier real: [tests/systems/PlayerCrossing.test.ts](../tests/systems/PlayerCrossing.test.ts).
- Overlaps (sensores): [tests/systems/PhysicsWorldOverlaps.test.ts](../tests/systems/PhysicsWorldOverlaps.test.ts).
- Mecanismos: [tests/gameplay/Button.test.ts](../tests/gameplay/Button.test.ts),
  [tests/gameplay/Door.test.ts](../tests/gameplay/Door.test.ts),
  [tests/gameplay/Prop.test.ts](../tests/gameplay/Prop.test.ts),
  integración botón→puerta con Rapier real:
  [tests/levels/MechanismIntegration.test.ts](../tests/levels/MechanismIntegration.test.ts) (`T31`).
- Agarre y gun: [tests/gameplay/PropHolder.test.ts](../tests/gameplay/PropHolder.test.ts),
  [tests/gameplay/PortalGun.test.ts](../tests/gameplay/PortalGun.test.ts).
- Entrada: [tests/systems/InputManager.test.ts](../tests/systems/InputManager.test.ts).

Convenciones (fakes de física inyectados por constructor, `DT = 1/60`, tags
de tarea en `describe`) se documentan en [guia-desarrollo.md](guia-desarrollo.md).

---

## Puntos frágiles e invariantes

1. **Exclusiones de consulta**: el raycast de gun/interacción excluye el
   cuerpo del jugador (`excludeBody`) y **todas** las consultas excluyen
   sensores (`EXCLUDE_SENSORS`). Cambiarlo rompe colocar portales "desde
   dentro", apretar botones con el cubo o caminar a través de la zona de
   salida.
2. **Un solo `KinematicCharacterController`** por `PhysicsWorld` (lo usa el
   jugador). Múltiples jugadores requieren extender la fachada y
   documentarlo.
3. **El jugador no rota por física**: la orientación la manejan `yaw`/`pitch`
   (`onTeleport` los reconstruye al cruzar). Ponerle rotación kinemática
   contradice a la cámara.
4. **Velocidad del jugador vive en `Player`**, no en el cuerpo: los
   controllers leen `player.velocity`; escribir velocidad en el body sin
   actualizar `Player` desincroniza pasos/saltos.
5. **El botón tiene dos cuerpos** (base + sensor): `dispose` debe eliminar el
   sensor ([Button.dispose()](../src/gameplay/Button.ts:79)) o quedan cuerpos
   fantasma entre niveles.
6. **Puerta: solo bus, sin referencias**: si se añade un listener nuevo,
   conservar el *unsubscribe* para `dispose` (patrón de `unsubs`); y la
   lógica `all`/`any` debe seguir evaluándose contra el `Set` `active`
   (no contra `opensOn`).
7. **Impacto por desaceleración**: no hay eventos de contacto en la fachada;
   `grab`, `release` y `onTeleport` resincronizan `prevVel` y aplican
   cooldown, o suenan impactos fantasma.
8. **Agarre**: `grab` apaga gravedad y `release` la restaura **con** límite de
   10 m/s; `PropHolder.dispose` debe soltar el cubo (o queda flotando). El
   auto-release a 3 m es la única red contra un cubo atascado.
9. **`pressed` muere en `endStep`**: leer `wasPressed` fuera de los
   `update` del nivel "roba" el edge (p. ej. un HUD que chequea `interact`
   cada frame consumirá el clic antes que `PropHolder`).
10. **Ratón solo con lock**: los clics sin pointer lock son para la UI; la
    gun y el `mousemove` están condicionados a `isLocked`. El lock se pide
    con click en el canvas (que además despierta el audio).
11. **`pause` emitido, sin consumir**: `Game.paused` existe pero nadie lo
    settea; una UI de pausa deberá consumir `wasPressed('pause')` y settear
    el flag (el bucle ya sabe pausar).
12. **Grupos de colisión = metadata hoy**: con `filter = ALL_GROUPS` todo
    colisiona con todo; no asumir que añadir un `GROUPS.X` nuevo aísla
    colisiones sin pasar también un `filter` acotado en `createBody`.
