# Sistema de portales

**Objetivo.** Guía ancla del proyecto: describe el módulo de portales —el más
complejo— de extremo a extremo. Colocación, huecos en la pared, cruce y
teletransporte conservando el momento, reorientación del jugador, vista a través
del portal (recursión ping-pong con near oblicuo), cuerpo partido (clones con
*clipping planes*), debug, API pública de las clases y los invariantes del
módulo. Cada diagrama cita sus archivos fuente; si cambia el código, se
actualiza su diagrama en el mismo PR.

Relacionado: [arquitectura.md](arquitectura.md) (capas y contratos),
[glossario.md](glossario.md) (términos),
[bucle-principal.md](bucle-principal.md) (orden del frame). La portal gun —el
disparador de la colocación— se documenta en
[jugador-y-fisica.md](jugador-y-fisica.md); aquí solo se usa como punto de
partida del flujo P1.

Fuentes principales: [src/systems/PortalSystem.ts](../src/systems/PortalSystem.ts),
[src/systems/portalViews.ts](../src/systems/portalViews.ts),
[src/systems/HostWalls.ts](../src/systems/HostWalls.ts),
[src/systems/PortalClones.ts](../src/systems/PortalClones.ts),
[src/math/portalMath.ts](../src/math/portalMath.ts),
[src/math/faceMath.ts](../src/math/faceMath.ts).

---

## Mapa de módulos

| Módulo | Archivo | Interfaz / API pública | Rol |
|---|---|---|---|
| Orquestador | [src/systems/PortalSystem.ts](../src/systems/PortalSystem.ts) | [`IPortalSystem`](../src/types/contracts.ts:139) | Colocación, estado, cruce/teletransporte; compone los demás. |
| Superficie y borde | [src/systems/PortalVisual.ts](../src/systems/PortalVisual.ts) | `show / hide / setSurfaceMaterial / resetSurfaceMaterial` (interno de sistemas) | Geometría visible: marco coloreado + superficie que muestra el RT. |
| Vistas | [src/systems/portalViews.ts](../src/systems/portalViews.ts) | `PortalViews.render(...)` + puras `virtualCameraWorld`, `pingPong`, `clipFrame` | Cámara virtual, render targets ping-pong, recorte near oblicuo. |
| Huecos | [src/systems/HostWalls.ts](../src/systems/HostWalls.ts) | `setHole / clearHole / dispose` (interno de sistemas) | Reconstruye la pared con colliders alrededor del rectángulo. |
| Cuerpo partido | [src/systems/PortalClones.ts](../src/systems/PortalClones.ts) | `PortalClones.update / dispose` + puras `straddles`, `clipPlane` | Clon de la malla recortado al otro lado del portal. |
| Matemática del cruce | [src/math/portalMath.ts](../src/math/portalMath.ts) | `portalTransform`, `crossedPortal`, `makePortalFrame`, `frameMatrix`, `obliqueNearProjection`, `yawPitchFromDirection`, … | Puras, testables sin three.js de escena. |
| Matemática de colocación | [src/math/faceMath.ts](../src/math/faceMath.ts) | `axisOfNormal`, `snapUp`, `fitPortalOnFace`, `portalRect`, `rectsOverlap`, `subtractHoles` | Puras: caras alineadas a eje, rectángulo, bandas. |
| Debug | [src/systems/portalDebug.ts](../src/systems/portalDebug.ts) | `debugPortalView` (solo con `?portaldbg` en la URL) | Log de cámara/clip cada 500 ms. |
| Datos | [src/types/contracts.ts](../src/types/contracts.ts:135) | `PortalColor`, `PortalState`, `IPortalSystem`, `RayHit` | Tipos compartidos. |
| Constantes | [src/config.ts](../src/config.ts:3) | `PORTAL_WIDTH/HEIGHT/OFFSET/RECURSION`, `LAYER_AVATAR/VIEWMODEL` | Ajuste centralizado. |

### Diagrama G2 — Componentes del sistema

```mermaid
graph LR
    PS[PortalSystem]
    PS --> PV[PortalVisual]
    PS --> VW[PortalViews]
    PS --> HW[HostWalls]
    PS --> CL[PortalClones]
    PS --> PM["math/portalMath"]
    PS --> FM["math/faceMath"]
    HW --> FM
    VW --> PM
    CL --> PM
    PV --> PM
```

El `PortalSystem` es el único que "sabe" cómo se combinan las piezas; las
matemáticas viven en `src/math/` (puras y testadas por separado) y ninguna otra
capa del proyecto conoce el interior de este módulo — solo la interfaz
[`IPortalSystem`](../src/types/contracts.ts:139).

---

## Modelo de datos

[`PortalState`](../src/types/contracts.ts:135) es lo que el sistema guarda por
portal colocado:

| Campo | Significado |
|---|---|
| `color` | `'blue' \| 'orange'`; siempre se trabaja con un **par** (`isLinked()` exige ambos). |
| `position` | Centro del plano lógico, a `PORTAL_OFFSET` (0.01 m) **hacia afuera** de la superficie. |
| `normal` | Normal de la superficie (alineada a un eje; apunta fuera de la pared). |
| `up` / `right` | Ejes del marco local (`right = up × normal`). |
| `hostBody` | Cuerpo de la pared donde vive el portal (para `HostWalls`). |
| `surfaceId` | Id de la pared (para identificar la superficie entre piezas). |

[`PortalFrame`](../src/math/portalMath.ts:4) (en tres.js `Vector3`) es la misma
información como marco orthonormal; [`makePortalFrame()`](../src/math/portalMath.ts:15)
lo construye orthonormalizando `up` (con fallback si es paralelo a `normal`) y
deriva `right`. [`frameMatrix()`](../src/math/portalMath.ts:28) convierte el
marco en matriz 4×4 (`M_origen` / `M_destino`).

Constantes ([src/config.ts](../src/config.ts:3)): portal **1 × 2 m**
(`PORTAL_WIDTH × PORTAL_HEIGHT`), `PORTAL_OFFSET = 0.01` (constante acoplada en
3 lugares — ver "Puntos frágiles") y `PORTAL_RECURSION = 2` (niveles de la
recursión de la vista).

---

## Colocación de un portal (P1)

Secuencia completa, desde el clic hasta la pared reconstruida
([PortalSystem.place()](../src/systems/PortalSystem.ts:75),
[PortalGun.fire()](../src/gameplay/PortalGun.ts:51)):

```mermaid
sequenceDiagram
    participant U as Jugador (clic izq/der)
    participant PG as PortalGun
    participant PHY as PhysicsWorld
    participant PS as PortalSystem
    participant FW as math/faceMath
    participant VIS as PortalVisual
    participant BUS as EventBus
    participant HW as HostWalls
    U->>PG: firePrimary/fireSecondary (solo con pointer lock)
    PG->>PHY: raycast(ojo, dir, 100 m, excludeBody: player)
    PHY-->>PG: RayHit | null
    PG->>PS: place(color, hit, dir)
    PS->>PS: ¿hit.userData.portalable === true? ¿hit.body?
    PS->>FW: axisOfNormal(hit.normal) → eje ± (tol 1e-3)
    PS->>PHY: getBoxBounds(hit.body)
    PS->>FW: snapUp(dir, normal) → up
    PS->>FW: fitPortalOnFace(bounds, punto, eje, up, 1×2)
    PS->>PS: overlapsOtherPortal (mismo plano + solape, margen 0.05)
    alt alguna validación falla
        PS-->>PG: false (sin evento de colocación)
    end
    PS->>PS: PortalState: position = center + normal·PORTAL_OFFSET
    PS->>VIS: show(state) → marco + superficie visibles
    PS->>BUS: emit portal:placed { color }
    PS->>HW: syncHoles() → setHole(color, hostBody, state)
    PG->>BUS: emit gun:fired { color, placed } (siempre, suene o no)
```

Paso a paso:

1. **Raycast desde el ojo** ([PortalGun.fire()](../src/gameplay/PortalGun.ts:51)):
   `origin = player.eyePosition`, `dir = player.lookDirection()`, rango 100 m,
   con `excludeBody: player.body` (invariante: el rayo no se auto-intercepta).
   Solo se dispara con *pointer lock* activo
   ([PortalGun.update()](../src/gameplay/PortalGun.ts:41)).
2. **Superficie portalable**: `hit.userData.portalable === true`. La marca
   viaja en el `userData` del collider ([`BodyUserData`](../src/types/contracts.ts:66));
   las cajas fijas la toman del JSON del nivel (`BoxDef.portalable`).
3. **Normal alineada a eje** ([`axisOfNormal()`](../src/math/faceMath.ts:9)):
   la normal debe ser (casi) exactamente ±X, ±Y o ±Z (tolerancia 1e-3); de lo
   contrario no hay marco estable y la colocación se rechaza.
4. **Cotas de la caja** (`getBoxBounds`): la pared es un box; se necesita su
   `Bounds {min, max}` para ajustar el rectángulo.
5. **`up`** ([`snapUp()`](../src/math/faceMath.ts:25)): para paredes verticales
   (normal ±X/±Z) es `[0, 1, 0]`; para suelos/techos (normal ±Y) se toma la
   componente horizontal de la mirada y se "snapea" a ±X o ±Z (así el portal en
   el suelo apunta a donde miras).
6. **Ajuste del rectángulo** ([`fitPortalOnFace()`](../src/math/faceMath.ts:42)):
   la cara debe medir ≥ 2 m en `up` y ≥ 1 m en `right` (`ok`); el centro se
   *clampa* para que el rectángulo 1×2 quepa dentro de la cara (el punto de
   impacto puede quedar cerca de un borde).
7. **Anti-solape** ([`overlapsOtherPortal()`](../src/systems/PortalSystem.ts:227)):
   si el otro portal ya está en el **mismo plano** (mismo eje y signo,
   `|Δcenter| ≤ 1e-3`) y sus rectángulos se solapan (margen 0.05 m,
   [`rectsOverlap()`](../src/math/faceMath.ts:66) con
   [`portalRect()`](../src/math/faceMath.ts:75)), se rechaza. Los centros se
   comparan *en la superficie* (se descuenta `PORTAL_OFFSET`).
8. **Estado y visual**: se guarda el `PortalState` (posición con
   `+ normal·PORTAL_OFFSET`) y `PortalVisual.show()` pone el marco/borde y la
   superficie oscura en el marco
   ([PortalVisual.show()](../src/systems/PortalVisual.ts:28)).
9. **Evento**: `portal:placed { color }` (lo escucha `AudioSystem` entre otros).
10. **Hueco**: `syncHoles()` → `HostWalls.setHole(...)` reconstruye la pared
    (sección P2). Si no hay par completo, no hay hueco.

`remove(color)` ([PortalSystem.remove()](../src/systems/PortalSystem.ts:106))
hace lo inverso: borra el estado, oculta el visual y `syncHoles()` (con el par
roto, `clearHole` reactiva los colliders originales).

---

## Huecos en la pared (P2)

El motor no soporta colisión "a través de un portal"; la solución es **hacer un
hueco real** en la pared: se deshabilita el collider original y se reconstruye
la pared como piezas fijas alrededor del rectángulo, de modo que el cruce tenga
colisión natural del otro lado
([HostWalls](../src/systems/HostWalls.ts:22),
[`subtractHoles()`](../src/math/faceMath.ts:115)):

```mermaid
flowchart TD
    A["setHole(color, hostBody, state)"] --> B{"¿surfaceId en userData?<br/>¿normal alineada a eje?"}
    B -- no --> Z[devolver sin cambios]
    B -- sí --> C["Quitar el hueco previo de ese color<br/>(si estaba en otra pared) + rebuild de esa pared"]
    C --> D["Crear/registrar SurfaceReg<br/>{ original, bounds, axis, userData, holes: Map }"]
    D --> E["center = state.position − normal·PORTAL_OFFSET<br/>holes[color] = portalRect(center, axis, up, 1×2)"]
    E --> F["rebuild(surfaceId)"]
    F --> G{"¿holes.size === 0?"}
    G -- "sí (par roto)" --> H["setBodyEnabled(original, true)<br/>quitar piezas"]
    G -- no --> I["setBodyEnabled(original, false)"]
    I --> J["subtractHoles(bounds, axis, holes)<br/>(splitBoxAroundHole: 4 bandas por hueco)"]
    J --> K["Por cada Bounds: createBody fixed<br/>conservando portalable y surfaceId"]
```

Detalles:

- **`SurfaceReg`** ([HostWalls.ts:13](../src/systems/HostWalls.ts:13)): por
  `surfaceId` guarda el cuerpo original, sus cotas, el eje de la cara y el
  mapa `holes: color → Rect2` (una pared puede alojar a los dos portales).
- **`setHole`** ([HostWalls.setHole()](../src/systems/HostWalls.ts:30)): si
  ese color ya tenía hueco en *cualquier* pared, lo quita primero (un portal
  solo vive en un sitio); luego registra el rectángulo **en la superficie**
  (`position − normal·PORTAL_OFFSET`) y reconstruye.
- **`rebuild`** ([HostWalls.rebuild()](../src/systems/HostWalls.ts:85)):
  elimina las piezas anteriores; sin huecos → reactiva el collider original;
  con huecos → lo deshabilita y crea una pieza fija por `Bounds` de
  [`subtractHoles()`](../src/math/faceMath.ts:115). Cada pieza
  ([`splitBoxAroundHole()`](../src/math/faceMath.ts:87)) replica la pared en
  **4 bandas** alrededor del rectángulo (izq, der, arriba, abajo); varios
  huecos se combinan por `flatMap`.
- **`userData` heredado** (línea
  [HostWalls.ts:113](../src/systems/HostWalls.ts:113)): cada pieza conserva
  `portalable` y `surfaceId` de la pared original — invariante: sin eso no se
  podría colocar otro portal sobre los restos de la pared.
- **Ciclo de vida**: los huecos se crean al colocar y se eliminan al quitar
  (`clearHole`) o al romper el par (`syncHoles`); `dispose()` quita todas las
  piezas y reactiva todos los colliders originales
  ([HostWalls.dispose()](../src/systems/HostWalls.ts:76)).

---

## Cruce y teletransporte (P3)

### Detección por paso

[PortalSystem.update()](../src/systems/PortalSystem.ts:131) se llama **una vez
por paso fijo, después de `physics.step` y antes de los sensores**
(orden garantizado por [`Level.update()`](../src/levels/Level.ts:82)); para
cada entidad `tracked` (jugador y props con `canCross`):

```mermaid
sequenceDiagram
    participant LU as Level.update(dt)
    participant PU as PortalSystem.update
    participant PHY as PhysicsWorld
    participant PM as math/portalMath
    LU->>LU: captureState → preStep → physics.step
    LU->>PU: update(dt)  [solo si isLinked()]
    loop cada entidad tracked
        PU->>PHY: getPose(body).position → curr
        PU->>PM: crossedPortal(prev, curr, frameAzul, 1, 2)
        alt cruza azul → sale por naranja
            PU->>PU: teleport(e, azul, naranja, 'blue')
        else cruza naranja → sale por azul
            PU->>PU: teleport(e, naranja, azul, 'orange')
        end
        PU->>PU: tracked[e] = posición actual
    end
```

[`crossedPortal()`](../src/math/portalMath.ts:50): se evalúa la
[distancia con signo](../src/math/portalMath.ts:44) del punto al plano del
portal en el paso anterior (`s0`) y el actual (`s1`); hay cruce cuando
`s0 > 0 ≥ s1` —cambio de lado **en contra de la normal**: de la sala (lado
positivo, hacia donde apunta la normal) hacia el interior de la pared— y el
punto de intersección (`t = s0 / (s0 − s1)`, interpolado entre `prev` y
`curr`) cae dentro del rectángulo 1×2 (`|q·right| ≤ w/2 ∧ |q·up| ≤ h/2`).
Cada portal se evalúa por separado: cruzar el plano del azul (caminar hacia
su pared) teletransporta al otro lado del naranja, y viceversa.

### Transformación (conservando el momento)

```mermaid
flowchart TD
    A["teleport(e, f, out, entering)"] --> B["T = portalTransform(M_f, M_out)<br/>= M_out · Rot180 · M_f⁻¹"]
    B --> C["pos = transformPoint(T, pose.position)"]
    C --> D{"e.kind"}
    D -- "jugador, portal horizontal<br/>(|normal.y| < 0.5)" --> E["push = 0.35 m"]
    D -- "jugador, portal vertical" --> F["push = 0.95 m"]
    D -- "prop" --> G["push = 0.55 m"]
    E --> H["pos += out.normal · push"]
    F --> H
    G --> H
    H --> I{"physics.isDynamic(body)?"}
    I -- "sí (prop)" --> J["rotación premultiply(T)<br/>vel. lineal y angular transformadas<br/>setPose + setVelocity"]
    I -- "no (kinemático: jugador)" --> K["solo setPose(pos)<br/>orientación: Player.onTeleport"]
    J --> L["resetInterpolation()"]
    K --> L
    L --> M["onTeleport(T) si existe"]
    M --> N["emit portal:crossed { entityId, entering }"]
```

- **`T = M_destino · Rot180 · M_origen⁻¹`**
  ([`portalTransform()`](../src/math/portalMath.ts:32)): reexpresa puntos y
  direcciones del marco de entrada al de salida, rotando 180° sobre el eje
  vertical del portal (igual que al cruzar una puerta física: al salir vas
  "al revés"). La velocidad (lineal y angular en el caso dinámico) se
  transforma con la misma `T`: **se conserva el momento** — el objeto sale por
  el otro portal con la energía que traía.
- **Push anti-pegado** (constantes en
  [PortalSystem.ts:42](../src/systems/PortalSystem.ts:42)): tras la
  transformación se desplaza el objeto a lo largo de la normal de salida para
  no nacer dentro de la pared: 0.35 m (jugador, portal horizontal), 0.95 m
  (jugador, portal vertical — el cuerpo mide 1.2 m de alto y necesita salir
  más) y 0.55 m (prop).
- **Dinámico vs kinemático** ([`isDynamic`](../src/types/contracts.ts:95)): la
  prop lleva pose **y** rotación y velocidades transformadas; el jugador es
  kinemático — Rapier no rota su cuerpo —, así que solo se le mueve la
  posición y su orientación la reconstruye `Player.onTeleport` (abajo).
- **`resetInterpolation()`** siempre tras teletransportar: sin esto la malla
  se "estiraría" entre ambos portales durante el siguiente `syncMesh`
  (invariante).
- **Evento** `portal:crossed { entityId, entering }`.

### Reorientación del jugador

[`Player.onTeleport()`](../src/gameplay/Player.ts:85) recibe la misma `T`:
transforma su **velocidad** (para no "perder" el impulso) y su **dirección de
mirada** — la convierte a `yaw/pitch` con
[`yawPitchFromDirection()`](../src/math/portalMath.ts:70) — y marca
`grounded = false` (puede salir en el aire). El jugador "no ve" la
transformación de golpe: la primera persona sigue siendo coherente.

---

## Vista a través del portal (P4)

Cada portal es una "ventana": su superficie (un disco escalado a 1×2 m)
muestra un *render target* con la escena vista desde una **cámara virtual**.
Implementación en [PortalViews](../src/systems/portalViews.ts:68).

### Cámara virtual

[`virtualCameraWorld()`](../src/systems/portalViews.ts:24):

```
M_virtual = M_destino · Rot180 · M_origen⁻¹ · M_cámara
```

(es decir, `portalTransform(origen, destino) · M_cámara`), **seguido de una
reflexión** de la posición resultante sobre el plano del portal destino
(líneas [portalViews.ts:26-33](../src/systems/portalViews.ts:26)).
Geométricamente es el **espejo del jugador a través del par**, verificado en
[tests/systems/virtualCameraWorld.test.ts](../tests/systems/virtualCameraWorld.test.ts):
`T` lleva al jugador al punto opuesto del par (si está 3 m delante del origen,
`T` lo sitúa 3 m **detrás** de la pared del destino) y la reflexión lo devuelve
3 m **delante** del destino (lado sala), conservando la distancia y el offset
lateral. Su orientación es la de `T · M_cámara`: en la configuración
estándar (portales enfrentados, jugador en la sala) la cámara virtual queda
**frente al portal origen** —el mismo que el jugador está mirando, visto
desde el otro lado—. Por eso la vista de cada portal contiene al **mismo**
portal: es la base de la recursión autorreferencial (ver flujo de datos).

### Recorte: near oblicuo

El plano de recorte de la vista del color `c` es el plano del **otro**
portal (`blueClip = F_naranja`, `orangeClip = F_azul`), sesgado con
[`clipFrame()`](../src/systems/portalViews.ts:42):
`position − normal·PORTAL_OFFSET/2` —punto medio entre el plano lógico del
portal (+0.01 m) y la cara de la pared—.
[`obliqueNearProjection()`](../src/math/portalMath.ts:78) transforma ese
plano al espacio de la cámara virtual y:

- si la cámara virtual está del **lado pared** del plano
  (valor del plano en la cámara, `c.w`, < 0), inclina el plano *near* de la
  proyección hasta que coincide con el plano de recorte: se elimina la
  región entre la cámara y el plano (la pared cercana, que ocultanearía la
  vista) y se conserva todo lo que queda al otro lado;
- si está del lado sala (`c.w ≥ 0`), devuelve la proyección **sin tocar**
  (verificado en [tests/math/portalMath.test.ts](../tests/math/portalMath.test.ts):
  "cámara en el lado positivo → proyección idéntica").

En la configuración estándar (jugador en la sala del portal que mira; la
reflexión deja siempre a la cámara virtual del lado sala del otro portal) es
un *no-op*; protege las configuraciones donde el espejo del jugador cae
detrás de la pared destino.

### Recursión limitada: ping-pong

No hay retroalimentación infinita: hay **un par de `WebGLRenderTarget` por
color** (2 RT por color, 4 en total) y `PORTAL_RECURSION = 2` pasadas.
[`pingPong(index, pass)`](../src/systems/portalViews.ts:37) decide
`read = (index + pass) % 2` y `write = el otro`: cada pasada se **escribe**
en un RT del par y, al inicio de la siguiente pasada, la superficie muestra
el RT que el **mismo color** escribió en la pasada anterior (la recursión es
auto-referencial: cada portal se ve a sí mismo, no al otro — verificado en
[tests/systems/portalViews.test.ts](../tests/systems/portalViews.test.ts),
"las superficies muestran la textura de la pasada anterior"). En `pass 0` la
superficie se **reinicia a oscura** (`resetSurfaceMaterial`); cada nivel de
profundidad añade una iteración de la vista (la más profunda queda como el
color oscuro del reinicio).

[PortalViews.render()](../src/systems/portalViews.ts:82), por pasada:

```mermaid
sequenceDiagram
    participant LV as Level.render(alpha)
    participant PS as PortalSystem.renderViews
    participant VW as PortalViews.render
    participant VIS as PortalVisual
    participant RT as RT ping-pong (par por color)
    participant REN as Renderer.renderTo
    Note over LV: syncMesh(alpha) ya corrió
    LV->>PS: renderViews(renderer, camera)
    PS->>PS: clones.update(tracked, portals, renderer)  [P5]
    PS->>VW: render(camera, M_azul, M_naranja, clipNaranja, clipAzul)
    loop pass = 0 .. PORTAL_RECURSION−1
        VW->>VIS: pass 0 → superficies oscuras<br/>pass n → superficie = material(RT leída, pingPong)
        loop color ∈ {azul, naranja}
            VW->>VW: cam.matrixWorld = virtualCameraWorld(M_color, M_otro, M_cámara)
            VW->>VW: projection = obliqueNearProjection(..., clipFrame(destino))
            VW->>RT: write = pingPong(color, pass).write
            VW->>REN: renderTo(RT[write], cam)
        end
    end
    VW->>VIS: superficie = material(RT escrita en la última pasada)
```

Detalles de implementación:

- **Tamaño de RT** ([portalViews.ts:95-97](../src/systems/portalViews.ts:95)):
  `w/2 × w` (mitad del ancho de pantalla, aspect 1:2 igual al portal
  `PORTAL_ASPECT = 1/2`); se re-crea solo si cambia el tamaño.
- **Cámaras** ([`createCamera()`](../src/systems/portalViews.ts:204)): una por
  color, `matrixAutoUpdate = false` (se copia `matrixWorld` a mano),
  `fov/near/far` copiados de la cámara del jugador, **capas**: ve la escena +
  el `LAYER_AVATAR` (te ves a ti mismo al mirar por el portal) pero **no** el
  `LAYER_VIEWMODEL` (no se ve tu arma dentro del portal).
- **Materiales de superficie** ([`ensureMaterial()`](../src/systems/portalViews.ts:160)):
  un `ShaderMaterial` por color que muestre `map` (el RT); el shader es un
  `texture2D` + `colorspace_fragment` (sRGB).
- **Sin par enlazado**: `render()` con un portal `null` →
  [`resetSurfaces()`](../src/systems/portalViews.ts:130) (superficies oscuras)
  y sin vistas, sin cruce y sin huecos.
- **`renderInto`** ([portalViews.ts:177](../src/systems/portalViews.ts:177))
  termina en `Renderer.renderTo(target, cam)` (fachada de Three.js, guarda y
  restaura el target).

Flujo de datos final (con `PORTAL_RECURSION = 2`):

```mermaid
graph TD
    subgraph P0["pass 0 (superficies oscuras)"]
        W1["azul escribe blueRT1"]
        W0["naranja escribe orangeRT0"]
    end
    subgraph P1["pass 1 (superficie = RT de la pass anterior)"]
        W3["azul escribe blueRT0<br/>(contiene la sup. naranja → orangeRT0)"]
        W2["naranja escribe orangeRT1<br/>(contiene la sup. azul → blueRT1)"]
    end
    W1 --> W3
    W0 --> W3
    W1 --> W2
    W0 --> W2
    W3 --> F1["Superficie AZUL final"]
    W2 --> F0["Superficie NARANJA final"]
```

---

## Cuerpo partido — clones con clipping (P5)

Mientras la malla de una entidad solapa el plano de un portal, se ve
parcialmente en cada lado: la parte que ya pasó "sale" por el otro portal como
un **clon** de la malla, y el original y el clon se recortan cada uno a su lado
([PortalClones](../src/systems/PortalClones.ts:53)). Solo aplica a entidades
con malla y `canCross` (hoy: la prop; el jugador no tiene `mesh`, se omite).

```mermaid
stateDiagram-v2
    [*] --> Fuera
    Fuera --> Activo : "straddles(pos, CUBE_RADIUS, f, 1, 2) = true"<br/>activate: clone = T · matrixWorld<br/>materiales clonados; clippingPlanes [P_out]<br/>originales: clippingPlanes [P_in]
    Activo --> Activo : refresh cada frame:<br/>clone.matrix = T · matrixWorld
    Activo --> Fuera : "straddles = false"<br/>deactivate: clippingPlanes = null (originales),<br/>clone fuera de escena, dispose de materiales clonados
```

- **Detección** ([`straddles()`](../src/systems/PortalClones.ts:19)): esfera
  `CUBE_RADIUS = 0.52` (semidiagonal del cubo de 0.6 m) vs plano + rectángulo
  ampliado `radius`: `|distancia con signo| < r` **y** la proyección
  lateral/vertical dentro de `w/2 + r × h/2 + r`. Requiere el par completo
  (`straddled` recorre ambos colores).
- **Activación** ([`activate()`](../src/systems/PortalClones.ts:104)):
  `clone = mesh.clone()` (comparte geometría), `matrixAutoUpdate = false` y
  `matrix = T · matrixWorld` (con `T = portalTransform` entrada→salida). Los
  **materiales se clonan** (cada material original, una sola vez): el clon usa
  los clonados con `clippingPlanes = [P_out]` (conserva el lado **delante**
  del portal de salida) y los originales pasan a `clippingPlanes = [P_in]`
  (el otro lado). Planos con [`clipPlane()`](../src/systems/PortalClones.ts:32)
  (convención three: distancia con signo > 0 = delante).
- **Refresco** ([`refresh()`](../src/systems/PortalClones.ts:155)): cada frame
  se recalcula `clone.matrix = T · matrixWorld` (la malla original se mueve
  con `syncMesh`).
- **Desactivación** ([`deactivate()`](../src/systems/PortalClones.ts:163)):
  `clippingPlanes = null` en los originales, el clon se retira de la escena y
  se **disposean solo los materiales clonados** (la geometría es compartida:
  no se toca).
- **Orden de llamada (invariante)**: `PortalClones.update` corre **después de
  `syncMesh(alpha)`** (usa `matrixWorld` interpolado) y **antes de las pasadas
  de vistas**: [`Level.render()`](../src/levels/Level.ts:93) →
  `syncMesh` → `portals.renderViews` → (dentro de
  [`PortalSystem.renderViews()`](../src/systems/PortalSystem.ts:186),
  `clones.update` y luego `views.render`). Las vistas necesitan que el clon
  ya esté recortado para que aparezca dentro del RT.
- Exige `Renderer.localClippingEnabled = true` (lo activa la fachada).

---

## Geometría del cruce (P6)

Dibujo estático de los elementos que intervienen en el cruce y en la vista
(fuentes: [portalMath.ts](../src/math/portalMath.ts:15),
[PortalSystem.place()](../src/systems/PortalSystem.ts:75)):

```text
                      up (u)
                        │
        ┌───────────────┼───────────────┐
        │               │               │   rectángulo w × h  (1 × 2 m)
        │               · center        │   en el plano del portal
        │               │               │
        └───────────────┼───────────────┘
                        │
                      right (r = u × n)

  normal (n) ──────────►  perpendicular al plano, apunta fuera de la pared.

  La superficie de la pared está a distancia PORTAL_OFFSET (0.01 m)
  del plano lógico; el plano vive "hacia afuera":
  position = center_sobre_la_pared + n · PORTAL_OFFSET.

  Marco:  M = makeBasis(right, up, normal) + position      (frameMatrix)

  Cruce:    T = M_destino · Rot180(Y) · M_origen⁻¹         (portalTransform)
            pose' = T · pose,  vel' = T · vel  (conserva el momento)

  Vista:    M_virtual = M_destino · Rot180 · M_origen⁻¹ · M_cámara
            (+ reflexión de la posición sobre el plano destino)
            near oblicuo → plano del portal destino (clipFrame)
```

- **Cruzar** aplica `T` a la pose y a la velocidad; el push anti-pegado corre
  a lo largo de `n` de salida (0.35/0.95 jugador, 0.55 prop).
- **Mirar** aplica la misma `T` a la cámara del jugador y refleja la posición
  sobre el plano destino; el near oblicuo recorta la región de la cámara
  virtual. `Rot180` es sobre el eje `up` del marco (vertical del portal).

---

## Debug de portales

Agrega `?portaldbg` a la URL (p. ej. `/#game?portaldbg`):
[`debugPortalView()`](../src/systems/portalDebug.ts:9) loguea **cada 500 ms**
por cada portal: posición y adelante de la cámara virtual, posición del
jugador, y los datos del plano de clip (posición/normal del destino y
`c.w` → `CLIP`/`SIN-CLIP`). Sin el flag la función devuelve sin coste. Es la
herramienta de referencia para depurar la vista (cámara virtual errada, clip
al revés, etc.).

---

## API pública

Referencia de la API de las clases del módulo (constructor + métodos; no línea
a línea). Los tipos canónicos están en
[src/types/contracts.ts](../src/types/contracts.ts:135).

| Clase | Constructor | API notable |
|---|---|---|
| [`PortalSystem`](../src/systems/PortalSystem.ts:54) | `new PortalSystem({ physics, bus, renderer })` | `place(color, hit, viewDir) → boolean`; `remove(color)`; `get(color)`; `isLinked()`; `track(e) / untrack(e)`; `update(dt)`; `renderViews(renderer, camera)`; `dispose()` |
| [`PortalVisual`](../src/systems/PortalVisual.ts:20) | `new PortalVisual(scene)` | `show(state)`; `hide(color)`; `setSurfaceMaterial(color, mat)`; `resetSurfaceMaterial(color)`; `getSurface(color)`; `setVisible(color, v)`; `dispose()` |
| [`PortalViews`](../src/systems/portalViews.ts:68) | `new PortalViews(renderer, visual)` | `render(camera, blue, orange, blueClip, orangeClip, passes?)`; `resetSurfaces()`; `dispose()` |
| [`HostWalls`](../src/systems/HostWalls.ts:22) | `new HostWalls(physics)` | `setHole(color, host, state)`; `clearHole(color)`; `dispose()` |
| [`PortalClones`](../src/systems/PortalClones.ts:53) | `new PortalClones()` | `update(entities, portals, renderer)`; `dispose(renderer)` |

Funciones puras (sin estado; la referencia completa es el propio módulo):

| Módulo | Funciones |
|---|---|
| [portalMath.ts](../src/math/portalMath.ts) | `makePortalFrame` ([:15](../src/math/portalMath.ts:15)), `frameMatrix` ([:28](../src/math/portalMath.ts:28)), `portalTransform` ([:32](../src/math/portalMath.ts:32)), `transformPoint` ([:36](../src/math/portalMath.ts:36)), `transformDirection` ([:40](../src/math/portalMath.ts:40)), `signedDistance` ([:44](../src/math/portalMath.ts:44)), `crossedPortal` ([:50](../src/math/portalMath.ts:50)), `directionFromYawPitch` ([:65](../src/math/portalMath.ts:65)), `yawPitchFromDirection` ([:70](../src/math/portalMath.ts:70)), `obliqueNearProjection` ([:78](../src/math/portalMath.ts:78)) |
| [faceMath.ts](../src/math/faceMath.ts) | `axisOfNormal` ([:9](../src/math/faceMath.ts:9)), `faceBasis` ([:20](../src/math/faceMath.ts:20)), `snapUp` ([:25](../src/math/faceMath.ts:25)), `fitPortalOnFace` ([:42](../src/math/faceMath.ts:42)), `rectsOverlap` ([:66](../src/math/faceMath.ts:66)), `portalRect` ([:75](../src/math/faceMath.ts:75)), `splitBoxAroundHole` ([:87](../src/math/faceMath.ts:87)), `subtractHoles` ([:115](../src/math/faceMath.ts:115)) |
| [PortalClones.ts](../src/systems/PortalClones.ts) | `CUBE_RADIUS` ([:10](../src/systems/PortalClones.ts:10)), `straddles` ([:19](../src/systems/PortalClones.ts:19)), `clipPlane` ([:32](../src/systems/PortalClones.ts:32)) |
| [portalViews.ts](../src/systems/portalViews.ts) | `virtualCameraWorld` ([:24](../src/systems/portalViews.ts:24)), `pingPong` ([:37](../src/systems/portalViews.ts:37)), `clipFrame` ([:42](../src/systems/portalViews.ts:42)), `PORTAL_ASPECT` ([:66](../src/systems/portalViews.ts:66)) |
| [portalDebug.ts](../src/systems/portalDebug.ts) | `debugPortalView` ([:9](../src/systems/portalDebug.ts:9)) |

---

## Puntos frágiles e invariantes del módulo

Si se rompen, el sistema se corrompe **silenciosamente**:

1. **Orden del render** ([`Level.render()`](../src/levels/Level.ts:93)):
   `syncMesh(alpha)` → `clones.update` (dentro de `renderViews`) → `views.render`
   → `renderer.render`. Los clones leen `matrixWorld` interpolado y las vistas
   necesitan verlos recortados.
2. **`resetInterpolation()` tras todo teletransporte** (más
   [`Player.onTeleport()`](../src/gameplay/Player.ts:85)): sin esto la malla se
   "estira" entre ambos portales en el siguiente `syncMesh`.
3. **Piezas de `HostWalls` conservan `portalable` y `surfaceId`**
   ([HostWalls.ts:113](../src/systems/HostWalls.ts:113)): si no, no se pueden
   colocar portales sobre los restos de la pared reconstruida.
4. **`PORTAL_OFFSET` está acoplada en 3 lugares** que deben compensarla:
   [`config.ts:5`](../src/config.ts:5) (definición),
   [`HostWalls.setHole()`](../src/systems/HostWalls.ts:57) (−offset, hueco en
   la superficie), [`clipFrame()`](../src/systems/portalViews.ts:42) (−offset/2,
   plano de recorte) y [`overlapsOtherPortal()`](../src/systems/PortalSystem.ts:237)
   (−offset, comparación de rectángulos). Cambiar el valor sin compensar los
   cuatro desplaza huecos/vistas respecto al plano lógico.
5. **El cruce se evalúa después de `physics.step` y antes de los sensores**
   (orden de [`Level.update()`](../src/levels/Level.ts:82)); si se mueve, el
   cruce usa poses de un paso anterior o se pierde contra los sensores.
6. **`crossedPortal` solo cuenta el cruce contra la normal** (`s0 > 0 ≥ s1`:
   de la sala al interior de la pared); cada portal se evalúa por separado.
   Orientar mal un portal (normal "hacia adentro") rompería la detección: la
   normal siempre debe apuntar fuera de la pared.
7. **El jugador es kinemático**: el teletransporte solo le mueve la posición;
   la orientación y la velocidad las reconstruye `onTeleport`. Moverle
   rotación por la física duplicaría/contradice la orientación de la primera
   persona.
8. **Geometría del clon es compartida**: `deactivate` **no** hace `dispose` de
   geometrías (son las de la malla original); solo de los materiales
   clonados.
9. **Cámaras virtuales**: `matrixAutoUpdate = false` (se copia `matrixWorld`
   a mano) y capas `LAYER_AVATAR` sí / `LAYER_VIEWMODEL` no; sin eso se ve la
   arma dentro del portal o no se ve el avatar.
10. **Sin par enlazado no hay nada**: `!isLinked()` → superficies oscuras,
    sin cruce, sin huecos, sin clones. Todo el módulo está condicionado al
    par completo azul+naranja.

---

## Requisitos del plan original (sección 4 del plan) — estado

El plan definía **comportamientos que el módulo debe cumplir**; el enfoque de
implementación era criterio del equipo. Todos están implementados:

1. **Vista a través del portal**: cada portal muestra la vista desde el otro
   lado (cámara virtual renderizada a textura), recortando la geometría que
   queda detrás del portal. Recursión limitada y configurable
   (`PORTAL_RECURSION = 2` en [src/config.ts](../src/config.ts)); el plan
   pedía 1-2 niveles en el MVP. ✅
2. **Cámara virtual**: la vista es la cámara del jugador transformada por la
   transformación relativa entre ambos portales, rotada 180° sobre el eje
   vertical del portal. Relación de referencia:
   `M_virtual = M_destino · Rot180 · inverse(M_origen) · M_cámara`
   (ver [virtualCameraWorld()](../src/systems/portalViews.ts:24), con la
   reflexión adicional sobre el plano destino). ✅
3. **Detección de cruce**: un objeto cruza cuando cambia de lado del plano del
   portal entre dos pasos de física (por el signo de la proyección de su
   posición sobre la normal del portal, con la intersección dentro del
   rectángulo; [crossedPortal()](../src/math/portalMath.ts:50)). ✅
4. **Transformación al cruzar**: posición, orientación y velocidad se
   reexpresan del marco de un portal al del otro, **conservando el momento**
   ([portalTransform()](../src/math/portalMath.ts:32)). ✅
5. **Colisión a través del portal**: el motor no lo soporta de forma nativa.
   Implementación elegida: **huecos reales en la pared** — al colocar un
   portal se deshabilita el collider original y la pared se reconstruye como
   piezas fijas alrededor del rectángulo del portal, de modo que el motor
   provee colisión del otro lado de forma natural (sin colliders duplicados a
   mano); ver [HostWalls](../src/systems/HostWalls.ts:22). ✅
6. **Cuerpo partido**: durante el cruce, el objeto se ve parcialmente en cada
   lado, mediante un clon de la malla recortado con *clipping planes*
   ([PortalClones](../src/systems/PortalClones.ts:53)). ✅

---

## Tests del módulo

Los tests reflejan el módulo (fakes de render inyectados; Rapier real en
WASM para lo físico):

- Matemática pura: [tests/math/portalMath.test.ts](../tests/math/portalMath.test.ts),
  [tests/math/faceMath.test.ts](../tests/math/faceMath.test.ts).
- Colocación y huecos: [tests/systems/PortalSystem.test.ts](../tests/systems/PortalSystem.test.ts),
  [tests/systems/PortalSystemHoles.test.ts](../tests/systems/PortalSystemHoles.test.ts),
  [tests/systems/HostWalls.test.ts](../tests/systems/HostWalls.test.ts).
- Cruce con Rapier real: [tests/systems/PortalSystemCrossing.test.ts](../tests/systems/PortalSystemCrossing.test.ts),
  [tests/systems/PlayerCrossing.test.ts](../tests/systems/PlayerCrossing.test.ts).
- Vistas sin WebGL: [tests/systems/portalViews.test.ts](../tests/systems/portalViews.test.ts),
  [tests/systems/virtualCameraWorld.test.ts](../tests/systems/virtualCameraWorld.test.ts),
  [tests/systems/pingPong.test.ts](../tests/systems/pingPong.test.ts),
  [tests/systems/PortalVisual.test.ts](../tests/systems/PortalVisual.test.ts).
- Cuerpo partido: [tests/systems/PortalClones.test.ts](../tests/systems/PortalClones.test.ts).
- Fakes compartidos: [tests/utils/portalTestFakes.ts](../tests/utils/portalTestFakes.ts).
