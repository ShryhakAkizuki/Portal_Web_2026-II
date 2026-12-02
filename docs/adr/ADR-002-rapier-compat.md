# ADR-002 — Rapier `rapier3d-compat` (WASM embebido, un hilo)

**Estado:** Aceptada
**Fecha:** 2026-11-17
**Relacionado:** [despliegue.md](../despliegue.md) (restricciones de GitHub Pages), [jugador-y-fisica.md](../jugador-y-fisica.md)

## Contexto

El juego necesita física precisa y con garantías: cruce de portales
**conservando el momento**, controlador de personaje kinemático
(`KinematicCharacterController`) y consultas de raycast/overlap. El despliegue
final es **GitHub Pages**, que no permite configurar cabeceras HTTP
(COOP/COEP) → sin `SharedArrayBuffer` → **sin WASM multihilo**.

## Decisión

Usar [`@dimforge/rapier3d-compat`](../../package.json) (^0.21): el binario
WASM va **incrustado en el JS (base64)**, por lo que funciona sin cabeceras
MIME especiales, y la física corre en **un solo hilo**. La inicialización de
WASM hace que [`PhysicsWorld.create()`](../../src/systems/PhysicsWorld.ts:38)
sea asíncrona (se resuelve en la raíz de composición de
[src/main.ts](../../src/main.ts:29)).

## Alternativas descartadas

- **cannon-es** (JS puro): más simple y sin WASM, pero carece de un
  `KinematicCharacterController` de la calidad de Rapier y su precisión no
  cubre las mecánicas exigidas (momento al cruzar, CCD del cubo).
- **Rapier multihilo** (`rapier3d` con workers): imposible en GitHub Pages sin
  COOP/COEP; fuera de alcance para el plan gratuito.

## Consecuencias

- Un hilo de física es suficiente para una escena de un jugador; el presupuesto
  temporal lo fija el paso fijo (ver [ADR-004](ADR-004-paso-fijo.md)).
- El bundle crece con el WASM embebido (varios MB); aceptable para un juego de
  un jugador servido estáticamente.
- El encapsulamiento en la fachada `IPhysicsWorld`
  ([src/types/contracts.ts](../../src/types/contracts.ts:79)) hace que, si el
  proyecto migra a un hosting con COOP/COEP, el cambio se limita al import de
  la variante de Rapier (ver [ADR-007](ADR-007-contratos-di.md)).
