# Arquitectura

**Objetivo.** Explica cómo está organizado `Portal_Web_2026-II`: stack
tecnológico real, capas, grafo de dependencias entre carpetas, mapa de
módulos, contratos de interfaces y su *por qué*, configuración centralizada,
jerarquía de clases, núcleo transversal, API pública de las clases, decisiones
de diseño (ADR) y el estado actual de las fases. Es la entrada a la
documentación técnica de referencia.

Relacionado: [despliegue.md](despliegue.md) (CI/CD y GitHub Pages),
[guia-desarrollo.md](guia-desarrollo.md) (flujo de trabajo),
[portales.md](portales.md) (el módulo de portales), [glossario.md](glossario.md)
(términos).

---

## Stack (estado real)

| Función | Herramienta | Nota |
|---|---|---|
| Render 3D | **Three.js** (`three` ^0.187) | Encapsulado en la fachada `Renderer`. |
| Física | **Rapier** (`@dimforge/rapier3d-compat` ^0.21) | WASM embebido en JS, un solo hilo. La variante `compat` es exigida por las restricciones de GitHub Pages (sin cabeceras COOP/COEP) — ver [despliegue.md](despliegue.md). |
| Lenguaje | **TypeScript estricto** | [`strict: true`](../tsconfig.json) en [tsconfig.json](../tsconfig.json); el build ejecuta `tsc --noEmit` primero. El plan inicial decía "sin TypeScript"; la decisión cambió (ver [ADR-001](adr/ADR-001-typescript.md)). |
| Build | **Vite** ^8 | Salida estática en `dist/`; `base` controlada por la variable de entorno `BASE_PATH` ([vite.config.ts](../vite.config.ts)). |
| Controles FPS | **Pointer Lock API** | Nativa, sin librerías; en [src/systems/InputManager.ts](../src/systems/InputManager.ts). |
| Niveles | **JSON propio** (`LevelData`) | Validado al cargar ([src/levels/levelSchema.ts](../src/levels/levelSchema.ts)). Sin glTF todavía (ver [ADR-003](adr/ADR-003-niveles-json.md)). |
| Audio | **Web Audio API** | [src/systems/AudioSystem.ts](../src/systems/AudioSystem.ts) con assets CC0 (Kenney). |
| Tests | **Vitest** ^5 | `tests/` refleja `src/`: unitarios puros de matemática + integración con Rapier real (WASM) + fakes de render. |

---

## Arquitectura en capas

El proyecto se organiza en cuatro capas de **responsabilidad**. Cada capa solo
depende de la que está debajo; el acoplamiento entre capas se hace mediante
**interfaces** ([src/types/contracts.ts](../src/types/contracts.ts)) y
**inyección de dependencias por constructor**, de modo que `gameplay` no importa
`systems`: recibe las fachadas (`IPhysicsWorld`, `IRenderer`, `IEventBus`,
`IInput`) ya instanciadas por su constructor.

```
+-------------------------------------------------------------------+
| GAMEPLAY   Player | Prop | Mecanismos | Portal gun | Pasos         |
|              (src/gameplay/)                                       |
+-------------------------------------------------------------------+
                              |
                              v
+-------------------------------------------------------------------+
| SISTEMAS   Entrada | Física (Rapier) | Render (Three.js) |          |
|            Portales | Audio          (src/systems/)           |
+-------------------------------------------------------------------+
                              |
                              v
+-------------------------------------------------------------------+
| NÚCLEO     Game loop | Escenas | Bus de eventos | Assets            |
|              (src/core/)                                             |
+-------------------------------------------------------------------+
                              |
                              v
+-------------------------------------------------------------------+
| DATOS        Niveles (JSON) | Texturas | Modelos | Audio             |
|              (src/levels/data/, public/)                            |
+-------------------------------------------------------------------+
```

**Diagrama G1 — Capas y dependencias.** El grafo real de *imports* entre
carpetas —que marca la excepción `levels→gameplay` y la dependencia
`systems/PortalSystem→math`— sigue en la sección *Grafo de dependencias real
entre carpetas*.

```mermaid
graph TD
    subgraph GAMEPLAY["GAMEPLAY — src/gameplay/"]
        g1[Player]
        g2[Prop / PropHolder]
        g3[Button / Door]
        g4[PortalGun]
        g5[ExitZone / StaticBox]
        g6[FootstepController]
    end
    subgraph SISTEMAS["SISTEMAS — src/systems/"]
        s1[InputManager]
        s2[PhysicsWorld]
        s3[Renderer]
        s4[PortalSystem]
        s5[AudioSystem]
    end
    subgraph NUCLEO["NÚCLEO — src/core/"]
        n1[Game]
        n2[SceneManager]
        n3[EventBus]
        n4[AssetLoader]
    end
    subgraph DATOS["DATOS — src/levels/data/ + public/"]
        d1[niveles JSON]
        d2[texturas / modelos / audio]
    end
    GAMEPLAY -->|interfaces + DI| SISTEMAS
    SISTEMAS -->|interfaces| NUCLEO
    NUCLEO --> DATOS
    s4 -. "emite / escucha" .-> n3
    g3 -. "emite / escucha" .-> n3
    s5 -. "escucha" .-> n3
```

*Fuentes: estructura real de carpetas de
[`src/gameplay/`](../src/gameplay/), [`src/systems/`](../src/systems/),
[`src/core/`](../src/core/), [`src/levels/`](../src/levels/),
[`src/levels/data/`](../src/levels/data/) y [`public/`](../public/), más las
interfaces de [`src/types/contracts.ts`](../src/types/contracts.ts); los
`imports` reales por par de carpetas se detallan abajo.*

### Reglas que mantienen el orden

1. **Dependencias hacia abajo**, nunca al revés.
2. **Comunicación por eventos** para gameplay: un botón emite un evento y la
   puerta lo escucha, sin referencias directas entre entidades. El bus **no** se
   usa para datos por fotograma.
3. **Paso fijo para la física**: la simulación avanza a 60 Hz (acumulador) y el
   render interpola entre pasos. Es clave para que el cruce de portales sea
   estable (ver [src/core/Game.ts](../src/core/Game.ts); la guía detallada del
   bucle se completará en `docs/`).
4. **Portales como sistema aislado**: reutiliza Física y Render, pero ningún otro
   módulo conoce su lógica interna (ver [portales.md](portales.md)).
5. **Niveles como datos**: el JSON define geometría, spawn, props, mecanismos y
   salida. Agregar un nivel no requiere tocar código.
6. **Audio** es un módulo de sistemas que escucha el bus de eventos
   (implementado: `AudioSystem` + `FootstepController`).

---

## Grafo de dependencias real entre carpetas

El diagrama anterior describe las *responsabilidades*. Los *imports reales* entre
carpetas son:

```mermaid
graph TD
    MAIN["src/main.ts (raíz de composición)"]
    GP["src/gameplay/"]
    SY["src/systems/"]
    CO["src/core/"]
    LE["src/levels/"]
    MA["src/math/"]
    TY["src/types/contracts.ts"]
    CF["src/config.ts"]
    DA["DATOS: levels/data/*.json, public/*"]
    LIB["three · @dimforge/rapier3d-compat"]

    MAIN --> GP
    MAIN --> SY
    MAIN --> CO
    MAIN --> LE
    GP --> CF
    GP --> MA
    GP --> TY
    SY --> CF
    SY --> MA
    SY --> TY
    SY --> LIB
    CO --> CF
    CO --> TY
    LE --> TY
    LE -. "excepción: crea entidades concretas" .-> GP
    MA --> TY
    TY -. "solo tipos" .-> LIB
    LE --> DA
```

*Fuentes: `imports` reales de [`src/main.ts`](../src/main.ts),
[`src/core/`](../src/core/), [`src/systems/`](../src/systems/),
[`src/gameplay/`](../src/gameplay/), [`src/levels/`](../src/levels/),
[`src/math/`](../src/math/), [`src/types/contracts.ts`](../src/types/contracts.ts)
y [`src/config.ts`](../src/config.ts); los nodos `three` y
`@dimforge/rapier3d-compat` provienen de [package.json](../package.json).*

Lecturas importantes:

- **Módulos transversales** (los importa cualquier capa):
  `types/contracts.ts` (interfaces y tipos de eventos), `config.ts`
  (constantes: paso fijo, dimensiones de portal, jugador, grupos de colisión,
  audio) y `math/` (matemática pura: `portalMath`, `faceMath`, `vec`).
- **`types/` usa Rapier y Three.js solo como *tipos*** (es la fachada de
  física/render); el resto del código no ve sus tipos.
- **`gameplay` no importa `systems` ni `core`**, y `systems` no importa
  `core`: el acoplamiento es solo por inyección de las interfaces de
  `contracts.ts`.
- **`systems/PortalSystem` depende de `math/`** (`portalMath`, `faceMath`) para
  toda la matemática del cruce: es una dependencia esperada y documentada.

### Excepción documentada: `levels → gameplay`

[src/levels/Level.ts](../src/levels/Level.ts) y
[src/levels/registerAll.ts](../src/levels/registerAll.ts) importan clases
concretas (`StaticBox`, `Player`, `Button`, `Door`, `ExitZone`, `Prop`). Es una
**excepción consciente** a las capas: `levels/` es el puente *datos → objetos*;
recibe `LevelDeps` (sistemas ya instanciados) por constructor y crea las
entidades del nivel desde el JSON. El costo está acotado: para añadir un `type`
de entidad nuevo solo se toca
[src/levels/registerAll.ts](../src/levels/registerAll.ts).

---

## Mapa de módulos

Tabla módulo ↔ archivos ↔ interfaces públicas (en [`src/types/contracts.ts`](../src/types/contracts.ts)):

| Módulo | Archivo(s) | Interfaz pública | Rol |
|---|---|---|---|
| Game loop | [`src/core/Game.ts`](../src/core/Game.ts) | [`IGame`](../src/types/contracts.ts:37) | Paso fijo 60 Hz con acumulador; `alpha` para interpolación |
| Escenas | [`src/core/SceneManager.ts`](../src/core/SceneManager.ts) | [`ISceneManager`](../src/types/contracts.ts:31), [`Scene`](../src/types/contracts.ts:30) | Cambio de escena asíncrono con token de cancelación |
| Bus de eventos | [`src/core/EventBus.ts`](../src/core/EventBus.ts) | [`IEventBus`](../src/types/contracts.ts:21), [`GameEvents`](../src/types/contracts.ts:9) | Pub/sub tipado |
| Assets | [`src/core/AssetLoader.ts`](../src/core/AssetLoader.ts) | [`IAssetLoader`](../src/types/contracts.ts:44) | Texturas/modelos con manifiesto y caché (sin uso hoy) |
| Entrada | [`src/systems/InputManager.ts`](../src/systems/InputManager.ts) | [`IInput`](../src/types/contracts.ts:54), [`Action`](../src/types/contracts.ts:53) | Teclado/ratón, Pointer Lock |
| Física | [`src/systems/PhysicsWorld.ts`](../src/systems/PhysicsWorld.ts) | [`IPhysicsWorld`](../src/types/contracts.ts:79) | Fachada de Rapier + controlador de personaje kinemático |
| Render | [`src/systems/Renderer.ts`](../src/systems/Renderer.ts) | [`IRenderer`](../src/types/contracts.ts:99) | Fachada de Three.js (escena, cámara, render targets) |
| Portales | [`src/systems/PortalSystem.ts`](../src/systems/PortalSystem.ts) | [`IPortalSystem`](../src/types/contracts.ts:139) | Colocación, cruce, vista, huecos, clones |
| Audio | [`src/systems/AudioSystem.ts`](../src/systems/AudioSystem.ts) | — (interno; escucha el bus) | Web Audio: pasos, gun, puerta, sostenimiento, impactos |
| Jugador | [`src/gameplay/Player.ts`](../src/gameplay/Player.ts) | [`IPlayer`](../src/types/contracts.ts:124) | Personaje kinemático en primera persona |
| Prop | [`src/gameplay/Prop.ts`](../src/gameplay/Prop.ts) | [`IProp`](../src/types/contracts.ts:132) | Cubo agarrable con detección de impacto |
| Botón | [`src/gameplay/Button.ts`](../src/gameplay/Button.ts) | — | Sensor de presión → `button:pressed/released` |
| Puerta | [`src/gameplay/Door.ts`](../src/gameplay/Door.ts) | — | Lógica `all`/`any` sobre botones → `door:changed` |
| Salida | [`src/gameplay/ExitZone.ts`](../src/gameplay/ExitZone.ts) | — | Sensor → `level:completed` |
| Geometría estática | [`src/gameplay/StaticBox.ts`](../src/gameplay/StaticBox.ts) | — | Caja fija con `portalable`/`surfaceId` |
| Portal gun | [`src/gameplay/PortalGun.ts`](../src/gameplay/PortalGun.ts) | [`Controller`](../src/types/contracts.ts:164) | Disparo por ray; viewmodel |
| Agarre de props | [`src/gameplay/PropHolder.ts`](../src/gameplay/PropHolder.ts) | [`Controller`](../src/types/contracts.ts:164) | Agarrar/sostener/soltar |
| Pasos | [`src/gameplay/FootstepController.ts`](../src/gameplay/FootstepController.ts) | [`Controller`](../src/types/contracts.ts:164) | Sonido de pisada/salto/terrizaje |
| Nivel | [`src/levels/Level.ts`](../src/levels/Level.ts) | [`ILevel`](../src/types/contracts.ts:165) (+`Scene`) | El nivel como escena; carga y ciclo de vida |
| Validación | [`src/levels/levelSchema.ts`](../src/levels/levelSchema.ts) | — | `validateLevel` sobre el JSON |
| Fábrica | [`src/levels/entityFactory.ts`](../src/levels/entityFactory.ts) + [`registerAll.ts`](../src/levels/registerAll.ts) | [`EntityBuilder`](../src/types/contracts.ts:173) | Registro de builders por `type` |

---

## Contratos y dependencia inyectada

Todo el proyecto se programa contra las interfaces de
[`src/types/contracts.ts`](../src/types/contracts.ts). El *por qué*:

- **Inyección de dependencias por constructor**: `gameplay` no importa
  `systems` en ningún punto — recibe `IPhysicsWorld`, `IRenderer`,
  `IEventBus` e `IInput` ya instanciadas. El único lugar que conoce todas las
  clases concretas es [`src/main.ts`](../src/main.ts) (raíz de composición).
- **Testeabilidad**: los tests inyectan fakes (p. ej.
  [`tests/utils/portalTestFakes.ts`](../tests/utils/portalTestFakes.ts)) y la
  matemática pura (`src/math/`) se prueba sin three.js ni Rapier.
- **Encapsulamiento de Three.js/Rapier**: sus tipos solo aparecen en
  `types/contracts.ts` y en las fachadas `PhysicsWorld`/`Renderer`. Cambiar de
  librería toca un solo módulo.
- **El build es el guardián**: `npm run build` ejecuta `tsc --noEmit` antes de
  compilar; romper un contrato es romper el build.

Nota: [`types/contracts.ts`](../src/types/contracts.ts) es el único archivo que
importa Rapier y three.js *como tipos* de la API pública; el resto del proyecto
solo importa tipos planos (`Vec3`, `Quat`, payloads de eventos, `Entity`, …).

---

## Configuración centralizada

[`src/config.ts`](../src/config.ts) es la única fuente de parámetros de
ajuste. Grupos:

- **Tiempo**: `FIXED_STEP = 1/60` (60 Hz) y `MAX_FRAME_TIME = 0.25` s (anti
  *spiral of death* del acumulador).
- **Portales**: `PORTAL_WIDTH/PORTAL_HEIGHT` (1×2 m), `PORTAL_OFFSET = 0.01`
  (desplazamiento del plano lógico; constante acoplada en 3 lugares — ver
  "Puntos frágiles"), `PORTAL_RECURSION = 2` (recursión de la vista),
  `PORTAL_ZONE_DEPTH`.
- **Jugador**: `PLAYER` (radio 0.3, semialtura 0.6, offset de ojo 0.7,
  velocidades, gravedad, sensibilidad de mirada, `maxPitch`).
- **Agarre**: `INTERACT_RANGE = 2.5` m (raycast de interacción),
  `HOLD_DISTANCE = 1.5` m (punto de sostenimiento delante de la cámara).
- **Capas de render** (three.js Layers): `LAYER_DEFAULT = 0` (escena, todas las
  cámaras), `LAYER_VIEWMODEL = 1` (pistola: solo la cámara principal la ve) y
  `LAYER_AVATAR = 2` (cuerpo del jugador: solo las cámaras de portal lo ven,
  para verte a ti mismo al mirar por un portal).
- **Viewmodel de la gun**: `PORTAL_GUN_*` (offset, retroceso, paleta).
- **Audio**: rutas CC0 (`AUDIO`), volúmenes (`AUDIO_GAIN*`), pitches, cadencia
  de pasos (`FOOTSTEP_INTERVAL`) y umbral de aterrizaje.
- **Grupos de colisión**: `GROUPS = { WORLD: 0x0001, PLAYER: 0x0002,
  PROP: 0x0004, SENSOR: 0x0008 }` y `ALL_GROUPS = 0xffff`.

**Por qué `ALL_GROUPS = 0xffff`:** los filtros de colisión se construyen con
[`interactionGroups(membership, filter)`](../src/config.ts:128), que empaqueta
el *membership* en los 16 bits altos y el *filter* en los 16 bajos (formato de
`CollisionGroups` de Rapier). Cada cuerpo usa su `kind` como membership y
`ALL_GROUPS` como filter, es decir **todo colisiona con todo** por defecto;
las exclusiones (p. ej. que los raycasts no vean sensores) se aplican con el
flag de consulta `EXCLUDE_SENSORS`, no con los grupos. Los cuerpos de
`kind: 'door'` se asignan al grupo `WORLD`
([`defaultGroupForKind`](../src/systems/PhysicsWorld.ts:14)).

---

## Jerarquía de clases de entidades

```mermaid
classDiagram
    class Entity {
        <<interface>>
        +string id
        +string kind
        +bool canCross
        +captureState()
        +preStep(dt)
        +update(dt)
        +syncMesh(alpha)
        +resetInterpolation()
        +onTeleport(T)
        +dispose()
    }
    class BaseEntity {
        <<abstract>>
        +body
        +mesh
        -captureState()
        -syncMesh(alpha)
        -resetInterpolation()
        -dispose()
    }
    class Player {
        +number yaw
        +number pitch
        +Vec3 velocity
        +bool grounded
        +Vec3 eyePosition
        +preStep(dt)
        +syncMesh(alpha)
        +onTeleport(T)
        +look(dx, dy)
        +lookDirection()
    }
    class Prop {
        +bool held
        +update(dt)
        +grab(by)
        +release()
        +onTeleport()
    }
    class Mechanism {
        <<abstract>>
        +activate()*
        +deactivate()*
    }
    class Button {
        +bool pressed
        +update(dt)
    }
    class Door {
        +bool open
        +preStep(dt)
    }
    class ExitZone {
        +bool completed
        +update(dt)
    }
    class StaticBox
    class Controller {
        <<interface>>
        +update(dt)
        +dispose()
    }
    class PortalGun
    class PropHolder
    class FootstepController

    Entity <|.. BaseEntity
    BaseEntity <|-- Player
    BaseEntity <|-- Prop
    BaseEntity <|-- Mechanism
    Mechanism <|-- Button
    Mechanism <|-- Door
    BaseEntity <|-- ExitZone
    BaseEntity <|-- StaticBox
    Controller <|.. PortalGun
    Controller <|.. PropHolder
    Controller <|.. FootstepController
```

*Fuentes: [`src/gameplay/Entity.ts`](../src/gameplay/Entity.ts)
(`Entity`/`BaseEntity`), [`src/gameplay/Player.ts`](../src/gameplay/Player.ts),
[`src/gameplay/Prop.ts`](../src/gameplay/Prop.ts),
[`src/gameplay/Mechanism.ts`](../src/gameplay/Mechanism.ts) +
[`src/gameplay/Button.ts`](../src/gameplay/Button.ts) /
[`src/gameplay/Door.ts`](../src/gameplay/Door.ts),
[`src/gameplay/ExitZone.ts`](../src/gameplay/ExitZone.ts),
[`src/gameplay/StaticBox.ts`](../src/gameplay/StaticBox.ts),
[`src/gameplay/PortalGun.ts`](../src/gameplay/PortalGun.ts),
[`src/gameplay/PropHolder.ts`](../src/gameplay/PropHolder.ts),
[`src/gameplay/FootstepController.ts`](../src/gameplay/FootstepController.ts);
interfaces [`Entity`](../src/types/contracts.ts:110) y
[`Controller`](../src/types/contracts.ts:164).*

- **Entidades** (`Entity`/`BaseEntity`): un cuerpo de física + una malla
  interpolada. [`BaseEntity`](../src/gameplay/Entity.ts:18) concentra el ciclo
  de interpolación (`captureState` → `syncMesh(alpha)`, `resetInterpolation`)
  y la limpieza (`dispose` de cuerpo, malla, geometrías y materiales).
- **Mecanismos** (`Mechanism`): subclase abstracta que añade el bus y los
  métodos `activate`/`deactivate`; `Button` y `Door` solo emiten/escuchan
  eventos (ver [ADR-006](adr/ADR-006-eventos.md)).
- **`canCross`**: `Player` y `Prop` la exponen en `true`; `Level.add` la usa
  para llamar a `portals.track` automáticamente.
- **Controllers** (`Controller`): cosas que corren por frame sin ser entidad
  (gun, holder, pasos); se añaden con `Level.addController` y se destruyen
  antes que las entidades (`Level.dispose`).
- Los eventos que emiten (en paréntesis del diagrama conceptual): `Button` →
  `button:pressed/released`; `Door` → `door:changed`; `ExitZone` →
  `level:completed`; `Prop` → `prop:grabbed/released/impact`.

---

## Responsabilidades por capa

- **Núcleo** (`src/core/`)
  - *Game loop*: la simulación avanza a un paso constante (60 Hz) desacoplado del
    render, que recibe un factor de interpolación para suavizar
    ([src/core/Game.ts](../src/core/Game.ts)).
  - *Escenas / estados*: escenas intercambiables con ciclo de vida claro (entrar,
    actualizar, renderizar, salir) y protección contra cambios concurrentes
    ([src/core/SceneManager.ts](../src/core/SceneManager.ts)). Hoy solo existe la
    escena del nivel.
  - *Bus de eventos*: publicar/suscribir tipado para la comunicación entre
    módulos de gameplay ([src/core/EventBus.ts](../src/core/EventBus.ts)).
  - *Assets*: carga de recursos a partir de un manifiesto, con caché
    ([src/core/AssetLoader.ts](../src/core/AssetLoader.ts)) — hoy los niveles
    usan primitivas; queda pendiente su uso con modelos/texturas.
- **Sistemas** (`src/systems/`)
  - *Render*: fachada de la librería 3D (escena, cámara, redimensionado, dibujo,
    render targets) ([src/systems/Renderer.ts](../src/systems/Renderer.ts)).
  - *Física*: fachada del motor (paso de simulación, creación de cuerpos,
    raycasts, controlador de personaje kinemático)
    ([src/systems/PhysicsWorld.ts](../src/systems/PhysicsWorld.ts)).
  - *Entrada*: estado de teclado y ratón; captura de la cámara con Pointer Lock
    ([src/systems/InputManager.ts](../src/systems/InputManager.ts)).
  - *Portales*: colocación, vista, cruce, huecos en la pared y cuerpo partido
    ([src/systems/PortalSystem.ts](../src/systems/PortalSystem.ts) y compañía) —
    ver [portales.md](portales.md).
  - *Audio*: sonidos (Web Audio) en respuesta a eventos y a controladores
    ([src/systems/AudioSystem.ts](../src/systems/AudioSystem.ts)).
- **Gameplay** (`src/gameplay/`)
  - *Jugador*: personaje en primera persona con movimiento, salto y mirada
    ([src/gameplay/Player.ts](../src/gameplay/Player.ts)); avatar visible cuando
    se mira a uno mismo por un portal
    ([src/gameplay/models/playerModel.ts](../src/gameplay/models/playerModel.ts)).
  - *Props*: objetos agarrables (cubos)
    ([src/gameplay/Prop.ts](../src/gameplay/Prop.ts),
    [src/gameplay/PropHolder.ts](../src/gameplay/PropHolder.ts)).
  - *Mecanismos*: botón y puerta que se comunican por eventos
    ([src/gameplay/Button.ts](../src/gameplay/Button.ts),
    [src/gameplay/Door.ts](../src/gameplay/Door.ts)).
  - *Portal gun*: dispara por ray y coloca portales
    ([src/gameplay/PortalGun.ts](../src/gameplay/PortalGun.ts)), con viewmodel en
    primera persona
    ([src/gameplay/portalGunViewmodel.ts](../src/gameplay/portalGunViewmodel.ts)).
  - *Pasos*: sonidos de pisada, salto y aterrizaje con cadencia
    ([src/gameplay/FootstepController.ts](../src/gameplay/FootstepController.ts)).
- **Niveles** (`src/levels/`)
  - Carga el nivel desde datos (JSON), crea sus entidades (fábrica + registro de
    builders) y libera todo (cuerpos, mallas, listeners) al descargarse
    ([src/levels/Level.ts](../src/levels/Level.ts)).

### Patrones de diseño

| Patrón | Aplicar en | Para qué |
|---|---|---|
| Game loop (paso fijo) | `core/Game` | Física estable a 60 Hz, render interpolado. |
| State | `SceneManager` / escenas | Estados intercambiables con ciclo de vida. |
| Observer (pub/sub) | `EventBus` | Desacopla botón → puerta, salida de nivel → UI. |
| Facade / Adapter | `PhysicsWorld`, `Renderer` | Envuelven las librerías; cambiar de librería toca un solo módulo. |
| Composición sobre herencia | entidades | Cada entidad une un cuerpo de física y una malla; jerarquías poco profundas. |
| Factory + registro | `levels/entityFactory` + `registerAll` | Crea entidades desde datos (`"type": "button"` → botón). |
| Inyección de dependencias | todo el proyecto | Pasar dependencias por constructor. |

**Evitar:** singletons globales, entidades que se referencian entre sí
directamente, lógica de gameplay dentro del render o de la física.

---

## Raíz de composición (`main.ts`)

[src/main.ts](../src/main.ts) es el único lugar que conoce todos los módulos:
instancia todo **en este orden**:

1. `Renderer(canvas)` — necesita el canvas `#game` de `index.html`.
2. `await PhysicsWorld.create()` — carga el WASM de Rapier (es asíncrono).
3. `InputManager` — teclado/ratón + Pointer Lock.
4. `EventBus` y `SceneManager`.
5. `registerAll()` — registro de los builders de entidades (se importa una sola vez).
6. `PortalSystem` — necesita física, bus y renderer.
7. `AudioSystem` + `load()` (no bloquea el arranque; si falla, el juego sigue sin sonido).
8. `Level` con los datos de [src/levels/data/test-room.json](../src/levels/data/test-room.json) → `await scenes.change(level)`.
9. Controllers del jugador: `PortalGun`, `FootstepController`, `PropHolder`.
10. `Game` con los callbacks `update`/`render` → `game.start()`.

**Diagrama G4 — Raíz de composición (orden de instancia de `main()`).**

```mermaid
graph TD
    A[Renderer] --> B[PhysicsWorld]
    B --> C[InputManager]
    C --> D[EventBus + SceneManager]
    D --> E[registerAll]
    E --> F[PortalSystem]
    F --> G[AudioSystem]
    G --> H[Level + scenes.change]
    H --> I[PortalGun]
    I --> J[FootstepController]
    J --> K[PropHolder]
    K --> L[Game.start]
```

**Por qué `main` no debería crecer:** es la *raíz de composición*, no un lugar
para comportamientos. Hoy también contiene elementos provisionales (cubo/botón/
puerta de prueba, tecla `R`, HUD de depuración) que deben migrar al JSON del
nivel y a `src/ui/` — están documentados en
[guia-desarrollo.md](guia-desarrollo.md).

---

## Estructura de carpetas (real)

```
src/
  main.ts        raíz de composición
  config.ts      constantes globales (paso fijo, portal, jugador, grupos, audio)
  core/          game loop, escenas, bus de eventos, assets
  systems/       entrada, física, render, portales, audio
  gameplay/      jugador, props, mecanismos, portal gun, pasos
    models/      modelos procedurales de Three.js (avatar, portal gun)
  levels/        carga y validación de niveles, fábrica de entidades
    data/        niveles como JSON
  math/          matemática pura (portales, caras, vectores)
  types/         contratos (interfaces y tipos de eventos)
  scenes/        (reservada, vacía)
  ui/            (reservada, vacía: futuro HUD/menús)
public/
  audio/         assets CC0 (Kenney)
  models/        (vacía)
  textures/      (vacía)
```

Notas de estado real:

- `scenes/` y `ui/` existen pero están **vacías**: el concepto de "escena" ya
  está cubierto por `SceneManager` + `Level`, y el HUD actual se crea en
  `main.ts` (pendiente migrar a `ui/`).
- El único nivel hoy es [src/levels/data/test-room.json](../src/levels/data/test-room.json).

---

## Definición de MVP

Un nivel jugable, desplegado en GitHub Pages, con:

- Jugador FPS con movimiento, salto y mirada con ratón.
- Portal gun que coloca dos portales enlazados (azul y naranja) en superficies válidas.
- Vista a través de los portales con perspectiva correcta (recursión de 1 a 2 niveles).
- Cruce de portales del jugador **y** de un cubo, conservando el momento.
- Un cubo agarrable, un botón y una puerta (el cubo sobre el botón abre la puerta).
- Una salida de nivel que muestra un mensaje de victoria.
- Mira (crosshair) e indicador del color de cada portal colocado.

**Fuera del MVP original:** audio completo, múltiples niveles, menús elaborados,
efectos avanzados, progreso guardado. (El audio terminó implementándose antes
del cierre del MVP; el resto sigue pendiente — ver estado de fases.)

### Estado de las fases (0–10)

| Fase | Contenido | Estado |
|---|---|---|
| 0 — Preparación del repositorio | Repositorio + licencia, Vite + librerías, carpetas por capas, despliegue en Pages, escena de verificación. | ✅ |
| 1 — Núcleo | Game loop de paso fijo 60 Hz + interpolación, bus de eventos, assets con manifiesto y caché, escenas con ciclo de vida. | ✅ |
| 2 — Sistemas base | Fachada de render, fachada de física, entrada con Pointer Lock, entidad base interpolada. | ✅ |
| 3 — Jugador FPS | Personaje con salto/escalones/rampa, mirada con límite de cabeceo, sala de pruebas. | ✅ |
| 4 — Niveles como datos | Esquema JSON, carga desde datos, geometría por primitivas (glTF pendiente), marca `portalable`, carga/descarga sin fugas. | ✅ |
| 5 — Portales: vista | Colocación + validación, enlazado, cámara virtual, vista a textura, recorte, recursión 2. | ✅ |
| 6 — Portales: cruce y colisión | Detección de cruce, transformación conservando el momento, reorientación del jugador, colisión con la pared (huecos reales), anti-pegado, cuerpo partido. | ✅ |
| 7 — Gun, props y mecanismos | Portal gun (clic izq/der), cubo agarrable, props cruzando, botón + puerta por eventos, salida de nivel. | ✅ |
| 8 — Cierre del MVP | Nivel de prueba ✅, HUD de depuración ✅; **pendiente**: crosshair, pantallas de inicio/pausa, mensaje de victoria (hoy `console.log`), revisión de rendimiento. | ⚠️ casi completa |
| 9 — Versión completa | **Audio ✅** (pasos, gun, puerta, sostenimiento, impactos de cubo); pendiente: varios niveles, más mecanismos, efectos, menú, progreso, optimización. | ⏳ en curso |
| 10 — Calidad y cierre | Tests unitarios ✅ (37 archivos en `tests/`), README ✅; pendiente: pruebas multi-navegador, informe académico. | ⏳ |

> Nota: las fases 5–8 del plan original se consideraron implementadas; aquí se
> documenta el estado *real* de cada criterio de aceptación, de modo que el
> alcance pendiente de la fase 8 (crosshair, pantallas y victoria) quede
> explícito.

### Dependencias entre fases

```mermaid
graph LR
    F1[F1 Núcleo] --> F2[F2 Sistemas base]
    F2 --> F3[F3 Jugador FPS]
    F2 --> F4[F4 Niveles como datos]
    F3 --> F5[F5 Portales: vista]
    F4 --> F5
    F5 --> F6[F6 Portales: cruce y colisión]
    F6 --> F7[F7 Gun, props y mecanismos]
    F7 --> F8[F8 Cierre del MVP]
    F8 --> F9[F9 Versión completa]
    F9 --> F10[F10 Calidad y cierre]
```

*Fuentes: estado real de las fases (tabla *Estado de las fases (0–10)* de esta
sección); cada flecha refleja la dependencia entre criterios de aceptación
implementada (p. ej. el cruce de [`src/systems/PortalSystem.ts`](../src/systems/PortalSystem.ts)
exige un jugador [`src/gameplay/Player.ts`](../src/gameplay/Player.ts) y
geometría portalable de [`src/levels/Level.ts`](../src/levels/Level.ts)).*

Las fases 5 y 6 dependen de tener un nivel con paredes (fase 4) y de un jugador
funcional (fase 3). Los props de la fase 7 dependen del cruce de la fase 6.

---

## Núcleo transversal

### Bus de eventos tipado ([EventBus](../src/core/EventBus.ts))

Pub/sus con el mapa de tipos [`GameEvents`](../src/types/contracts.ts:9).
Detalles y la tabla completa de emisores/receptores en
[bus-de-eventos.md](bus-de-eventos.md).

- **Protección por listener**: `emit` envuelve cada listener en `try/catch` y
  logs el error — un listener defectuoso no tumba al emisor ni a los demás
  listeners.
- **`on` devuelve *unsubscribe***: `Door` y `Level` guardan esas funciones y las
  llaman en `dispose` (evita fugas entre niveles).
- **Regla**: el bus es para *eventos discretos* (se apretó un botón, se cruzó un
  portal), **no** para datos por fotograma (velocidad, posición, pose).

### SceneManager con token de cancelación ([SceneManager](../src/core/SceneManager.ts))

`change(next)` incrementa un *token*, llama a `exit()` de la escena actual y a
`enter()` de la nueva (asíncrona). Si durante el `await` hay otro `change`, el
token ya no coincide y la escena recién entrante se desecha — protección contra
cambios concurrentes (p. ej. doble clic en "cargar nivel"). `update`/`render`
delegan a la escena actual.

### AssetLoader ([AssetLoader](../src/core/AssetLoader.ts))

Manifiesto `{ textures, models }`, carga paralela con `onProgress`, caché por
clave, `model()` que **clona** el objeto (para poder compartir una carga
entre varias instancias sin contaminarla) y `dispose()` completo. **Nota:** hoy
no lo usa nadie (los niveles son primitivas y el audio carga sus clips directo
de `public/`); queda disponible pendiente de uso con modelos/texturas.

### Renderer ([Renderer](../src/systems/Renderer.ts))

Fachada de Three.js. Detalles que no se ven desde la API:

- `localClippingEnabled = true`: necesario para el **cuerpo partido**
  (`clippingPlanes` por material; ver [portales.md](portales.md)).
- Color space sRGB en salida (`SRGBColorSpace`).
- `renderTo(target, camera)`: renderiza a un `WebGLRenderTarget` (lo usan las
  vistas de portal), guardando y restaurando el target previo.
- `clampPixelRatio(dpr, max=2)`: limita `devicePixelRatio` a 2 (rendimiento).
- **Capas de cámara**: la cámara principal ve la escena + el viewmodel de la
  gun, pero **no** el avatar del jugador (primera persona). Las cámaras
  virtuales de portal ven la escena + el avatar, pero **no** el viewmodel.
- La cámara se añade a la escena para que los hijos del viewmodel se recorran
  al renderizar.

### Grupos de colisión y `userData.kind`

- `GROUPS = { WORLD, PLAYER, PROP, SENSOR }` en
  [`src/config.ts`](../src/config.ts); el *membership* de cada cuerpo se deriva
  de su `kind` ([`defaultGroupForKind`](../src/systems/PhysicsWorld.ts:14));
  el *filter* es siempre `ALL_GROUPS` (todo colisiona con todo).
- Los **raycasts** y `queryOverlaps` usan `EXCLUDE_SENSORS`: los sensores
  (botón, exit) no bloquean rayos ni aparecen en raycasts — pero sí en
  `queryOverlaps` (eso es como el botón detecta el cubo).
- Los `userData` (`entityId`, `kind`, `portalable`, `surfaceId`) viajan con el
  cuerpo y llegan al hit del raycast ([`RayHit`](../src/types/contracts.ts:78));
  es el mecanismo por el que el gameplay identifica *qué* tocó un rayo
  (ver [ADR-006](adr/ADR-006-eventos.md)).
- **Un solo `KinematicCharacterController`** por `PhysicsWorld` (lo usa el
  jugador). Limitación de la fachada: no hay soporte para múltiples jugadores.

---

## API pública de las clases principales

Constructor + métodos (no línea a línea; la referencia definitiva es
[`src/types/contracts.ts`](../src/types/contracts.ts)):

| Clase | Constructor | API notable |
|---|---|---|
| [`Game`](../src/core/Game.ts:15) | `new Game({ update, render }, opts?)` | `advance(frameTime)` → `{ steps, alpha }`; `paused`; `start()`; `stop()` |
| [`SceneManager`](../src/core/SceneManager.ts:3) | `new SceneManager()` | `change(next)` (async); `current`; `update(dt)`; `render(alpha)` |
| [`EventBus`](../src/core/EventBus.ts:3) | `new EventBus()` | `on` → *unsubscribe*; `off`; `emit`; `listenerCount`; `clear` |
| [`AssetLoader`](../src/core/AssetLoader.ts:16) | `new AssetLoader(loaders?)` | `load(manifest, onProgress?)`; `texture(key)`; `model(key)` (clona); `has(key)`; `dispose()` |
| [`Renderer`](../src/systems/Renderer.ts:18) | `new Renderer(canvas)` | `scene`; `camera`; `resize(w, h)`; `render()`; `renderTo(target, cam)`; `dispose()` |
| [`PhysicsWorld`](../src/systems/PhysicsWorld.ts:29) | `await PhysicsWorld.create()` | `step`; `createBody(desc)`; `removeBody`; `raycast` (`excludeBody?`); `moveCharacter`; `moveKinematic`; `get/setPose`; `get/setVelocity`; `setGravityScale`; `getBoxBounds`; `queryOverlaps`; `setBodyEnabled`; `isDynamic` |
| [`InputManager`](../src/systems/InputManager.ts:32) | `new InputManager({ target, canvas, doc })` | `isDown`; `wasPressed`; `getMoveAxis`; `consumeLook`; `isLocked`; `lockPointer`; `endStep`; `dispose` |
| [`PortalSystem`](../src/systems/PortalSystem.ts:54) | `new PortalSystem({ physics, bus, renderer })` | `place(color, hit, viewDir)`; `remove`; `get`; `isLinked`; `track/untrack`; `update(dt)`; `renderViews(renderer, camera)`; `dispose()` |
| [`BaseEntity`](../src/gameplay/Entity.ts:18) | `constructor(id, kind, { physics, renderer })` | `captureState`; `syncMesh(alpha)`; `resetInterpolation`; `update(dt)`; `dispose` |
| [`Player`](../src/gameplay/Player.ts:17) | `new Player({ physics, renderer, input }, feetPos, yaw?)` | `preStep(dt)`; `syncMesh(alpha)`; `onTeleport(T)`; `yaw/pitch`; `velocity`; `grounded`; `eyePosition`; `look`; `lookDirection` |
| [`Prop`](../src/gameplay/Prop.ts:8) | `new Prop({ physics, renderer }, bus, id, position)` | `grab(by)`; `release()`; `held`; `onTeleport()` (silencia impacto) |
| [`Button`](../src/gameplay/Button.ts:13) | `new Button({ physics, renderer, bus }, def)` | `update(dt)` (overlaps); `activate/deactivate`; `pressed` |
| [`Door`](../src/gameplay/Door.ts:7) | `new Door(def, { physics, renderer, bus })` | `preStep(dt)` (animación); escucha `button:*`; emite `door:changed` |
| [`ExitZone`](../src/gameplay/ExitZone.ts:6) | `new ExitZone(def, { physics, renderer, bus }, levelId)` | `update(dt)`; `completed` |
| [`StaticBox`](../src/gameplay/StaticBox.ts:5) | `new StaticBox(id, def, { physics, renderer })` | — (caja fija con `portalable`/`surfaceId`) |
| [`PortalGun`](../src/gameplay/PortalGun.ts:24) | `new PortalGun({ physics, input, portals, player, renderer, bus? })` | `update(dt)`; `fire(color)`; `dispose()` |
| [`PropHolder`](../src/gameplay/PropHolder.ts:25) | `new PropHolder({ physics, input, player, bus, getEntity })` | `update(dt)`; `canGrab`; `dispose()` |
| [`FootstepController`](../src/gameplay/FootstepController.ts:24) | `new FootstepController({ player, audio })` | `update(dt)` |
| [`Level`](../src/levels/Level.ts:13) | `new Level({ physics, renderer, bus, input, portals? }, data)` | `enter/exit` (Scene); `load(data)`; `add/remove`; `addController`; `getEntity(id)`; `dispose()` |

---

## Decisiones de diseño (ADR)

Las decisiones de diseño se registran en la carpeta
[`docs/adr/`](adr/README.md) (un archivo por decisión; índice completo en
[adr/README.md](adr/README.md)). Resumen:

| ADR | Decisión | Alternativas descartadas |
|---|---|---|
| [ADR-001](adr/ADR-001-typescript.md) | TypeScript estricto + Vite (cambia el "sin TS" del plan original). | JS plano. |
| [ADR-002](adr/ADR-002-rapier-compat.md) | Rapier `rapier3d-compat` (WASM embebido, 1 hilo). | cannon-es; rapier multihilo (imposible sin COOP/COEP en GitHub Pages). |
| [ADR-003](adr/ADR-003-niveles-json.md) | Niveles como JSON propio validado, sin glTF todavía. | TrenchBroom, Blender→glTF. |
| [ADR-004](adr/ADR-004-paso-fijo.md) | Paso fijo 60 Hz + interpolación en vez de paso variable. | Paso variable (el cruce de portales se vuelve inestable). |
| [ADR-005](adr/ADR-005-portales.md) | Portales: huecos por reconstrucción de colliders + clones con clipping planes + render targets ping-pong con near oblicuo. | Teletransporte instantáneo sin vista; render por framebuffer completo; colisión "a mano" sin colliders reales. |
| [ADR-006](adr/ADR-006-eventos.md) | Eventos tipados para mecanismos; `userData.kind` para consultas de física. | Referencias directas entre entidades. |
| [ADR-007](adr/ADR-007-contratos-di.md) | Contratos en `src/types/contracts.ts` + inyección de dependencias por constructor. | Singletons, imports circulares entre capas. |

---

## Puntos frágiles e invariantes

Reglas que, si se rompen, el sistema se corrompe silenciosamente (candidatas a
la sección "Puntos frágiles" de cada documento del módulo):

1. `PortalClones.update()` debe ejecutarse **tras** `syncMesh` (usa
   `matrixWorld` interpolado) y **antes** de las pasadas de vistas
   ([`Level.render()`](../src/levels/Level.ts:93)).
2. `Entity.captureState()` debe ejecutarse **antes** de `physics.step` de cada
   paso fijo; si falta, la interpolación usa estado duplicado
   ([`Level.update()`](../src/levels/Level.ts:82)).
3. Tras cualquier teletransporte hay que llamar `resetInterpolation()` (y
   `Player.onTeleport`), o la malla se "estira" entre ambos portales.
4. Los colliders de las piezas de `HostWalls` deben conservar `portalable` y
   `surfaceId` de la pared original, o no se podrán colocar portales sobre los
   restos de la pared.
5. `EventBus.on` devuelve *unsubscribe*; `Door` y `Level` lo usan en `dispose` —
   cualquier listener nuevo debe seguir ese patrón (evita fugas entre niveles).
6. El raycast de la portal gun y de interacción **excluye** el cuerpo del
   jugador (`excludeBody`), y el raycast de física **excluye sensores**
   (`EXCLUDE_SENSORS`); cambiar eso rompe colocar portales "desde dentro" o
   apretar botones.
7. `PORTAL_OFFSET` desplaza el plano lógico del portal respecto a la
   superficie; `clipFrame` y `overlapsOtherPortal` lo compensan — es una
   constante acoplada en 3 lugares
   ([`config.ts`](../src/config.ts:5), [`HostWalls`](../src/systems/HostWalls.ts),
   [`portalViews`](../src/systems/portalViews.ts)).
8. Solo hay **un** `KinematicCharacterController` por `PhysicsWorld` (lo usa el
   jugador); si se añaden múltiples jugadores, la fachada debe documentar la
   limitación.
9. El build corre `tsc --noEmit` primero: los contratos de
   [`types/contracts.ts`](../src/types/contracts.ts) son la API pública de cada
   módulo; romperlos es romper el build.
10. El nivel actual (`test-room`) no usa `cube`/`button`/`door` en el JSON:
    existen solo los creados a mano en `main.ts` — el flujo completo de
    "nivel como datos" aún no se ejerce para esos tipos
    (ver [guia-desarrollo.md](guia-desarrollo.md)).
