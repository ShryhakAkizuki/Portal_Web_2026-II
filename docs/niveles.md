# Niveles como datos

**Objetivo.** Describe cómo un nivel se define como JSON (`LevelData`), cómo se
valida al cargar, cómo la fábrica de entidades convierte las definiciones en
objetos en vivo, el ciclo de vida del nivel como `Scene` (con garantía de "sin
fugas"), el rol de `surfaceId` en el sistema de portales y la guía "cómo
agregar un nivel sin tocar código". Cada diagrama cita sus archivos fuente; si
cambia el código, se actualiza su diagrama en el mismo PR.

Relacionado: [arquitectura.md](arquitectura.md) (capas, contratos y
[ADR-003](adr/ADR-003-niveles-json.md)),
[bucle-principal.md](bucle-principal.md) (qué hace `Level.update/render` por
dentro), [portales.md](portales.md) (cómo usan `surfaceId` y `portalable`
`HostWalls` y la colocación), [guia-desarrollo.md](guia-desarrollo.md) (estado
provisional de `main.ts`, D5), [glossario.md](glossario.md) (términos). Los
detalles de `Button`, `Door`, `Prop` y `ExitZone` se documentan en
[jugador-y-fisica.md](jugador-y-fisica.md); aquí se tratan solo como productos
de la fábrica.

Fuentes principales: [src/levels/Level.ts](../src/levels/Level.ts),
[src/levels/levelSchema.ts](../src/levels/levelSchema.ts),
[src/levels/entityFactory.ts](../src/levels/entityFactory.ts),
[src/levels/registerAll.ts](../src/levels/registerAll.ts),
[src/levels/data/test-room.json](../src/levels/data/test-room.json),
[src/gameplay/StaticBox.ts](../src/gameplay/StaticBox.ts),
[src/types/contracts.ts](../src/types/contracts.ts:150).

---

## Mapa de módulos

| Módulo | Archivo | Interfaz / API pública | Rol |
|---|---|---|---|
| Nivel (escena) | [src/levels/Level.ts](../src/levels/Level.ts) | [`ILevel`](../src/types/contracts.ts:165) (+ [`Scene`](../src/types/contracts.ts:30)) | Carga el JSON, mantiene entidades/controllers y el orden del frame. |
| Validación | [src/levels/levelSchema.ts](../src/levels/levelSchema.ts) | `validateLevel(data): LevelData`, [`LevelError`](../src/levels/levelSchema.ts:3) | Comprueba el JSON antes de construir nada. |
| Fábrica | [src/levels/entityFactory.ts](../src/levels/entityFactory.ts) | `registerBuilder`, `buildEntity`, `clearBuilders` | Registro de *builders* por `type`. |
| Registro de tipos | [src/levels/registerAll.ts](../src/levels/registerAll.ts) | `registerAll()` | Registra `cube` / `button` / `door` / `exit`. |
| Datos | [src/levels/data/test-room.json](../src/levels/data/test-room.json) | `LevelData` | El único nivel del repo hoy. |
| Geometría estática | [src/gameplay/StaticBox.ts](../src/gameplay/StaticBox.ts) | extiende `BaseEntity` (`kind: 'static'`) | `BoxDef` → collider fijo + malla + `surfaceId`. |
| Jugador | [src/gameplay/Player.ts](../src/gameplay/Player.ts) | [`IPlayer`](../src/types/contracts.ts:124) | Creado desde `spawn` (no es `EntityDef`). |
| Mecanismos y props | `src/gameplay/` (`Button`, `Door`, `Prop`, `ExitZone`) | `IProp`; el resto internos | Entidades construidas por la fábrica. |
| Contratos | [src/types/contracts.ts](../src/types/contracts.ts:150) | `LevelData`, `BoxDef`, `CubeDef`, `ButtonDef`, `DoorDef`, `ExitDef`, `EntityDef`, `LevelDeps`, [`EntityBuilder`](../src/types/contracts.ts:173) | Tipos compartidos. |
| Escenas | [src/core/SceneManager.ts](../src/core/SceneManager.ts) | [`ISceneManager`](../src/types/contracts.ts:31) | `enter/update/render/exit` con token de cancelación. |

---

## Diagrama G5 — Esquema de datos del nivel

Los tipos viven en [src/types/contracts.ts](../src/types/contracts.ts:150).
Entre paréntesis, la regla de validación que lo vigila
([validateLevel()](../src/levels/levelSchema.ts:69)).

```mermaid
classDiagram
    direction LR
    class LevelData {
        +string id «requerido, no vacío»
        +string name «requerido, no vacío»
        +Spawn spawn «objeto»
        +BoxDef[] geometry «array NO vacío»
        +EntityDef[] entities «al menos 1 exit»
    }
    class Spawn {
        +Vec3 position «pies del jugador; 3 num. finitos»
        +number yaw «radianes»
    }
    class BoxDef {
        +string? id «opcional; única entre cajas; default: box-<indice>»
        +Vec3 position
        +Vec3 size «cada componente > 0»
        +boolean portalable «¿admiten portales?»
        +string? color «no validado (extra)»
    }
    class EntityDef {
        <<type discriminator>>
        +string type «cube | button | door | exit»
        +string id «requerido, único entre entidades»
        +Vec3 position
    }
    class CubeDef {
        +type = "cube"
    }
    class ButtonDef {
        +type = "button"
    }
    class DoorDef {
        +type = "door"
        +Vec3 size «cada componente > 0»
        +string[] opensOn «no vacío; ids de botones existentes»
        +string? mode «"all" (defecto) | "any"»
    }
    class ExitDef {
        +type = "exit"
        +Vec3 size «cada componente > 0»
        «exactamente 1 por nivel»
    }
    LevelData "1" --> "1" Spawn
    LevelData "1" --> "*" BoxDef
    LevelData "1" --> "*" EntityDef
    EntityDef <|-- CubeDef
    EntityDef <|-- ButtonDef
    EntityDef <|-- DoorDef
    EntityDef <|-- ExitDef
```

*Fuentes: [src/types/contracts.ts](../src/types/contracts.ts:150)
(`LevelData`, `BoxDef`, `CubeDef`, `ButtonDef`, `DoorDef`, `ExitDef`),
[src/levels/levelSchema.ts](../src/levels/levelSchema.ts:69) (reglas).*

Notas de lectura:

- `Vec3` es `[x, y, z]` con metros como unidad (
  [src/types/contracts.ts](../src/types/contracts.ts:4)).
- `CubeDef` **no** tiene `size`: el cubo mide fijos 0.6 m
  ([Prop](../src/gameplay/Prop.ts:22)).
- `spawn.position` son las **pies** del jugador; el cuerpo (cápsula) se crea
  `halfHeight + radius` (0.9 m) por encima
  ([Player](../src/gameplay/Player.ts:32)).
- `EntityDef` es una unión discrimada por `type`; el tipo `Vec3` de `position`
  es compartido por todas las definiciones.

---

## El JSON de un nivel: ejemplo comentado

### El nivel real: `test-room.json`

El único nivel del repositorio
([src/levels/data/test-room.json](../src/levels/data/test-room.json)):

```json
{
  "id": "test-room",
  "name": "Sala de pruebas",
  "spawn": { "position": [0, 0, 5], "yaw": 0 },
  "geometry": [
    { "id": "floor", "position": [0, -0.5, 0], "size": [20, 1, 20], "portalable": false },
    { "id": "wall-north", "position": [0, 2, -10], "size": [20, 4, 0.5], "portalable": true },
    { "id": "wall-south", "position": [0, 2, 10], "size": [20, 4, 0.5], "portalable": true },
    { "id": "wall-west", "position": [-10, 2, 0], "size": [0.5, 4, 20], "portalable": true },
    { "id": "wall-east", "position": [10, 2, 0], "size": [0.5, 4, 20], "portalable": true },
    { "id": "step", "position": [0, 0.125, -3], "size": [2, 0.25, 2], "portalable": false },
    { "id": "stairs-1", "position": [0, 0.35, -5], "size": [2, 0.2, 2], "portalable": false },
    { "id": "stairs-2", "position": [0, 0.6, -7], "size": [2, 0.4, 2], "portalable": false },
    { "id": "ledge", "position": [0, 0.25, -10.5], "size": [2, 0.5, 2], "portalable": false }
  ],
  "entities": [
    { "type": "exit", "id": "exit", "position": [0, 0.5, -9.5], "size": [1, 1, 1] }
  ]
}
```

¿Por qué estos valores?

| Campo | Valor | Motivo |
|---|---|---|
| `spawn.position` `[0, 0, 5]` | Pies del jugador sobre el piso (`floor` llega a y=0), mirando hacia el fondo. |
| `spawn.yaw` `0` | Con yaw 0 la mirada avanza hacia −Z, justo donde está el `exit` (`z = -9.5`). |
| `floor` | `portalable: false`: no tiene sentido colocar portales en el piso (la colocación exige normal alineada a eje y cara amplia). |
| `wall-north/south/west/east` | `portalable: true`: son las superficies donde se pueden colocar portales. Todas con espesor 0.5 m y caras alineadas a ejes. |
| `step` / `stairs-*` | Escalinata de 0.25→0.35→0.6 m de alto: cada peldaño sube ≤ 0.3 m, bajo el `autostep` del controlador kinemático ([PhysicsWorld](../src/systems/PhysicsWorld.ts:39)) o se salta. |
| `ledge` | Plataforma pegada a la pared norte; la prueba clásica es llevarla de un lado a otro con un portal. |
| `exit` `[0, 0.5, -9.5]` | Sensor de 1 m³ centrado a 0.5 m del piso (ocupa y∈[0,1]), en la esquina del final. Es la **única** entidad declarada en datos (ver [Estado actual](#estado-actual-que-se-ejercita-desde-datos)). |

### Un nivel con mecanismos (ejemplo extendido)

Así se vería un nivel que usa **todos** los tipos de `EntityDef` —válida según
las reglas de [validateLevel()](../src/levels/levelSchema.ts:69). (JSON no
admite comentarios; la explicación va en la tabla de debajo.)

```json
{
  "id": "puerta-secreta",
  "name": "La puerta secreta",
  "spawn": { "position": [0, 0, 5], "yaw": 0 },
  "geometry": [
    { "id": "piso", "position": [0, -0.5, 0], "size": [10, 1, 14], "portalable": false },
    { "id": "pared-fondo", "position": [0, 2, -7], "size": [10, 4, 0.5], "portalable": true },
    { "id": "pared-izq", "position": [-5, 2, 0], "size": [0.5, 4, 14], "portalable": true },
    { "id": "pared-der", "position": [5, 2, 0], "size": [0.5, 4, 14], "portalable": true }
  ],
  "entities": [
    { "type": "cube", "id": "cubo-1", "position": [0, 0.5, 3] },
    { "type": "button", "id": "boton-1", "position": [0, 0.05, 0] },
    { "type": "door", "id": "puerta-1", "position": [0, 1.5, -3], "size": [2, 3, 0.5], "opensOn": ["boton-1"], "mode": "any" },
    { "type": "exit", "id": "salida", "position": [0, 0.6, -5], "size": [1.2, 1.2, 1.2] }
  ]
}
```

| Campo | Regla aplicada |
|---|---|
| `cubo-1.position [0, 0.5, 3]` | `CubeDef` solo lleva `position`; nace a 0.5 m y cae al piso por gravedad (el cuerpo es `dynamic` con `ccd: true`). |
| `boton-1.position [0, 0.05, 0]` | `y = 0.05`: la base del botón tiene 0.1 m de alto y se asienta sobre el piso (y=0). El sensor interno queda a `y+0.2` ([Button](../src/gameplay/Button.ts:30)). |
| `puerta-1.size [2, 3, 0.5]`, `position y = 1.5` | Con `size[1] = 3` y centro en 1.5, el borde inferior queda a y=0: la puerta sube desde el piso hasta y=3 al abrirse ([Door.preStep()](../src/gameplay/Door.ts:48)). |
| `puerta-1.opensOn ["boton-1"]` | Referencia a un `button` **existente** (se comprueba en una segunda pasada). Con un solo botón, `mode` es irrelevante (`"any"` y `"all"` equivalen). |
| `salida` | El único `exit` del nivel: la validación exige **exactamente** uno. |

El puzzle resultante: agarrar `cubo-1` (tecla `E`) y empujarlo sobre `boton-1`
abre `puerta-1` (evento `button:pressed` → `door:changed`, sin referencias
directas entre ambos) y deja libre el paso a `salida`.

---

## Validación (`validateLevel`)

[validateLevel()](../src/levels/levelSchema.ts:69) recibe `unknown` (el JSON
tal cual lo trae `import`) y devuelve **la misma referencia** `LevelData` si es
válido — no copia ni normaliza nada. Ante cualquier problema lanza
[`LevelError`](../src/levels/levelSchema.ts:3), un `Error` con dos propiedades
útiles:

| Propiedad | Contenido |
|---|---|
| `message` | `"<path>: <mensaje>"` — p. ej. `entities[1].opensOn[0]: "x" no es un button`. |
| `path` | Ruta de punto dentro del JSON (`geometry[2].size[1]`, `spawn.yaw`, `entities`…). |

Reglas exactas (en el orden en que se evalúan):

| # | Regla | `path` del error |
|---|---|---|
| 1 | Raíz: objeto no-null, no-array. | `''` |
| 2 | `id` y `name`: cadena no vacía. | `id`, `name` |
| 3 | `spawn`: objeto; `spawn.position`: Vec3 de números finitos; `spawn.yaw`: número finito. | `spawn.*` |
| 4 | `geometry`: array **no vacío**. | `geometry` |
| 5 | Cada caja: `position` Vec3; `size` Vec3 con **todos los componentes > 0**; `portalable` booleano; `id` (si existe) única **entre cajas**. | `geometry[i].*` |
| 6 | `entities`: array. Cada entidad: `type` ∈ {`cube`,`button`,`door`,`exit`}; `id` **requerido** y único **entre entidades**; `position` Vec3. | `entities[i].*` |
| 7 | `exit`: `size` Vec3 > 0. `door`: `size` Vec3 > 0, `opensOn` array **no vacío** de cadenas, `mode` (si existe) ∈ {`all`,`any`}. | `entities[i].*` |
| 8 | **Segunda pasada**: cada id en `opensOn` existe en `entities` **y** es un `button`. | `entities[i].opensOn` |
| 9 | **Exactamente un** `exit` en el nivel. | `entities` |

Lo que el validador **no** hace (importante al diseñar el esquema):

- No rechaza campos desconocidos (no hay whitelist de propiedades).
- No valida `BoxDef.color` (se acepta y se pinta, pero un valor inválido
  llegaría a `new MeshStandardMaterial({ color })` — hoy `color` solo se usa
  con hex; [StaticBox](../src/gameplay/StaticBox.ts:19)).
- No comprueba que el `spawn` quede dentro de la geometría, ni que el `exit`
  sea alcanzable: la jugabilidad no es validable estáticamente.

El *punto de entrada* de la validación es siempre
[Level.load()](../src/levels/Level.ts:38): si el JSON falla, no se crea **ni
un** cuerpo ni malla (el nivel no queda a medias).

---

## Fábrica de entidades (`buildEntity`)

La conversión `EntityDef → Entity` no es un `switch`: es un **registro de
builders** ([src/levels/entityFactory.ts](../src/levels/entityFactory.ts)),
que es lo que permite que añadir un tipo de entidad no toque `Level`:

- `registerBuilder(type, fn)` guarda una [`EntityBuilder`](../src/types/contracts.ts:173)
  — `(def, deps, ctx) => Entity` — en un `Map` por `type`.
- `buildEntity(def, deps, ctx)` busca el builder y lo invoca; si no existe
  lanza `Error("Entidad desconocida: <type>")`.
- `clearBuilders()` vacía el registro (lo usan los tests para aislar casos).
- [registerAll()](../src/levels/registerAll.ts:10) registra los cuatro tipos
  actuales: `exit` → `ExitZone`, `cube` → `Prop`, `button` → `Button`,
  `door` → `Door`. Lleva un flag `registered` (singleton blando): llamarlo
  varias veces es inocuo; lo importante es llamarlo **al menos una vez antes
  del primer `buildEntity`** — en [src/main.ts](../src/main.ts:34), antes de
  construir el `Level`.

Cada builder hace *type-narrowing* defensivo (`if (def.type !== 'cube') throw …`)
antes de construir, porque el parámetro `EntityDef` es la unión completa.

### Cómo agregar un tipo de entidad nuevo

1. **Clase**: crear `src/gameplay/MiEntidad.ts` extendiendo `BaseEntity` (o
   `Mechanism` si emite/escucha eventos); crear el cuerpo con
   `deps.physics.createBody(...)` y la malla con `attachMesh(...)`.
2. **Definición**: en [src/types/contracts.ts](../src/types/contracts.ts:156),
   `export interface MiDef { type: 'mi'; id: string; position: Vec3; /* campos */ }`
   y sumarlo a la unión `EntityDef`.
3. **Validación**: en [levelSchema.ts](../src/levels/levelSchema.ts:66),
   añadir `'mi'` a `ENTITY_TYPES` y las reglas de sus campos dentro del `forEach`
   de entidades (p. ej. `size > 0`).
4. **Builder**: en [registerAll.ts](../src/levels/registerAll.ts),
   `registerBuilder('mi', (def, deps) => { if (def.type !== 'mi') throw new Error(...); return new MiEntidad(deps, def); });`
5. **Tests**: uno de validación (esquema) y uno de fábrica/comportamiento,
   reflejando la estructura de [tests/levels/](../tests/levels/).

Con esos cinco pasos, cualquier JSON con `"type": "mi"` se carga sin tocar
`Level` ni `main.ts`.

---

## Diagrama D2 — Carga y validación del nivel

```mermaid
flowchart TD
    A["JSON — src/levels/data/*.json (import estático)"] --> B["SceneManager.change(level) → level.enter()"]
    B --> C["load(data)"]
    C --> D["validateLevel(data)"]
    D -->|"LevelError (path: msg)"| E["⛔ lanza: nada se construye"]
    D -->|"OK — misma referencia"| F["geometry[] → new StaticBox(id ?? box-{i})"]
    F --> G["new Player(spawn.position, spawn.yaw)"]
    G --> H["entities[] → buildEntity(def) por registro de builders"]
    H -->|"type sin builder"| I["⛔ Error: Entidad desconocida"]
    H -->|"builder encontrado"| J["Level.add(e) por cada entidad"]
    J --> K{"e.canCross y deps.portals?"}
    K -->|"sí (Player, Prop)"| L["portals.track(e)"]
    K -->|"no"| M["solo índice por id + lista"]
    L --> M
    M --> N["Listo: update(dt) / render(alpha)"]
```

*Fuentes: [src/levels/Level.ts](../src/levels/Level.ts:38)
(`load`/`add`), [src/levels/levelSchema.ts](../src/levels/levelSchema.ts:69)
(`validateLevel`), [src/levels/entityFactory.ts](../src/levels/entityFactory.ts:11)
(`buildEntity`), [src/levels/registerAll.ts](../src/levels/registerAll.ts:10),
[src/core/SceneManager.ts](../src/core/SceneManager.ts:11).*

Detalles del flujo:

- **Orden de creación importa**: primero `geometry` (el piso y las paredes),
  luego `Player` (para que su cuerpo kinemático ya vea el mundo) y al final
  las entidades. No hay solape de ids en el JSON, así que el orden no afecta
  al índice `byId`.
- **`portals.track`** ocurre dentro de [`Level.add()`](../src/levels/Level.ts:54):
  solo las entidades con `canCross` —hoy `Player` y
  `Prop`— se registran para la detección de cruce; `deps.portals` es opcional
  (`LevelDeps`), así que un nivel sin sistema de portales funciona igual.
- **Fracaso atómico**: `validateLevel` corre antes que cualquier `new …`, y
  `buildEntity` lanza si falta el builder: el nivel nunca queda "a medias".
  (Si una construcción individual fallara a mitad de `load`, `SceneManager`
  llamaría a `next.exit()` y volvería a lanzar —
  [SceneManager.change()](../src/core/SceneManager.ts:11).)

---

## Ciclo de vida del nivel (como `Scene`)

`Level` implementa [`ILevel`](../src/types/contracts.ts:165), que extiende
[`Scene`](../src/types/contracts.ts:30):

| Fase | Método | Qué hace |
|---|---|---|
| **entrada** | `enter()` → [`load()`](../src/levels/Level.ts:38) | Valida y construye todo (diagrama D2). Sincrono hoy; el contrato permite `Promise` para cargas futuras (modelos, texturas). |
| **frame** | `update(dt)` / `render(alpha)` | Orden exacto en [bucle-principal.md](bucle-principal.md) (F2): `captureState → preStep → physics.step → portals.update → entity.update → controllers → input.endStep` y `syncMesh → renderViews → render`. |
| **salida** | `exit()` → [`dispose()`](../src/levels/Level.ts:100) | Desecha **en orden inverso**: controllers (en reverse), luego entidades (en reverse vía `remove`). |

Garantía de "sin fugas" en `dispose()`:

1. **Controllers**: `c.dispose?.()` en orden inverso al registro
   ([PropHolder](../src/gameplay/PropHolder.ts), [PortalGun](../src/gameplay/PortalGun.ts),
   …) y lista vaciada.
2. **Entidades**: `remove(e)` para cada una, que hace
   - `portals.untrack(e)` si `canCross` (borra el estado del cruce),
   - `e.dispose()` de [`BaseEntity`](../src/gameplay/Entity.ts:71):
     `physics.removeBody` (cuerpo de Rapier), `geometry.dispose()`,
     `material.dispose()` de toda la malla y `removeFromParent()`.
   - Las entidades con listeners del bus los apagan en su propio `dispose`
     (`Door` guarda los *unsubscribe* en `unsubs` y los invoca —
     [Door.dispose()](../src/gameplay/Door.ts:71)). El patrón es obligatorio:
     `EventBus.on` **siempre** devuelve el unsubscribe y debe conservarse
     (invariante global).
3. `byId`, `list` y `player` quedan vacíos; el nivel no se puede re-`load`
   (no está diseñado para reutilizarse).

La orquestación de `exit/enter` entre niveles —incluida la protección contra
cambios concurrentes con el token de cancelación— la hace
[`SceneManager.change()`](../src/core/SceneManager.ts:11).

### Diagrama D1 — Ciclo de vida de un nivel/escena

```mermaid
stateDiagram-v2
    [*] --> creada : new Level(deps, data)
    creada --> entrada : change(): exit() de la escena actual + token++
    entrada --> activa : enter() OK y token vigente
    entrada --> descartada : otro change() llega durante enter()
    entrada --> fallida : enter() lanza
    activa --> salida : change(otro) → exit()
    salida --> [*] : dispose() completo
    fallida --> [*]
    descartada --> [*]
```

- **`creada → entrada`**: `SceneManager.change(this)` llama a `exit()` de la
  escena actual (si la hay) y hace `token++` antes de `await enter()`.
- **`entrada → activa`**: `enter()` completa `load(data)` (diagrama D2) y el
  token sigue vigente; [`SceneManager`](../src/core/SceneManager.ts:31) fija la
  escena como actual.
- **`entrada → descartada`**: si durante el `await enter()` llega otro
  `change()`, el token deja de ser vigente; `change()` llama a
  [`next.exit()`](../src/core/SceneManager.ts:26) y resuelve **sin** activar la
  escena: el ganador es siempre la última llamada (los niveles se construyen y
  destruyen, no se corrompen, bajo cambios concurrentes).
- **`entrada → fallida`**: si `enter()` lanza (validación o construcción),
  [`SceneManager`](../src/core/SceneManager.ts:21) llama a `next.exit()` y
  relanza: el nivel nunca queda activo "a medias".
- **`activa → salida`**: un `change(otro)` dispara `exit()` →
  [`dispose()`](../src/levels/Level.ts:100), que libera controllers y
  entidades **en orden inverso** (garantía "sin fugas" arriba). Un nivel no se
  puede re-`load`: `salida` es terminal.

*Fuentes: [src/core/SceneManager.ts](../src/core/SceneManager.ts:11),
[src/levels/Level.ts](../src/levels/Level.ts:30) (`enter`/`exit`),
[Level.dispose()](../src/levels/Level.ts:100).*

---

## `surfaceId`: de la caja a los portales

Cada caja fija del nivel expone `surfaceId = id` en su
[`userData`](../src/gameplay/StaticBox.ts:15):

```ts
userData: { kind: 'world', portalable: def.portalable, surfaceId: id }
```

¿Por qué existe?

- **`portalable`** dice si la cara admite portales (lo checa
  [`PortalSystem.place()`](../src/systems/PortalSystem.ts:75) al colocar).
- **`surfaceId`** identifica *qué pared* es un collider. Es crítico porque
  [HostWalls](../src/systems/HostWalls.ts:85) **deconstruye la pared**: al
  colocar un portal, deshabilita el collider original y la sustituye por
  piezas fijas alrededor del hueco (diagrama P2 en [portales.md](portales.md)).
  Para reconstruir esa misma pared cuando cambia el segundo portal, agrupa
  sus piezas por `surfaceId`
  ([HostWalls.setHole()](../src/systems/HostWalls.ts:30)); y las piezas
  **conservan** `portalable` y `surfaceId` de la original
  ([rebuild()](../src/systems/HostWalls.ts:96)), o la pared "se desmemoria"
  y no se podrían colocar más portales sobre ella.
- También alimenta `PortalState.surfaceId`, que conserva el portal a su
  superficie (ver [portales.md](portales.md), *Modelo de datos*).

Consecuencia práctica para quien escribe JSON: **si dos paredes comparten el
mismo `id`, `HostWalls` las trataría como una sola superficie**. De ahí la
regla de ids únicos entre cajas.

---

## Guía: agregar un nivel sin tocar (casi) código

1. **Copiar** un JSON existente como base:
   `src/levels/data/test-room.json` → `src/levels/data/mi-nivel.json`.
2. **Editar** el JSON:
   - `id` nuevo y `name` descriptivo.
   - `spawn.position` con las pies sobre el piso (recuerda: el ojo queda
     0.7 m por encima del centro del cuerpo) y `yaw` en radianes.
   - `geometry`: al menos una caja; `portalable: true` solo en paredes
     alineadas a ejes donde quieras permitir portales (piso/techos: `false`).
   - `entities`: **exactamente un** `exit`; `cube`/`button`/`door` según el
     puzzle (ver [ejemplo extendido](#un-nivel-con-mecanismos-ejemplo-extendido)).
     Revisar `opensOn` antes de guardar: cada referencia debe apuntar a un
     `button` declarado en el mismo JSON.
3. **Validar**: con el nivel cargado, cualquier error aparece como
   `LevelError` con su `path` (p. ej. `entities[2].opensOn[0]: id inexistente: "botn"`).
   En dev, `npm run dev` y observar la consola.
4. **Seleccionarlo en [src/main.ts](../src/main.ts:20)** —este es el único
   punto de código, porque hoy no hay lista de niveles ni menú:
   ```ts
   import miNivel from './levels/data/mi-nivel.json';
   const LEVEL_DATA = miNivel as unknown as LevelData;
   ```
   (O, sin tocar la constante, construir un `Level` propio:
   `new Level({ physics, renderer, bus, input, portals }, miNivelData)` y
   `await scenes.change(level)` —así funcionaría un selector de niveles.)
5. **Probar**: `npm test` (los tests existentes muestran cómo cargar JSONs en
   Rapier real, [tests/levels/Level.test.ts](../tests/levels/Level.test.ts));
   opcionalmente añadir un test que cargue el nuevo JSON y compruebe contajes
   de entidades/cuerpos.

Restricciones a tener en cuenta al diseñar:

- Las paredes para portales deben tener caras **planas y alineadas a un eje**
  (la colocación proyecta y ajusta el rectángulo con
  [`fitPortalOnFace()`](../src/math/faceMath.ts:42)).
- `portalable` no es suficiente: el raycast de la portal gun debe poder
  *llegar* a la cara (sin oclusión).
- El cubo siempre mide 0.6 m (`CubeDef` no parametriza tamaño).
- Un nivel sin `exit` **no pasa la validación** (invariante 9).
- Los ids de cajas y de entidades se guardan todos en el mismo índice
  `getEntity(id)`: no reutilizar un id de caja para una entidad.

---

## API pública de las clases

### [`Level`](../src/levels/Level.ts:13) (`ILevel` + `Scene`)

| Miembro | Firma | Nota |
|---|---|---|
| constructor | `(deps: LevelDeps, data: LevelData)` | Solo almacena; la construcción ocurre en `enter()`. |
| `entities` | `readonly Entity[]` | Lista viva de entidades. |
| `enter()` / `exit()` | `Scene` | `enter` → `load(data)`; `exit` → `dispose()`. |
| `load(data)` | `void` | Valida y construye (D2). No reutilizable tras `dispose`. |
| `add(e)` / `remove(e)` | `void` | Mantienen `byId`/lista y el `track/untrack` de portales. |
| `getEntity(id)` | `Entity \| undefined` | Búsqueda por id (cajas incluidas). |
| `addController(c)` | `void` | Controllers del nivel (gun, agarre, pasos…); se desechan en `dispose`. |
| `update(dt)` / `render(alpha)` | `void` | Orden del frame —ver [bucle-principal.md](bucle-principal.md). |
| `dispose()` | `void` | Reverse-order, sin fugas (cuerpos, mallas, listeners). |

[`LevelDeps`](../src/types/contracts.ts:163): `{ physics, renderer, bus, input, portals? }`
— todo por inyección; `portals` opcional.

### Validación

| Miembro | Firma |
|---|---|
| `validateLevel` | `(data: unknown) => LevelData` — lanza `LevelError { path }`. |
| `LevelError` | `Error` + `path: string`; `message = "<path>: <mensaje>"`. |

### Fábrica

| Miembro | Firma |
|---|---|
| `registerBuilder` | `(type: string, fn: EntityBuilder) => void` |
| `buildEntity` | `(def, deps, ctx) => Entity` — lanza si no hay builder. |
| `clearBuilders` | `() => void` — solo tests. |
| `registerAll` | `() => void` — idempotente (flag `registered`). |
| `EntityBuilder` | `(def: EntityDef, deps: LevelDeps, ctx: { levelId: string }) => Entity` |

---

## Estado actual: qué se ejercita desde datos

- **Sí desde JSON**: toda la `geometry` (`BoxDef`) y el `exit` de
  [test-room.json](../src/levels/data/test-room.json) —el flujo completo
  "nivel como datos" está ejercido para esos tipos.
- **Solo desde [main.ts](../src/main.ts:75)**: el cubo, el botón y la puerta
  "de prueba" (`test-cube`, `test-button`, `test-door`) se construyen a mano
  con `new Prop/Button/Door` y `level.add(...)`; la tecla `R` reubica el cubo
  y el HUD es provisional. Esto es el punto **D5** del plan de documentación:
  está registrado y con destino en [guia-desarrollo.md](guia-desarrollo.md)
  (*Estado del prototipo en `main.ts`*). Migrarlos al JSON ejercería los tipos
  `cube`/`button`/`door` desde datos —están implementados y probados, pero el
  nivel cargado aún no los usa (invariante 10 del plan).

---

## Tests del módulo

Reflejan `src/levels/` ([tests/levels/](../tests/levels/)):

- Esquema y validación: [tests/levels/levelSchema.test.ts](../tests/levels/levelSchema.test.ts)
  (reglas exactas, formato `LevelError.path`, "misma referencia, no copia").
- Carga y fábrica: [tests/levels/Level.test.ts](../tests/levels/Level.test.ts)
  (`Level y entityFactory (T16)`: contajes sobre `test-room.json`,
  jugador en el spawn, builder ausente → error).
- Ciclo de vida: [tests/levels/LevelDispose.test.ts](../tests/levels/LevelDispose.test.ts)
  (`Level.dispose (T18): sin fugas` — cuerpos, mallas y listeners a cero).
- Mecanismos desde datos: [tests/levels/MechanismIntegration.test.ts](../tests/levels/MechanismIntegration.test.ts)
  (integración botón→puerta, `T31`, con Rapier real).

---

## Puntos frágiles e invariantes

1. **`validateLevel` devuelve la misma referencia**: no mutar el `LevelData`
   tras el `load` (el nivel y `main.ts` comparten el objeto); la "copia" de
   trabajo es el propio `data` del `Level`.
2. **`registerAll()` antes del primer `buildEntity`**: si falta el import en
   `main.ts`, el primer nivel con entidades lanza
   `Entidad desconocida: <type>`. El flag `registered` hace idempotente la
   llamada repetida, pero no reemplaza a la primera.
3. **Un único `exit`**: la validación (regla 9) lo exige; un nivel con cero o
   dos `exit` no carga. Es la única entidad que el esquema obliga.
4. **Orden de `dispose()`**: controllers → entidades, ambos en *reverse*;
   `remove()` es el único camino que des-`track`ea de portales y apaga
   listeners. Omitir pasos (p. ej. crear entidades y no pasarlas por
   `level.add`) crea fugas de cuerpos/mallas entre niveles.
5. **`surfaceId` debe ser estable y único**: `HostWalls` agrupa piezas por
   `surfaceId` y las reconstrucciones conservan `portalable`/`surfaceId`
   ([HostWalls.rebuild()](../src/systems/HostWalls.ts:96)); ids duplicados en
   `geometry` harían que dos paredes se traten como una sola superficie de
   portales.
6. **`byId` es compartido** entre cajas y entidades: el validador garantiza
   unicidad *dentro* de cada grupo, pero `getEntity(id)` podría devolver la
   "otra" cosa si un id coincide entre grupos. Convención: no reutilizar ids.
7. **El validador no rechaza campos extra** ni valida `color`: la confianza
   en el tipo viene de `tsc --noEmit` sobre el `import` del JSON
   (`as unknown as LevelData` en `main.ts`).
8. **`Level` no es reutilizable**: `enter()` tras `dispose()` re-`load`ea y
   duplicaría entidades; la creación es `new Level(...)` por carga.
9. **El id del jugador es fijo** (`'player'`): `main.ts` y el HUD lo buscan
   con `level.getEntity('player')`; no declarar ningún `EntityDef` con ese id.
10. **Cruce solo con `canCross`**: solo `Player` y `Prop` hoy; una entidad
    nueva que deba cruzar portales debe exponer `canCross = true` o `Level.add`
    nunca la `track`eará.
