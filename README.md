# Portal_Web_2026-II

Recreación **académica** de la mecánica de "portales" en 3D, jugable en el
navegador (Three.js + Rapier + Vite + TypeScript). Proyecto del curso de
Computación Visual (2026-II).

## Equipo

| Integrante | GitHub |
|---|---|
| Oscar Leonardo Riveros Perez | [ShryhakAkizuki](https://github.com/ShryhakAkizuki) |
| Camilo Ferney Londoño Moreno | [CamiloLM](https://github.com/CamiloLM) |
| Omar Nicolas Guerrero Guerrero | [camisabo](https://github.com/camisabo) |
| Oscar Ivan Ulises Gutiérrez Palacios | [10scar](https://github.com/10scar) |

## Reporte

**Problema.** Recrear la mecánica de "portales" de *Portal* en 3D y jugable en
el navegador, 100 % del lado del cliente, publicable como sitio estático en
GitHub Pages. El objetivo es un conjunto de niveles donde el jugador coloca dos
portales enlazados sobre superficies válidas y los usa para atravesar el espacio
y resolver puzles con un cubo, un botón y una puerta.

**Complejidad.** Lo difícil no es el FPS en sí, sino el sistema de portales. Ver
"a través" de un portal exige renderizar la escena desde una **cámara virtual**
(la del jugador transformada al marco del otro portal) a una **textura**, recortar
lo que queda por delante del portal destino con un **plano cercano oblicuo**, y
soportar **recursión** (portal dentro de portal). El **cruce** requiere detectar
el paso entre dos pasos de física y reexpresar posición, orientación y velocidad
conservando el momento; y como el motor de física no cruza portales de forma
nativa, hay que gestionar la colisión con la pared que contiene el portal
abriendo un hueco con colliders. Todo bajo las restricciones de GitHub Pages
(sin cabeceras COOP/COEP, por lo que Rapier corre en un solo hilo).

**Diseño de la solución.** Arquitectura en **cuatro capas** con dependencias solo
hacia abajo: Datos (niveles JSON) → Núcleo (game loop, escenas, bus de eventos)
→ Sistemas (render, física, entrada, portales, audio) → Gameplay (jugador, props,
mecanismos, portal gun). La comunicación de gameplay es por **eventos** (un botón
emite, la puerta escucha) para desacoplar entidades. La simulación usa **paso
fijo a 60 Hz** con interpolación en el render, clave para que el cruce de portales
sea estable. Three.js y Rapier quedan tras **fachadas**, y los portales viven en
un módulo aislado. La cámara virtual implementa
`M_virtual = M_destino · Rot180 · M_origen⁻¹ · M_cámara`.

**Desarrollo.** Construido con Three.js + Rapier + Vite + TypeScript, por fases
verificables (cada una con pruebas). Las **texturas son procedurales** (generadas
por código con ruido fBm: albedo + normal maps); la única excepción son los
**grafitis** de pared (PNG de uso público, aplicados como *decals*). El **audio**
usa la Web Audio API directamente (efectos puntuales, bucles y ambiente). El
render añade **sombras dinámicas**, **bloom** y *tone mapping*. La lógica crítica
(matemática de portales, cruce, física) está cubierta por una batería de pruebas
unitarias con Vitest.

**Resultado.** Un juego jugable con menú, selector de niveles, ajustes, pausa,
muerte y victoria; **5 niveles encadenados** de dificultad creciente (el último
obliga a usar el impulso ganado al cruzar portales); portales con vista correcta
y cruce con conservación del momento; y una capa visual con sombras y bloom.
Se despliega como sitio estático en GitHub Pages.

## Estructura interna

```
src/
  core/      game loop, escenas (SceneManager), bus de eventos, App (router), almacenamiento
  systems/   fachadas de render y física, entrada, portales, audio, texturas procedurales
  gameplay/  jugador, cubo (prop), botón, puerta, salida, agua, portal gun + modelos
  levels/    carga de niveles desde JSON, GameSession (cadena de niveles), esquema y factory
  math/      matemática de portales (cámara virtual, recorte oblicuo, cruce) y vectores
  ui/        menú, créditos, pausa, victoria, muerte, selector, ajustes y HUD
  types/     contratos (interfaces) que vertebran la inyección de dependencias
public/audio/  efectos de sonido CC0
```

Cada capa depende solo de la inferior. El `App` (núcleo) actúa de *router* entre
pantallas y partida; la `GameSession` encadena los niveles escuchando el evento
`level:completed`; el `PortalSystem` (sistemas) encapsula todo lo relativo a los
portales y reutiliza las fachadas de render y física sin exponer sus tipos.

El juego ya es jugable: jugador FPS con portal gun (clic izq = azul, clic
der = naranja), vista a través de los portales, cruce conservando el momento,
cubo agarrable, botón/puerta y salida de nivel.

## Equipo

| Integrante | GitHub |
|---|---|
| Oscar Leonardo Riveros Perez | [ShryhakAkizuki](https://github.com/ShryhakAkizuki) |
| Camilo Ferney Londoño Moreno | [CamiloLM](https://github.com/CamiloLM) |
| Omar Nicolas Guerrero Guerrero | [camisabo](https://github.com/camisabo) |
| Oscar Ivan Ulises Gutiérrez Palacios | [10scar](https://github.com/10scar) |

## Reporte

**Problema.** Recrear la mecánica de "portales" de *Portal* en 3D y jugable en
el navegador, 100 % del lado del cliente, publicable como sitio estático en
GitHub Pages. El objetivo es un conjunto de niveles donde el jugador coloca dos
portales enlazados sobre superficies válidas y los usa para atravesar el
espacio y resolver puzles con un cubo, un botón y una puerta.

**Complejidad.** Lo difícil no es el FPS en sí, sino el sistema de portales.
Ver "a través" de un portal exige renderizar la escena desde una **cámara
virtual** (la del jugador transformada al marco del otro portal) a una
**textura**, recortar lo que queda por delante del portal destino con un
**plano cercano oblicuo**, y soportar **recursión** (portal dentro de
portal). El **cruce** requiere detectar el paso entre dos pasos de física y
reexpresar posición, orientación y velocidad conservando el momento; y como el
motor de física no cruza portales de forma nativa, hay que gestionar la
colisión con la pared que contiene el portal abriendo un hueco con
colliders. Todo bajo las restricciones de GitHub Pages (sin cabeceras
COOP/COEP, por lo que Rapier corre en un solo hilo).

**Diseño de la solución.** Arquitectura en **cuatro capas** con dependencias
solo hacia abajo: Datos (niveles JSON) → Núcleo (game loop, escenas, bus de
eventos) → Sistemas (render, física, entrada, portales, audio) → Gameplay
(jugador, props, mecanismos, portal gun). La comunicación de gameplay es por
**eventos** (un botón emite, la puerta escucha) para desacoplar entidades. La
simulación usa **paso fijo a 60 Hz** con interpolación en el render, clave
para que el cruce de portales sea estable. Three.js y Rapier quedan tras
**fachadas**, y los portales viven en un módulo aislado. La cámara virtual
implementa `M_virtual = M_destino · Rot180 · M_origen⁻¹ · M_cámara`.

**Desarrollo.** Construido con Three.js + Rapier + Vite + TypeScript, por
fases verificables (cada una con pruebas). Las **texturas son procedurales**
(generadas por código con ruido fBm: albedo + normal maps); la única
excepción son los **grafitis** de pared (PNG de uso público, aplicados como
*decals*). El **audio** usa la Web Audio API directamente (efectos puntuales,
bucles y ambiente). El render añade **sombras dinámicas**, **bloom** y
*tone mapping*. La lógica crítica (matemática de portales, cruce, física)
está cubierta por una batería de pruebas unitarias con Vitest.

**Resultado.** Un juego jugable con menú, selector de niveles, ajustes,
pausa, muerte y victoria; **5 niveles encadenados** de dificultad creciente
(el último obliga a usar el impulso ganado al cruzar portales); portales con
vista correcta y cruce con conservación del momento; y una capa visual con
sombras y bloom. Se despliega como sitio estático en GitHub Pages.

## Estructura interna

```
src/
  core/      game loop, escenas (SceneManager), bus de eventos, App (router), almacenamiento
  systems/   fachadas de render y física, entrada, portales, audio, texturas procedurales
  gameplay/  jugador, cubo (prop), botón, puerta, salida, agua, portal gun + modelos
  levels/    carga de niveles desde JSON, GameSession (cadena de niveles), esquema y factory
  math/      matemática de portales (cámara virtual, recorte oblicuo, cruce) y vectores
  ui/        menú, créditos, pausa, victoria, muerte, selector, ajustes y HUD
  types/     contratos (interfaces) que vertebran la inyección de dependencias
public/audio/  efectos de sonido CC0
```

Cada capa depende solo de la inferior. El `App` (núcleo) actúa de *router*
entre pantallas y partida; la `GameSession` encadena los niveles escuchando el
evento `level:completed`; el `PortalSystem` (sistemas) encapsula todo lo
relativo a los portales y reutiliza las fachadas de render y física sin
exponer sus tipos.

## Cómo ejecutar

Requisitos: **Node 24** (la CI usa Node 24; la toolchain requiere mínimo
20.19+ / 22.13+).

```bash
npm install        # instala las dependencias
npm run dev        # servidor de desarrollo (http://localhost:5173)
npm run build      # typecheck + build de producción en dist/
npm run preview    # sirve el build localmente
npm run typecheck  # comprueba tipos (tsc --noEmit)
npm test           # corre las pruebas (vitest run)
```

Para compilar con la base de GitHub Pages: `BASE_PATH=/<repositorio>/ npm run build`.

Controles: clic para capturar el ratón, `WASD`/flechas para moverse, `Espacio`
para saltar, `E` para agarrar/soltar, `Esc` para liberar.

## Documentación

- [docs/arquitectura.md](docs/arquitectura.md) — stack, capas, dependencias,
  fases (entrada a la documentación técnica).
- [docs/portales.md](docs/portales.md) — el sistema de portales.
- [docs/guia-desarrollo.md](docs/guia-desarrollo.md) — ramas, contribución y
  estado del prototipo en `main.ts`.
- [docs/despliegue.md](docs/despliegue.md) — GitHub Pages y CI/CD.

## Despliegue

El sitio se publica automáticamente en **GitHub Pages** mediante el workflow
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), que se
dispara en `push` a `main` y manualmente (pestaña *Actions* → *Run
workflow*). El build usa `BASE_PATH=/<repositorio>/` de forma automática y
corre los tests antes de compilar.

Configuración manual (una sola vez, desde el panel de GitHub):

1. **Settings → Pages → Source** → elegir **GitHub Actions**.
2. Esperar a que el primer despliegue termine.
3. La URL pública es `https://<usuario>.github.io/<repositorio>/`.

## Política de assets

Repositorio público: solo se usan assets **propios o CC0**. Ningún material
de Valve ni de otros terceros.

Créditos de audio (todos CC0):

- Pasos, impactos y zumbido del cubo, láser, portal, ambiente y transición de
  nivel — [Kenney](https://kenney.nl) (CC0).
- Apertura/cierre de puerta — [saangosu](https://freesound.org/people/saangosu/) en Freesound (CC0).
- Chapoteo de agua (muerte) — colección CC0 pública (ver `public/audio/splash-CC0-LICENSE.txt`).
- Música del menú y de los niveles — tracks ambientales espaciales de OpenGameArt (CC0; ver
  `public/audio/menu_music-CC0-LICENSE.txt` y `public/audio/level_music-CC0-LICENSE.txt`).

Otros assets:

- Grafitis de pared (`public/textures/graffiti-1..4.png`) — imágenes de uso
  público, optimizadas a 512×512. Se aplican como *decals* en las paredes de
  los niveles 2 a 5.

Las texturas de los niveles (salvo los grafitis) y los modelos del jugador y
la pistola son **procedurales** (generados por código, incluidos los
*normal maps*), sin dependencias externas.

Créditos de audio (todos CC0):

- Pasos, impactos y zumbido del cubo, láser, portal, ambiente y transición de
  nivel — [Kenney](https://kenney.nl) (CC0).
- Apertura/cierre de puerta — [saangosu](https://freesound.org/people/saangosu/) en Freesound (CC0).
- Chapoteo de agua (muerte) — colección CC0 pública (ver `public/audio/splash-CC0-LICENSE.txt`).
- Música del menú y de los niveles — tracks ambientales espaciales de OpenGameArt (CC0; ver
  `public/audio/menu_music-CC0-LICENSE.txt` y `level_music-CC0-LICENSE.txt`).

Otros assets:

- Grafitis de pared (`public/textures/graffiti-1..4.png`) — imágenes de uso
  público, optimizadas a 512×512. Se aplican como *decals* en las paredes de los
  niveles 2 a 5.

Las texturas de los niveles (salvo los grafitis) y los modelos del jugador y la
pistola son **procedurales** (generados por código, incluidos los *normal maps*),
sin dependencias externas.

## Licencia

[AGPL-3.0](LICENSE)
