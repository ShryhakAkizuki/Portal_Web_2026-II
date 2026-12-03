# Glosario

**Objetivo.** Términos técnicos usados en el código y en la documentación de
`Portal_Web_2026-II`, con sus significados concretos en este proyecto.
Referencias principales: [`src/types/contracts.ts`](../src/types/contracts.ts),
[`src/config.ts`](../src/config.ts), [`src/systems/PortalSystem.ts`](../src/systems/PortalSystem.ts),
[`src/math/portalMath.ts`](../src/math/portalMath.ts),
[`src/core/Game.ts`](../src/core/Game.ts).

---

## Tiempo e interpolación

| Término | Significado en este proyecto |
|---|---|
| **Fixed step** (paso fijo) | La simulación de física avanza siempre a 60 Hz (`FIXED_STEP = 1/60`), independiente de la tasa de refresco del render. Ver [Game.advance()](../src/core/Game.ts:35). |
| **Acumulador** | `acc`: tiempo real acumulado entre frames; se consumen pasos de `FIXED_STEP` hasta agotarlo. |
| **alpha** | Factor de interpolación `acc / FIXED_STEP` (0..1) que recibe el render: la malla/cámara se ubica entre el estado anterior y el actual del paso de física. |
| **MAX_FRAME_TIME** | Tope de 0.25 s al tiempo por frame: evita la *spiral of death* (cada frame más lento → más pasos que ejecutar → más lento aún). |
| **Spiral of death** | Retroalimentación positiva entre frames lentos y demasiados pasos de física; la evita `MAX_FRAME_TIME`. |
| **captureState()** | Cálculo al **inicio** de cada paso fijo: guarda la pose previa del cuerpo para poder interpolar después. |
| **syncMesh(alpha)** | Al render: interpola la posición/rotación de la malla (y la cámara, en `Player`) entre la pose previa y la actual usando `alpha`. |
| **resetInterpolation()** | Re-sincroniza la pose previa con la actual: se llama tras teletransportes para que la malla no se "estire" entre ambos portales. |

## Sistema de portales

| Término | Significado en este proyecto |
|---|---|
| **Portal** | Rectángulo 1×2 m (`PORTAL_WIDTH`×`PORTAL_HEIGHT`) en un plano paralelo a la superficie, desplazado `PORTAL_OFFSET` (0.01 m) hacia afuera. Siempre hay un **par enlazado** (azul y naranja); sin el par no hay cruce ni vista (`isLinked()`). |
| **frame** (`PortalFrame`) | Marco local del portal: `position` (centro del plano), `normal`, `up` y `right` (derivado). `makePortalFrame()` y `frameMatrix()` lo construyen a partir del estado guardado. |
| **portalTransform** | Matriz `T = M_destino · Rot180 · M_origen⁻¹`: reexpresa puntos/direcciones del marco de un portal al del otro, rotando 180° sobre el eje vertical del portal. Es la base del teletransporte (conservando el momento) y de la cámara virtual. |
| **Conservación del momento** | Al cruzar, posición, orientación y **velocidad** (lineal y angular) se transforman con `T`: el objeto sale por el otro portal con la energía que traía. |
| **Cruce / cruce detectado** | Un objeto cruza cuando cambia de lado del plano del portal entre dos pasos de física (signo de la distancia con signo, con intersección dentro del rectángulo): [`crossedPortal()`](../src/math/portalMath.ts:50). |
| **Push anti-pegado** | Tras el teletransporte se desplaza al objeto a lo largo de la normal de salida para no quedar dentro de la pared: 0.35 m (jugador, portal horizontal), 0.95 m (jugador, portal vertical) y 0.55 m (prop). |
| **Cuerpo kinemático vs dinámico** | En el teletransporte, un cuerpo **dinámico** (prop) lleva pose **y** rotación/velocidad transformadas; uno **kinemático** (el jugador) solo lleva la posición: su orientación la gestiona `Player.onTeleport` (yaw/pitch), porque Rapier no rota el cuerpo del jugador. |
| **Hole** (hueco) | Apertura real en la pared del portal: al colocar, `HostWalls` deshabilita el collider original y reconstruye la pared como piezas fijas alrededor del rectángulo (`subtractHoles`), de modo que el motor provee la colisión del otro lado. |
| **portalable** | Marca de la superficie (en `BoxDef` y en `userData` del collider): solo las superficies con `portalable: true` aceptan portales. |
| **surfaceId** | Identificador de la superficie en `userData` (en las cajas fijas es su `id`): `HostWalls` y el portal lo usan para saber *en qué pared* viven sus colliders y huecos. |
| **track / untrack** | `PortalSystem.track(e)` registra una entidad `canCross` con su posición actual (para detectar el cruce paso a paso); `untrack` la borra. `Level.add/remove` lo hacen automáticamente. |
| **Straddle** (cuerpo partido) | Estado en el que la malla solapa el plano del portal (esfera `CUBE_RADIUS` vs plano + rectángulo ampliado). Mientras se cumple, se activa un **clon** de la malla al otro lado y se recortan ambas con *clipping planes*. |
| **Clon** | Réplica de la malla (`mesh.clone()`) transformada por `T · matrixWorld`, con **materiales clonados** (los originales conservan su material; al desactivar se *dispose*an los clonados y se limpian los `clippingPlanes` de los originales). |
| **Clipping planes** | Planos de recorte locales del material (`localClippingEnabled`): el clon solo dibuja su lado (`clipPlane(f)` conserva el lado *delante* del portal de entrada); la malla original, el otro. |
| **Vista a través del portal** | Cada portal renderiza la escena desde una **cámara virtual** a un *render target* y la muestra en su superficie (shader de textura). |
| **Cámara virtual** | `M_virtual = M_destino · Rot180 · M_origen⁻¹ · M_cámara`, con la posición reflejada sobre el plano destino (`virtualCameraWorld`): equivale a mirar por el portal. |
| **Near oblicuo** | Proyección en la que el plano *near* se inclina hasta coincidir con el plano del portal de salida (`obliqueNearProjection` + `clipFrame`): recorta la geometría que quedaría "detrás" del portal. |
| **Ping-pong** | Pares de `WebGLRenderTarget` por color: en cada pasada se lee de uno y se escribe en el otro (`pingPong(index, pass)`), permitiendo la **recursión** de portales (ver uno a través de otro) sin feedback infinito, limitada por `PORTAL_RECURSION = 2`. |
| **Recursión de portales** | Niveles de "portal dentro de portal" que se renderizan; 2 en este proyecto. |
| **Render target (RT)** | Textura de framebuffer a la que `Renderer.renderTo` dibuja la escena (usado por las vistas de portal; tamaño ½ del ancho de pantalla: `w/2 × w`, aspect 1:2). |
| **Viewmodel** | Modelo procedural de la pistola anclado a la cámara (capa `LAYER_VIEWMODEL`): solo lo ve la cámara principal, nunca las cámaras virtuales de portal. |
| **Avatar** | Cuerpo visible del jugador (capa `LAYER_AVATAR`): solo lo ven las cámaras de portal (así te ves a ti mismo al mirar por uno), nunca la cámara principal (primera persona). |
| **PORTAL_OFFSET** | Desplazamiento del plano lógico del portal respecto a la superficie (0.01 m). Constante **acoplada en 3 lugares** (config, `HostWalls`, `portalViews`) que deben compensarla. |

## Física

| Término | Significado en este proyecto |
|---|---|
| **Grupo de colisión** | `GROUPS = { WORLD: 0x0001, PLAYER: 0x0002, PROP: 0x0004, SENSOR: 0x0008 }`. Cada cuerpo usa su `kind` como *membership* y `ALL_GROUPS` como *filter*: todo colisiona con todo; las exclusiones vienen de los flags de consulta. |
| **ALL_GROUPS** | `0xffff`: filtro "todos los grupos" (los 16 bits bajos del `CollisionGroups` de Rapier). |
| **EXCLUDE_SENSORS** | Flag de consulta (`raycast`, `moveCharacter`, `queryOverlaps`): los cuerpos `sensor` no bloquean rayos ni se mueven al chocar — pero sí reportan solapamientos (así el botón detecta el cubo). |
| **Sensor** | Collider que no genera colisión física (`sensor: true`): botón y zona de salida. |
| **userData.kind** | Etiqueta del cuerpo (`'world' | 'player' | 'prop' | 'sensor' | 'door'`) que viaja con el hit del raycast: es como el gameplay identifica *qué* tocó un rayo ([ADR-006](adr/ADR-006-eventos.md)). |
| **KinematicCharacterController** | Controlador de personaje de Rapier: calcula el movimiento de un cuerpo kinemático evitando atravesar geometrías (autostep 0.3 m, snap-to-ground 0.2, pendiente máx. 50°, deslizar 60°). **Uno único** por `PhysicsWorld`. |
| **moveCharacter** | Flujo del jugador por paso: `computeColliderMovement(desired)` → `setNextKinematicTranslation(t + computedMovement)`. |
| **CCD** | *Continuous collision detection* (solo en el cubo): evita que un cuerpo rápido atraviese una pared entre pasos. |

## Entrada

| Término | Significado en este proyecto |
|---|---|
| **Pointer Lock** | API que captura el cursor en el canvas para la mirada FPS. Se pide al hacer clic en el canvas; `Esc` lo libera y el `InputManager` emite la acción `pause`. |
| **down vs pressed** | `down`: tecla/botón mantenido (estado). `pressed`: *edge* de pulsación (solo el frame en que se apretó); `endStep()` lo limpia al final de cada paso de física. |
| **Acción** (`Action`) | Nombres lógicos de entrada: `forward/back/left/right/jump/interact/firePrimary/fireSecondary/pause`, mapeados desde códigos de teclado/botones (`KeyW` → `forward`, clic 0 → `firePrimary`, …). |
| **Look acumulado** | El `mousemove` acumula `dx/dy` (solo con lock); `consumeLook()` lo devuelve y lo limpia; `Player.syncMesh` lo aplica a `yaw/pitch`. |

## Niveles

| Término | Significado en este proyecto |
|---|---|
| **LevelData** | Esquema JSON del nivel: `id`, `name`, `spawn`, `geometry` (cajas) y `entities` (props/mecanismos/salida). Ver [contracts.ts](../src/types/contracts.ts:157). |
| **BoxDef** | Caja de la geometría del nivel: `position`, `size`, `portalable` (y `color` opcional). |
| **Builder / EntityBuilder** | Función `(def, deps, ctx) => Entity` registrada por `type` en la fábrica (`registerAll`): `"button"` → `Button`, `"door"` → `Door`, etc. |
| **Scene** | Contrato de estado del juego: `enter` / `update` / `render` / `exit`. Un nivel es una `Scene` (`Level`). |

## Núcleo y arquitectura

| Término | Significado en este proyecto |
|---|---|
| **Contrato** | Las interfaces de [`src/types/contracts.ts`](../src/types/contracts.ts) (`IPhysicsWorld`, `IRenderer`, `IEventBus`, `IInput`, `Entity`, `Controller`, `ILevel`, `IPortalSystem`, …): la API pública de cada módulo; el build (`tsc --noEmit`) las vigila. |
| **DI (inyección de dependencias)** | Todas las dependencias se pasan por constructor; `gameplay` no importa `systems`. La única instancia de clases concretas es `main.ts`. |
| **Raíz de composición** | [`src/main.ts`](../src/main.ts): el único lugar que instancia y conecta todos los módulos. |
| **Facade** | `PhysicsWorld` (Rapier) y `Renderer` (Three.js): encapsulan las librerías; el resto del código solo ve los contratos. |
| **EventBus** | Bus de eventos tipado (`GameEvents`): pub/sub para eventos discretos (no para datos por fotograma); `on` devuelve *unsubscribe*. |
| **Token de cancelación** | En `SceneManager.change`: contador que detecta cambios de escena concurrentes durante el `await enter()` y desecha la escena obsoleta. |
| **CC0** | Licencia pública de dominio público; es el único tipo de asset externo permitido (Kenney, Poly Haven, freesound). |
| **T27 / T29** | Etiquetas de tarea de la implementación (cruce de portales / cuerpo partido) que aparecen en comentarios de código y en nombres de `describe` de los tests. |

## Despliegue

| Término | Significado en este proyecto |
|---|---|
| **WASM** | WebAssembly: Rapier corre como módulo WASM embebido en el JS (`rapier3d-compat`). |
| **COOP / COEP** | Cabeceras HTTP (*Cross-Origin Opener/Embedder Policy*) que habilitan `SharedArrayBuffer`; **no se pueden configurar** en GitHub Pages → sin multihilo WASM. |
| **rapier3d-compat** | Variante de Rapier con el WASM incrustado (base64) en el JS: evita problemas de tipo MIME al servirlo estático y corre en un solo hilo. |
| **BASE_PATH** | Variable de entorno que fija `base` de Vite (`/<repositorio>/` para GitHub Pages; `/` en local). |
| **GitHub Actions (Pages)** | El workflow de despliegue: push a `main` → `npm ci` → `npm test` → `build` con `BASE_PATH` → artifact → deploy a Pages. |
