# ADR-005 — Portales: huecos reales + clones con clipping + RT ping-pong con near oblicuo

**Estado:** Aceptada
**Fecha:** 2026-11-18 (núcleo de cruce) / 2026-11-20 (clones de malla)
**Relacionado:** [portales.md](../portales.md) (guía completa del módulo)

## Contexto

Un portal debe: (a) dejar **pasar** al jugador (física), (b) verse como un
**agujero real** en la pared (el resto de la pared sigue colisionando), (c)
mostrar lo que hay **al otro lado** (render), y (d) **cortar visualmente** el
cuerpo que se encuentra a medio atravesar (el "cuerpo partido"). Cada una de
estas cuatro exigencias tuvo alternativas.

## Decisión

Combinar cuatro técnicas complementarias, todas documentadas en
[portales.md](../portales.md):

1. **Huecos por reconstrucción de colliders**
   ([HostWalls.rebuild()](../../src/systems/HostWalls.ts:85)): se **deshabilita**
   el collider original de la pared y se reconstruye como **piezas fijas**
   (4 bandas por hueco) mediante `subtractHoles`
   ([src/math/faceMath.ts](../../src/math/faceMath.ts:115)). El cruce es
   posible porque el collider ya no tapa el hueco; las piezas conservan
   `portalable` y `surfaceId` de la pared original.
2. **Teletransporte conservando momento**
   ([PortalSystem.teleport()](../../src/systems/PortalSystem.ts:154) +
   [portalTransform()](../../src/math/portalMath.ts:32)):
   `T = M_destino · Rot180 · M_origen⁻¹` transforma pose y velocidad.
3. **Vista a través del portal por RT ping-pong**
   ([portalViews.ts](../../src/systems/portalViews.ts:75)): pares de
   `WebGLRenderTarget` por color, recursión limitada `PORTAL_RECURSION = 2`,
   **near oblicuo** para recortar la geometría detrás del portal
   ([obliqueNearProjection()](../../src/math/portalMath.ts:78)).
4. **Cuerpo partido por clones + `clippingPlanes`**
   ([PortalClones.update()](../../src/systems/PortalClones.ts:56)): cuando la
   entidad *straddles* el plano del portal, se activa un **clon de la malla**
   transformado por `T · matrixWorld`, recortado con clipping planes, mientras
   la malla original se recorta por el plano opuesto.

## Alternativas descartadas

- **Teletransporte instantáneo sin vista**: no se ve el otro lado del portal;
  pierde la esencia de la mecánica.
- **Render del "otro lado" por framebuffer completo** (copiar todo el frame):
  costoso (se copiaría la pantalla entera) y no permite recorte por la
  geometría del portal ni recursión controlada.
- **Colisión "a mano" del cruce** (detectar plano y empujar sin colliders
  reales): no respeta la física real de Rapier; el jugador podría atravesar la
  pared en bordes.
- **Cortar el cuerpo sin clon** (hacer transparente media malla): no se puede
  recortar una malla por un plano sin duplicar la geometría.

## Consecuencias / puntos frágiles

- `PORTAL_OFFSET` desplaza el plano lógico del portal respecto a la superficie
  y está **acoplado en 3 lugares**: [config](../../src/config.ts:5),
  [HostWalls](../../src/systems/HostWalls.ts:57) y
  [portalViews](../../src/systems/portalViews.ts:36).
- Orden de render obligatorio: `syncMesh → PortalClones.update → renderViews →
  render` (lo garantiza [`Level.render()`](../../src/levels/Level.ts:93)).
- La recursión de vistas está **limitada** (ping-pong, `PORTAL_RECURSION = 2`):
  no hay infinito "portal que ve a un portal que ve a un portal".
