# Plan del proyecto: recreación académica 3D tipo Portal (web)

Documento de trabajo para el equipo: define el alcance, la arquitectura y las fases del
proyecto con sus criterios de aceptación. La meta final es un nivel jugable en el
navegador, publicado como sitio estático en GitHub Pages.

---

## 1. Stack

| Función | Herramienta | Nota |
|---|---|---|
| Render 3D | **Three.js** | Alternativa: Babylon.js. |
| Física | **Rapier** (`@dimforge/rapier3d-compat`, WASM) | Incluye controlador de personaje kinemático (útil para el jugador). Alternativa más simple: cannon-es. |
| Build | **Vite** + **TypeScript** (ESM) | Salida estática en `dist/`. (El plan inicial contemplaba JS; se implementó en TypeScript.) |
| Controles FPS | **Pointer Lock API** | Nativa, sin librerías. |
| Niveles | **JSON** de cajas (datos) | Geometría tipo cajas; `glTF` preparado vía AssetLoader. |
| Audio | **Web Audio API** (sin librerías) | Implementado: SFX, loops y ambiente. |
| Texturas | **Procedurales** (CanvasTexture + ruido fBm) | Albedo y normal maps generados por código. |
| Assets | CC0: Kenney, Freesound | Sin material de Valve. |

### Restricciones de despliegue (GitHub Pages)

- 100 % cliente: HTML, JS, WASM y assets estáticos.
- **No se pueden configurar cabeceras HTTP** (COOP/COEP) → sin `SharedArrayBuffer` →
  **sin multihilo en WASM**. Rapier corre en un solo hilo; es suficiente.
- Por eso se usa `rapier3d-compat` (WASM incrustado en el JS) para evitar problemas de
  tipo MIME.
- La base del sitio se controla con la variable `BASE_PATH` en `vite.config.ts`
  (el workflow la fija a `/<repositorio>/` al desplegar en Pages).
- Límites: ~1 GB por repositorio, 100 MB por archivo, ~100 GB/mes de ancho de banda.
- Optimizar peso en fases tardías: texturas WebP/KTX2, glTF con Draco o meshopt.
- Solo assets propios o CC0 (repositorio público, plan gratuito).

---

## 1b. Estado actual (diciembre 2026)

Fases **0–8 (MVP) completadas** y parte de la **9** en marcha. Resumen de lo
implementado respecto al plan original:

- **Núcleo**: game loop de paso fijo a 60 Hz con interpolación, bus de eventos,
  `SceneManager` con estados (menú, juego, pausa, créditos, selector, ajustes,
  victoria, muerte).
- **Sistemas**: fachadas de Render (Three.js) y Física (Rapier), entrada con
  Pointer Lock, **portales** (render a textura, cámara virtual, recorte oblicuo,
  recursión), y **audio** (Web Audio, SFX + loops + ambiente).
- **Gameplay**: jugador FPS, portal gun, cubo agarrable que cruza portales
  conservando el momento, botón + puerta por eventos, zona de salida, agua
  tóxica letal y muerte con reinicio.
- **Niveles**: 5 niveles encadenados cargados desde JSON, con dificultad
  progresiva (el 5 obliga a usar el impulso por portales). Selector de niveles
  con progreso guardado en `localStorage`.
- **Computación visual**: sombras dinámicas (PCFSoft), post-procesado con **bloom**,
  tone mapping ACES, y **texturas procedurales** (albedo + normal maps con ruido
  fBm) con PBR por superficie.
- **UI**: todas las pantallas con la estética del juego; HUD con mira e
  indicadores de portal.

**Trabajo pendiente (hoja de ruta):** modelos glTF reales (AssetLoader listo),
más niveles/variedad de mecanismos, verificación del despliegue online y pruebas
multi-navegador, y optimización de peso de assets.

---

## 2. Arquitectura en capas

Cada capa solo depende de la que está debajo.

```
+---------------------------------------------------------------+
| GAMEPLAY   Jugador | Props | Mecanismos | Portal gun           |
+---------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------+
| SISTEMAS   Entrada | Física (Rapier) | Render (Three.js) |     |
|            Portales | (Audio)                                  |
+---------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------+
| NÚCLEO     Game loop | Escenas | Bus de eventos | Assets       |
+---------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------+
| DATOS      Niveles (JSON + glTF) | Modelos | Texturas y audio  |
+---------------------------------------------------------------+
```

```mermaid
graph TD
    subgraph GAMEPLAY["GAMEPLAY"]
        g1[Jugador]
        g2[Props]
        g3[Mecanismos]
        g4[Portal gun]
    end
    subgraph SISTEMAS["SISTEMAS"]
        s1[Entrada]
        s2[Física]
        s3[Render]
        s4[Portales]
    end
    subgraph NUCLEO["NÚCLEO"]
        n1[Game loop]
        n2[Escenas]
        n3[Bus de eventos]
        n4[Assets]
    end
    subgraph DATOS["DATOS"]
        d1[Niveles JSON]
        d2[Modelos glTF]
    end
    GAMEPLAY --> SISTEMAS
    SISTEMAS --> NUCLEO
    NUCLEO --> DATOS
    s4 -. "escucha" .-> n3
```

### Reglas que mantienen el orden

1. **Dependencias hacia abajo**, nunca al revés.
2. **Comunicación por eventos** para gameplay: un botón emite un evento y la puerta lo
   escucha, sin referencias directas entre entidades. El bus **no** se usa para datos
   por fotograma.
3. **Paso fijo para la física**: la simulación avanza a 60 Hz (acumulador) y el render
   interpola entre pasos. Es clave para que el cruce de portales sea estable.
4. **Portales como sistema aislado**: reutiliza Física y Render, pero ningún otro módulo
   conoce su lógica interna.
5. **Niveles como datos**: el JSON define props, botones y puertas; el glTF aporta la
   geometría. Agregar un nivel no requiere tocar código.
6. **Audio** (fase 9) es un módulo más de Sistemas que escucha el bus de eventos.

### Estructura de carpetas (ya creada)

```
src/
  core/        núcleo: game loop, escenas, eventos, assets
  systems/     entrada, física, render, portales, audio
  gameplay/    jugador, props, mecanismos, portal gun
  levels/      carga de niveles y datos (JSON)
public/        models/, textures/, audio/
```

---

## 3. Responsabilidades por capa

Descripción de lo que cada capa debe ofrecer. El diseño interno (clases, funciones,
estructura) es criterio del equipo.

- **Núcleo**
  - *Game loop*: la simulación avanza a un paso constante (60 Hz) desacoplado del
    render, que recibe un factor de interpolación para suavizar.
  - *Escenas / estados*: el juego tiene estados (menú, juego, pausa) intercambiables,
    con ciclo de vida claro (entrar, actualizar, renderizar, salir).
  - *Bus de eventos*: mecanismo publicar/suscribir para la comunicación entre módulos
    de gameplay.
  - *Assets*: carga de recursos a partir de un manifiesto, con caché.
- **Sistemas**
  - *Render*: fachada de la librería 3D (escena, cámara, redimensionado, dibujar).
  - *Física*: fachada del motor (paso de simulación, crear cuerpos, raycasts).
  - *Entrada*: estado de teclado y ratón; captura de la cámara con Pointer Lock.
  - *Portales*: colocación, vista y cruce (sección 4).
  - *Audio* (fase 9): sonidos en respuesta a eventos.
- **Gameplay**
  - *Jugador*: personaje en primera persona con movimiento, salto y mirada.
  - *Props*: objetos que se pueden agarrar y soltar (cubos).
  - *Mecanismos*: botones y puertas que se comunican por eventos.
  - *Portal gun*: dispara y coloca los portales.
- **Niveles**
  - Carga el nivel desde datos (JSON + geometría), crea sus entidades y libera todo
    (cuerpos, mallas, listeners) al descargarse.

### Patrones de diseño recomendados

| Patrón | Aplicar en | Para qué |
|---|---|---|
| Game loop (paso fijo) | núcleo | Física estable a 60 Hz, render interpolado. |
| State | estados del juego | Menú, juego y pausa como estados intercambiables. |
| Observer (pub/sub) | bus de eventos | Desacopla botón → puerta. |
| Facade / Adapter | física y render | Envuelven a las librerías; cambiar de librería toca un solo módulo. |
| Composición sobre herencia | entidades | Cada entidad une un cuerpo de física y una malla; jerarquías poco profundas. |
| Factory + registro | carga de niveles | Crea entidades desde datos (`"type": "button"` → botón). |
| Inyección de dependencias | todo el proyecto | Pasar dependencias por constructor. |

**Evitar:** singletons globales, entidades que se referencian entre sí directamente,
lógica de gameplay dentro del render o de la física.

---

## 4. Sistema de portales (el módulo más complejo)

Vive íntegramente en un módulo aislado de la capa de Sistemas. Estos son los
**comportamientos que debe cumplir**; el enfoque de implementación es criterio del
equipo.

1. **Vista a través del portal**: cada portal muestra la vista desde el otro lado
   (por ejemplo, una segunda cámara renderizada a textura), recortando la geometría
   que queda detrás del portal. Recursión limitada: 1-2 niveles en el MVP y 2-3 en la
   versión completa.
2. **Cámara virtual**: la vista es la cámara del jugador transformada por la
   transformación relativa entre ambos portales, rotada 180° sobre el eje vertical del
   portal. Relación de referencia:
   `M_virtual = M_destino · Rot180 · inverse(M_origen) · M_cámara`.
3. **Detección de cruce**: un objeto cruza cuando cambia de lado del plano del portal
   entre dos pasos de física (por ejemplo, por el signo de la proyección de su
   posición sobre la normal del portal).
4. **Transformación al cruzar**: posición, orientación y velocidad se reexpresan del
   marco de un portal al del otro, **conservando el momento**.
5. **Colisión a través del portal**: el motor no lo soporta de forma nativa; mientras
   un cuerpo atraviesa hay que gestionar la colisión con la pared que contiene el
   portal y proveer colisión del otro lado (por ejemplo, con colliders duplicados).
6. **Cuerpo partido**: durante el cruce, el objeto debe verse parcialmente en cada
   lado.

---

## 5. Definición de MVP

Un nivel jugable, desplegado en GitHub Pages, con:

- Jugador FPS con movimiento, salto y mirada con ratón.
- Portal gun que coloca dos portales enlazados (azul y naranja) en superficies válidas.
- Vista a través de los portales con perspectiva correcta (recursión de 1 a 2 niveles).
- Cruce de portales del jugador **y** de un cubo, conservando el momento.
- Un cubo agarrable, un botón y una puerta (el cubo sobre el botón abre la puerta).
- Una salida de nivel que muestra un mensaje de victoria.
- Mira (crosshair) e indicador del color de cada portal colocado.

**Fuera del MVP:** audio completo, múltiples niveles, menús elaborados, efectos
avanzados, progreso guardado.

---

## 6. Plan por fases

Cada fase termina en algo ejecutable y verificable. **No avanzar a la siguiente fase
sin cumplir su criterio de aceptación.** Las fases 1-8 forman el **MVP**; la fase 9 en
adelante completa el proyecto.

Cada fase lista las **acciones a lograr**; cómo implementarse es criterio del equipo,
dentro de las reglas de la sección 2.

### Fase 0 — Preparación del repositorio ✅ (completada)

- [x] Repositorio público con licencia y `README` inicial (créditos y política de
  assets CC0).
- [x] Proyecto con Vite, con las librerías de render y física instaladas.
- [x] Estructura de carpetas por capas.
- [x] Despliegue configurado: `base` de Vite y workflow de GitHub Actions que publica
  el build en Pages al hacer push a `main`.
- [x] Escena de verificación con un cubo girando (y validación del WASM del motor de
  física en consola).

**Aceptación:** la URL pública de GitHub Pages muestra el cubo girando. *(Pendiente de
verificar online: el código está en `dev`; se despliega al mergear a `main` con Pages
activado con fuente "GitHub Actions".)*

### Fase 1 — Núcleo

Acciones:

- Implementar el game loop: la simulación avanza a paso constante (60 Hz)
  desacoplada del render, que recibe un factor de interpolación.
- Implementar el mecanismo de comunicación por eventos entre módulos.
- Implementar la carga de assets con manifiesto y caché.
- Implementar el cambio de estados del juego (menú, juego, pausa) con una escena de
  prueba.

**Aceptación:** la simulación avanza a 60 Hz aunque el render varíe; la escena de
prueba se carga y se descarga sin errores.

### Fase 2 — Sistemas base

Acciones:

- Fachada de render que encapsula la librería 3D: escena, cámara y redimensionado.
- Fachada de física que encapsula el motor: paso de simulación, creación de cuerpos y
  raycasts.
- Manejo de entrada: estado del teclado y captura de la cámara con Pointer Lock.
- Entidad base que une un cuerpo de física con una malla visual, interpolada entre
  pasos.

**Aceptación:** cajas dinámicas caen y colisionan; sus mallas siguen a los cuerpos sin
saltos visibles.

### Fase 3 — Jugador FPS

Acciones:

- Jugador en primera persona: caminar, saltar, subir pendientes y escalones sin
  atravesar geometrías.
- Mirada con ratón con límite de cabeceo.
- Sala de pruebas: suelo, paredes, rampa y escalón.

**Aceptación:** el jugador camina sin atravesar paredes ni vibrar en rampas y
escalones; el ratón se captura y se libera con `Esc`.

### Fase 4 — Niveles como datos

Acciones:

- Esquema de datos (JSON) del nivel: geometría, punto de aparición, props, mecanismos
  y salida.
- Carga del nivel que genera sus entidades desde los datos, sin tocar código para
  agregar un nivel nuevo.
- Geometría del nivel empezando con primitivas y luego con modelos glTF (con sus
  colliders).
- Marca de las superficies válidas para portales.
- Carga y descarga del nivel que libera sus recursos (cuerpos, mallas, listeners).

**Aceptación:** una sala completa se carga desde JSON y se puede recorrer; cargar y
descargar el nivel no deja fugas.

### Fase 5 — Portales: vista

Acciones:

- Colocar un portal sobre una superficie válida (posición, normal y orientación
  alineadas a la pared).
- Validar el lugar: superficie válida, espacio suficiente, sin solaparse con el otro
  portal.
- Enlazar los dos portales y mostrar el marco/borde de cada uno.
- Cámara virtual con la vista del otro lado (sección 4, punto 2).
- Renderizar la vista de cada portal a una textura aplicada a su superficie.
- Recorte para que no se vea la geometría detrás del portal.
- Recursión de portales limitada y configurable (1, luego 2-3).

**Aceptación:** al moverse frente a un portal, la vista del otro lado mantiene la
perspectiva correcta, sin geometría detrás del portal ni artefactos en los bordes.

### Fase 6 — Portales: cruce y colisión

Acciones:

- Detectar el cruce de un portal entre pasos de física.
- Transformar la posición, orientación y velocidad de lo que cruza, conservando el
  momento.
- Reorientar al jugador al salir (corregir el roll, gravedad hacia abajo).
- Gestionar la colisión con la pared mientras un cuerpo atraviesa y proveer colisión
  del otro lado (sección 4, punto 5).
- Evitar rebotes de teletransporte (enfriamiento corto o comprobación de dirección).
- Mostrar el objeto parcialmente a cada lado durante el cruce.

**Aceptación:** el jugador atraviesa sin salto visible ni quedar atascado; caer por un
portal en el suelo sale por un portal en la pared con la velocidad correspondiente.

### Fase 7 — Portal gun, props y mecanismos

Acciones:

- Portal gun: disparo por ray (clic izquierdo = azul, clic derecho = naranja).
- Cubo agarrable, sostenido delante de la cámara.
- Props que atraviesan portales conservando el momento.
- Botón (sensor de presión) y puerta, comunicados por eventos.
- Salida de nivel que notifica la completación.

**Aceptación:** el cubo sobre el botón abre la puerta; el cubo y el jugador atraviesan
portales sin perder el momento.

### Fase 8 — Cierre del MVP

Acciones:

- Un nivel con un puzle simple que use portales, cubo, botón y puerta.
- HUD mínimo: mira e indicador de los portales colocados.
- Pantallas básicas de inicio y de pausa.
- Mensaje de victoria al completar el nivel.
- Revisión de rendimiento (60 fps estables; reducir la recursión si hace falta) y de
  peso de assets.
- Despliegue final en GitHub Pages y actualización del `README`.

**Aceptación (MVP completo):** desde la URL pública se puede iniciar, resolver el nivel
usando portales y ver la pantalla de victoria.

### Fase 9 — Versión completa (post-MVP)

- Varios niveles (5-8) con dificultad progresiva y un selector de niveles.
- Audio: pasos, disparo, apertura/cierre de portales, botón y puerta, en respuesta a
  eventos.
- Más mecanismos y objetos (plataformas móviles, otros tipos de botón, objetos que
  atraviesan portales en movimiento).
- Superficies que no admiten portales y material distinto para marcarlas.
- Efectos visuales: borde animado del portal, partículas y transiciones.
- Menú completo y ajustes (sensibilidad, FOV, volumen, calidad gráfica).
- Progreso guardado localmente (con manejo seguro de errores).
- Optimización: texturas comprimidas (KTX2/WebP), modelos optimizados (Draco o
  meshopt), reutilización de objetos y límite de recursión adaptable.

### Fase 10 — Calidad y cierre

- Pruebas manuales en Chrome, Firefox y Edge; aviso claro de que no hay soporte para
  móvil.
- Pruebas unitarias de la matemática de portales (transformación de cámara, cruce,
  velocidad).
- Documentación: `README` con instrucciones de ejecución, controles, créditos y
  licencias.
- Informe o presentación académica con la arquitectura y las decisiones de diseño.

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

---

## 7. Flujo de trabajo del equipo

### Ramas y despliegue

- `dev`: rama de desarrollo activa.
- `main`: rama estable; **cada push a `main` despliega a GitHub Pages** (workflow
  `.github/workflows/deploy.yml`).
- El merge `dev → main` se hace cuando hay avances verificables; antes de mergear,
  comprobar la aceptación de la fase y la URL pública.

### Reglas para contribuir

1. Trabajar por hitos pequeños y verificables: avanzar una fase (o una parte pequeña
   de una fase) a la vez, sin pasar a la siguiente hasta cumplir su criterio de
   aceptación.
2. Al terminar una fase: marcar sus casillas en la sección 6.
3. Respetar la separación en capas y la dirección de dependencias (sección 2).
4. Encapsular las librerías (Rapier, Three.js) detrás de sus fachadas; no exponer sus
   tipos en el resto del código.
5. Inyectar dependencias por constructor; no crear singletons.
6. Mantener la lógica de portales aislada en su propio módulo.
7. No incluir ni referenciar assets, nombres o marcas de Valve.
8. Cuando haya una decisión de diseño con varias opciones razonables, presentarlas de
   forma breve antes de implementar.

### Entorno de desarrollo

```bash
npm install        # instala las dependencias (requiere Node.js 20.19+ / 22.12+)
npm run dev        # servidor de desarrollo (http://localhost:5173)
npm run build      # build de producción en dist/
npm run preview    # sirve el build localmente
```

---

## 8. Documentación técnica del proyecto (cómo funciona en detalle)

Esta sección describe el **estado real implementado**, sus mecánicas y detalles. Es la
referencia para entender el proyecto tal como está, complementando el plan de las
secciones anteriores.

### 8.1 Arranque y bucle de juego

- **Punto de entrada** (`src/main.ts`): obtiene el `<canvas id="game">`, crea el
  `Renderer` (Three.js), inicializa Rapier (`PhysicsWorld.create()` es `async` porque
  carga el WASM), el `InputManager`, el `EventBus`, el `PortalSystem` y el
  `AudioSystem`; registra los tipos de entidad (`registerAll()`), engancha el
  `resize`, y en el **primer clic** sobre el canvas captura el puntero y desbloquea el
  audio (política de autoplay de los navegadores). Finalmente construye `App` y llama
  `app.start()`.
- **`App` (`src/core/App.ts`)** implementa el `Router` (navegación entre pantallas) y
  posee el `SceneManager` y el `Game` loop. Conmuta entre menú, créditos, selector,
  ajustes, juego, victoria; gestiona pausa y muerte como overlays sobre el juego.
- **Game loop (`src/core/Game.ts`)**: paso fijo a **60 Hz** (`FIXED_STEP = 1/60`) con
  acumulador y `MAX_FRAME_TIME = 0.25` para evitar la "espiral de la muerte". La
  simulación (`update(dt)`) avanza en pasos constantes; el render recibe un factor de
  interpolación `alpha ∈ [0,1)` para suavizar entre pasos. Un flag `paused` detiene el
  `update` (se usa en muerte, pausa y durante la cortina de transición de nivel).

### 8.2 Núcleo

- **`EventBus`** (`src/core/EventBus.ts`): publicar/suscribir tipado. Los eventos
  (`src/types/contracts.ts → GameEvents`) son el único canal de comunicación de
  gameplay (nunca datos por fotograma):
  `gun:fired`, `portal:placed`, `portal:crossed`, `button:pressed`, `button:released`,
  `door:changed`, `prop:grabbed`, `prop:released`, `prop:impact`, `level:completed`,
  `player:died`. Un listener que lanza no rompe a los demás (se captura y se registra).
- **`SceneManager`**: estados con ciclo de vida `enter / update / render / exit`. El
  cambio de escena descarga la anterior por completo.
- **`AssetLoader`**: carga con caché (preparado para glTF de niveles/modelos).
- **`Storage`** (`src/core/Storage.ts`): persistencia en `localStorage` con degradación
  segura (si no hay almacenamiento, no lanza). Guarda:
  - **Progreso**: `portal.progress.maxLevel` = índice (0-based) del nivel más alto
    desbloqueado (`unlockLevel` nunca retrocede).
  - **Ajustes**: `portal.settings` = `{ sensitivity (0.2–3), fov (60–110), volume (0–1) }`,
    validados y recortados al cargar.

### 8.3 Sistemas

- **Render (`src/systems/Renderer.ts`)**: fachada de Three.js. `WebGLRenderer` con
  `outputColorSpace = sRGB`, `toneMapping = ACESFilmic`. **Sombras** dinámicas
  (`PCFSoftShadowMap`, mapa 2048, luz direccional con cámara ortográfica). **Bloom**
  (`UnrealBloomPass` vía `EffectComposer`) en el pase final a pantalla; su render target
  tiene `stencilBuffer: true` (necesario para los grafitis, ver 8.7). Capas de render
  (`LAYER_*`): el **viewmodel** (pistola) solo lo ve la cámara principal; el **avatar**
  del jugador solo lo ven las cámaras de portal (en primera persona no te ves a ti, pero
  sí al mirar por un portal).
- **Física (`src/systems/PhysicsWorld.ts`)**: fachada de Rapier (un solo hilo, WASM
  incrustado). Gravedad `y = -9.81`, timestep fijo. Expone crear cuerpos (fixed /
  dynamic / kinematic), raycast, `moveCharacter` (controlador de personaje kinemático
  con autostep 0.3, snap-to-ground 0.2, deslizamiento en pendientes hasta 50°),
  overlaps de sensores, `setPose`, `setVelocity`, `setGravityScale` y
  `setCollisionFilter`. Mantiene un mapa `collider.handle → PhysicsBody`.
  **Grupos de colisión** (`GROUPS`): WORLD, PLAYER, PROP, SENSOR.
  `setBodyEnabled`/`setCollisionFilter` validan que el cuerpo siga vivo antes de tocar
  Rapier (evita un crash `unreachable` al descargar el nivel).
- **Entrada (`src/systems/InputManager.ts`)**: teclado + ratón con **Pointer Lock**.
  Controles: **WASD / flechas** mover, **Espacio** saltar, **E** interactuar
  (agarrar/soltar cubo), **clic izquierdo** portal azul, **clic derecho** portal
  naranja, **Esc** pausa (libera el puntero). El movimiento del ratón se acumula y se
  consume una vez por fotograma.

### 8.4 Jugador (FPS) y movimiento

`src/gameplay/Player.ts`. Cápsula **kinemática** (`radius 0.3`, `halfHeight 0.6` →
1.8 m de alto). Parámetros en `config.ts → PLAYER`:

- `walkSpeed = 5`, `jumpSpeed = 5`, `gravity = -9.81`, `maxPitch ≈ 1.553` rad (±89°),
  `eyeOffset = 0.7` (altura de los ojos sobre el centro del cuerpo).
- **Movimiento**: en `preStep(dt)` se calcula la velocidad horizontal deseada según el
  input y el yaw; la vertical acumula gravedad. El salto solo actúa si `grounded`.
- **Control en el aire (fling)**: si la velocidad horizontal **supera `walkSpeed` y el
  jugador está en el aire** (viene de un impulso por portales), el momento horizontal
  **se conserva** y el input solo lo ajusta poco a poco (`airControl = 2.5`), sin
  frenarlo ni capearlo. En suelo o a velocidad de caminar, el input fija la velocidad
  directamente (responsivo). Esto es lo que hace posible el "fling" del nivel 5.
- La cámara se interpola entre la pose previa y la actual con `alpha` (render suave).

### 8.5 Sistema de portales

`src/systems/PortalSystem.ts` + `HostWalls`, `PortalViews`, `PortalVisual`,
`PortalClones` y la matemática en `src/math/portalMath.ts` / `faceMath.ts`.

- **Colocación** (`place`): el `PortalGun` lanza un raycast; si impacta una superficie
  **portalable**, se calcula la cara (normal → eje), se ajusta el rectángulo del portal
  dentro de la cara (`fitPortalOnFace`), y se valida que no se salga ni se solape con el
  otro portal. Tamaño: `PORTAL_WIDTH = 1.8`, `PORTAL_HEIGHT = 2.0`. El portal se separa
  `PORTAL_OFFSET = 0.01` de la pared hacia la sala.
- **Vista a través** (`PortalViews`): se renderiza la escena desde una **cámara virtual**
  a una textura (render target) que se aplica al disco del portal. Transformación:
  `M_virtual = M_destino · Rot180_Y · inverse(M_origen) · M_cámara`. Se usa una
  **proyección oblicua** (near plane en el plano del portal) para no mostrar geometría
  detrás. **Recursión** `PORTAL_RECURSION = 2` (ping-pong de dos render targets por
  color).
- **Cruce** (`update`): se detecta cuando una entidad seguida (`tracked`) cambia de
  lado del plano del portal entre dos pasos (signo de la distancia con signo) dentro del
  rectángulo. Al cruzar (`teleport`) se transforma posición, orientación y **velocidad**
  por la matriz relativa (conserva el momento). El jugador, además, reorienta yaw/pitch.
  Un cuerpo recién cruzado queda marcado para no re-disparar el cruce.
- **Colisión a través del portal** (`HostWalls`): Rapier no soporta portales de forma
  nativa. Cuando hay un portal en una pared, se **desactiva** la pared anfitriona
  (`original`) y se reconstruye con piezas recortadas alrededor del hueco del portal
  (`subtractHoles`), de modo que el agujero es físicamente atravesable y el resto sigue
  siendo sólido. Al quitar el portal se restaura la pared. Al descargar el nivel,
  `PortalSystem.clear()` libera estos registros **antes** de borrar los cuerpos
  (`HostWalls.reset()`), evitando referencias colgantes.
- **Clones** (`PortalClones`): el objeto que está cruzando se muestra parcialmente a
  ambos lados.

### 8.6 Props, mecanismos y salida

- **Cubo (`Prop.ts`)**: cuerpo dinámico (0.6 m, CCD activo). Al **agarrar** (`grab`) se
  le quita la gravedad (`gravityScale = 0`) y **deja de colisionar con el jugador**
  (filtro de colisión sin el grupo PLAYER) para que no se detecte como suelo (si no, se
  podría "escalar" el cubo que llevas y volar). Al **soltar** (`release`) se restauran
  gravedad y colisión, y se limita la velocidad de salida a 10 m/s. El cubo cruza
  portales conservando el momento y emite `prop:impact` (con fuerza) al golpear, para el
  sonido.
- **Agarre (`PropHolder.ts`)**: el cubo sostenido sigue un punto a `HOLD_DISTANCE = 1.5`
  delante de la cámara (seguimiento por velocidad, con rigidez y tope). Se suelta solo
  si se aleja demasiado (`STUCK_DISTANCE = 3`). Al mirar muy hacia abajo, la dirección y
  la altura del punto de agarre se **limitan** para que el cubo nunca quede metido bajo
  los pies del jugador (si no, lo empujaría y lo sacaría del mapa). Tras cruzar un
  portal, el agarre se resincroniza en vez de soltar.
- **Botón (`Button.ts`)**: sensor de presión; se activa mientras el **jugador o un
  prop** está encima y se **desactiva al salir** (momentáneo). Emite `button:pressed` /
  `button:released` y baja la placa visualmente.
- **Puerta (`Door.ts`)** + **`Mechanism`**: escucha los botones de su `opensOn`. Modo
  `any` (abre si **algún** botón está pulsado) o `all` (requiere **todos**). Emite
  `door:changed`. Como el botón es momentáneo, para dejar una puerta abierta de forma
  permanente se coloca un **cubo** encima del botón (patrón del nivel 5).
- **Salida (`ExitZone.ts`)**: sensor; cuando el **jugador** (no un cubo) entra, emite
  `level:completed` una sola vez. Visualmente es un reactor: núcleo cúbico emisivo
  giratorio (destaca con el bloom).
- **Agua tóxica (`WaterZone`)** / **plano de muerte**: caer bajo `killY` (o tocar el
  agua) emite `player:died` → pantalla de muerte → reintentar reinicia el nivel.

### 8.7 Texturas procedurales

`src/systems/textures/*`. Todo generado por código (CanvasTexture + ruido fBm
tileable), sin imágenes externas salvo los grafitis:

- **Ruido** (`noise.ts`): valor-ruido tileable, **fBm** por octavas, PRNG determinista
  (misma semilla → misma textura), helpers de normal map y de mapas de datos
  (roughness), micro-pitting (poros) y juntas de panel.
- **Paredes (`wall.ts`)**: un **panel cuadrado por tile** (la repetición se ajusta a las
  dos dimensiones mayores de cada pared para que los paneles no se estiren). Albedo con
  mottling tonal + grano + micro-poros + junta; **normal map** (relieve de grano +
  juntas) y **roughness map** (juntas/poros más mate que el panel). Las superficies
  **portalables** llevan junta azul; las no portalables, junta oscura. PBR por
  superficie (`MeshStandardMaterial`).
- Techo, cubo, puerta y agua tienen su generador propio.

### 8.8 Niveles (datos)

`src/levels/`. Un nivel es un **JSON** validado por `levelSchema.ts`. Campos:

- `id`, `name`, `spawn { position, yaw }`, `killY?` (plano de muerte).
- `geometry[]`: cajas con `position` (centro), `size` (dimensiones completas),
  `portalable` (bool) y `surface?` (`"ceiling"`). Un bloque **no portalable** sobre la
  puerta (dintel) impide poner un portal directo a la salida.
- `entities[]` (tipos: `cube`, `button`, `door`, `exit`, `water`, `decal`). `door` tiene
  `opensOn[]` (ids de botones) y `mode` (`any`/`all`); `exit` y `water` tienen `size`;
  `decal` (grafiti) tiene `size [w,h]`, `normal` e `image`.
- El `entityFactory` + `registerAll` crean cada entidad desde su `type` (patrón
  factory + registro): añadir un nivel no requiere tocar código.
- **`GameSession`** encadena los 5 niveles: carga uno, le inyecta los controladores del
  jugador (PortalGun, PropHolder, FootstepController) y, al recibir `level:completed`,
  avanza; tras el último, muestra victoria. Cada nivel se recrea limpio al avanzar.
- **Campaña (5 niveles)**: 01 primer portal · 02 cubo y botón · 03 reubicar con portales
  · 04 impulso y doble puerta · 05 impulso (fling con cubo). El nivel 5: el jugador cae
  por un foso con **suelo portalable en el fondo** y, con el momento conservado, sale
  disparado para llegar a la repisa alta donde deja el **cubo sobre el botón**, lo que
  mantiene la puerta abierta hacia la salida.

### 8.9 UI, transiciones y audio

- **Pantallas**: menú (con escena 3D de fondo del personaje disparando), créditos,
  selector de niveles (con progreso), ajustes (sensibilidad/FOV/volumen), pausa,
  victoria y muerte. Todas con la estética del juego (textura de hormigón procedural,
  tipografía monoespaciada, placas metálicas, acentos azul/naranja).
- **HUD (`Hud.ts`)**: mira e indicadores del estado de cada portal.
- **Cortina de transición (`LevelTransition.ts`)**: dos hojas metálicas que cierran
  horizontalmente, muestran una **frase por nivel** (`levelQuotes.ts`) con efecto de
  **máquina de escribir**, reproducen el **diálogo de voz** del nivel, y **no abren ni
  devuelven el foco al juego hasta que el audio termina**. La carga pesada del nivel
  ocurre con la cortina cerrada (oculta); la apertura se re-ancla al reloj tras la carga
  para abrir de forma suave. Se usa al pulsar Jugar y entre niveles.
- **Audio (`AudioSystem.ts`)**: Web Audio API, sin librerías. SFX (láser, pasos,
  impactos del cubo, puerta, portal, salto/aterrizaje), loops (zumbido del cubo
  sostenido), música de menú y de nivel, clic de UI y **diálogos de voz** por nivel y de
  victoria. Todo se dispara por eventos del bus o por llamadas de la UI. Política de
  autoplay: el contexto se reanuda con el primer gesto del usuario.

### 8.10 Pruebas

El proyecto tiene una batería de pruebas unitarias (Vitest, entorno `node`): matemática
de portales (transformación de cámara, cruce, proyección oblicua), física (character
controller, overlaps, host walls), gameplay (jugador, props, agarre, botón, puerta,
salida, cruce por portales), niveles (esquema y validación de los 5 niveles),
transición de nivel y texturas. Las texturas y el audio degradan a `null` sin DOM para
no romper las pruebas headless.

### 8.11 Controles (resumen)

| Acción | Tecla / ratón |
|---|---|
| Mover | W A S D / flechas |
| Saltar | Espacio |
| Mirar | Ratón (Pointer Lock) |
| Agarrar / soltar cubo | E |
| Portal azul | Clic izquierdo |
| Portal naranja | Clic derecho |
| Pausa | Esc |
