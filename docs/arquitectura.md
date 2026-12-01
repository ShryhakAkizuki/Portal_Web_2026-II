# Arquitectura

**Objetivo.** Explica cómo está organizado `Portal_Web_2026-II`: stack
tecnológico real, capas, grafo de dependencias entre carpetas,
responsabilidades por capa, patrones de diseño y el estado actual de las fases
de implementación. Es la entrada a la documentación técnica de referencia.

Relacionado: [despliegue.md](despliegue.md) (CI/CD y GitHub Pages),
[guia-desarrollo.md](guia-desarrollo.md) (flujo de trabajo),
[portales.md](portales.md) (el módulo de portales).

---

## Stack (estado real)

| Función | Herramienta | Nota |
|---|---|---|
| Render 3D | **Three.js** (`three` ^0.187) | Encapsulado en la fachada `Renderer`. |
| Física | **Rapier** (`@dimforge/rapier3d-compat` ^0.21) | WASM embebido en JS, un solo hilo. La variante `compat` es exigida por las restricciones de GitHub Pages (sin cabeceras COOP/COEP) — ver [despliegue.md](despliegue.md). |
| Lenguaje | **TypeScript estricto** | [`strict: true`](../tsconfig.json) en [tsconfig.json](../tsconfig.json); el build ejecuta `tsc --noEmit` primero. El plan inicial decía "sin TypeScript"; la decisión cambió (ADR-001 en `adr/`). |
| Build | **Vite** ^8 | Salida estática en `dist/`; `base` controlada por la variable de entorno `BASE_PATH` ([vite.config.ts](../vite.config.ts)). |
| Controles FPS | **Pointer Lock API** | Nativa, sin librerías; en [src/systems/InputManager.ts](../src/systems/InputManager.ts). |
| Niveles | **JSON propio** (`LevelData`) | Validado al cargar ([src/levels/levelSchema.ts](../src/levels/levelSchema.ts)). Sin glTF todavía (ADR-003 en `adr/`). |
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

Las fases 5 y 6 dependen de tener un nivel con paredes (fase 4) y de un jugador
funcional (fase 3). Los props de la fase 7 dependen del cruce de la fase 6.
