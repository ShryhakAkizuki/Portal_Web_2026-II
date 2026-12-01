# Sistema de portales

**Objetivo.** Describe el contrato de comportamiento del módulo de portales —el
más complejo del proyecto— y confirma qué requisitos del plan original están
cumplidos. Es la guía ancla del proyecto; los diagramas de flujo completos del
módulo se añadirán en un paso posterior de la documentación.

Fuente principal: [src/systems/PortalSystem.ts](../src/systems/PortalSystem.ts).

---

## Componentes del módulo

El sistema vive en la capa de **sistemas** y se compone de:

| Módulo | Responsabilidad |
|---|---|
| [src/systems/PortalSystem.ts](../src/systems/PortalSystem.ts) | Orquestador: colocación, estado de los portales, cruce y teletransporte. |
| [src/systems/PortalVisual.ts](../src/systems/PortalVisual.ts) | Marco/borde de cada portal (geometría visible). |
| [src/systems/portalViews.ts](../src/systems/portalViews.ts) | Vista a través del portal (cámara virtual + recorte). |
| [src/systems/HostWalls.ts](../src/systems/HostWalls.ts) | Huecos reales en la pared (reconstrucción de colliders). |
| [src/systems/PortalClones.ts](../src/systems/PortalClones.ts) | Cuerpo partido: clon de la malla recortada al otro lado. |
| [src/math/portalMath.ts](../src/math/portalMath.ts) | Matemática del cruce y de la vista (puras, testables). |
| [src/math/faceMath.ts](../src/math/faceMath.ts) | Matemática de colocación sobre la cara de una pared. |

```mermaid
graph LR
    PS[PortalSystem]
    PS --> PV[PortalVisual]
    PS --> VW[portalViews]
    PS --> HW[HostWalls]
    PS --> CL[PortalClones]
    PS --> PM["math/portalMath"]
    PS --> FM["math/faceMath"]
    HW --> FM
    VW --> PM
    CL --> PM
```

---

## Requisitos del plan (sección 4 del plan original) — estado

El plan definía **comportamientos que el módulo debe cumplir**; el enfoque de
implementación era criterio del equipo. Todos están implementados:

1. **Vista a través del portal**: cada portal muestra la vista desde el otro
   lado (segunda cámara renderizada a textura), recortando la geometría que
   queda detrás del portal. Recursión limitada y configurable
   (`PORTAL_RECURSION = 2` en [src/config.ts](../src/config.ts)); el plan
   pedía 1-2 niveles en el MVP. ✅
2. **Cámara virtual**: la vista es la cámara del jugador transformada por la
   transformación relativa entre ambos portales, rotada 180° sobre el eje
   vertical del portal. Relación de referencia:
   `M_virtual = M_destino · Rot180 · inverse(M_origen) · M_cámara`
   (ver [src/math/portalMath.ts](../src/math/portalMath.ts)). ✅
3. **Detección de cruce**: un objeto cruza cuando cambia de lado del plano del
   portal entre dos pasos de física (por el signo de la proyección de su
   posición sobre la normal del portal;
   [crossedPortal()](../src/math/portalMath.ts)). ✅
4. **Transformación al cruzar**: posición, orientación y velocidad se reexpresan
   del marco de un portal al del otro, **conservando el momento**
   ([portalTransform()](../src/math/portalMath.ts)). ✅
5. **Colisión a través del portal**: el motor no lo soporta de forma nativa.
   Implementación elegida: **huecos reales en la pared** — al colocar un
   portal se deshabilita el collider original y la pared se reconstruye como
   piezas fijas alrededor del rectángulo del portal, de modo que el motor
   provee colisión del otro lado de forma natural (sin colliders duplicados a
   mano); ver [src/systems/HostWalls.ts](../src/systems/HostWalls.ts). ✅
6. **Cuerpo partido**: durante el cruce, el objeto se ve parcialmente en cada
   lado, mediante un clon de la malla recortado con *clipping planes*
   ([src/systems/PortalClones.ts](../src/systems/PortalClones.ts)). ✅

---

## Puntos frágiles del módulo (resumen)

Reglas que, si se rompen, el sistema se corrompe silenciosamente (detalle
completo en el documento definitivo del módulo):

- `PortalClones.update()` debe ejecutarse **tras** `syncMesh` (usa
  `matrixWorld` interpolado) y **antes** de las pasadas de vistas
  ([src/levels/Level.ts](../src/levels/Level.ts)).
- Tras cualquier teletransporte hay que llamar `resetInterpolation()` (y
  `Player.onTeleport`), o la malla se "estira" entre ambos portales.
- Los colliders de las piezas de `HostWalls` deben conservar `portalable` y
  `surfaceId` de la pared original, o no se podrán colocar portales sobre los
  restos de la pared.
- `PORTAL_OFFSET` desplaza el plano lógico del portal respecto a la superficie;
  es una constante acoplada en tres lugares (config, `HostWalls`,
  `portalViews`) — si cambia, deben compensarse los tres.
