# ADR-004 — Paso fijo 60 Hz + interpolación (no paso variable)

**Estado:** Aceptada
**Fecha:** 2026-11-16
**Relacionado:** [bucle-principal.md](../bucle-principal.md) (game loop, orden del frame)

## Contexto

La simulación debe correr a un ritmo **determinista y predecible** en cualquier
monitor (60/120/144 Hz). La mecánica central del juego —la detección de cruce de
portales— compara la posición de una entidad **antes y después de cada paso**
para ver si cambió de lado del plano del portal; con un `dt` variable esa
comparación depende de la cadencia del monitor y se vuelve inestable.

## Decisión

- **Paso fijo** `FIXED_STEP = 1/60` en [src/config.ts](../../src/config.ts:1),
  integrado por un **acumulador** en
  [`Game.advance(frameTime)`](../../src/core/Game.ts:35): `N` llamadas a
  `update(1/60)` por frame, donde `N = floor(acc / FIXED_STEP)`.
- **`MAX_FRAME_TIME = 0.25`** acota el tiempo por frame (anti-*spiral of
  death*): un frame largo no genera una ráfaga de cientos de pasos.
- **Interpolación del render**: el render consume `alpha = acc / FIXED_STEP`
  (∈ [0, 1)) para interpolar entre el estado anterior y el actual
  (`captureState()` → `syncMesh(alpha)` en
  [src/gameplay/Entity.ts](../../src/gameplay/Entity.ts:40)).
- El mundo de Rapier usa el mismo paso: `PhysicsWorld.step(dt)` asigna
  `world.timestep = dt` antes de integrar.

## Alternativas descartadas

- **Paso variable** (`dt` real por frame): el cruce de portales —y en general
  cualquier mecánica que dependa de "dos pasos consecutivos"— hereda la
  variabilidad del refresh rate; no sería reproducible ni testable con un `dt`
  fijo.
- **Fijarse al monitor** (1 paso por `requestAnimationFrame`): misma
  inestabilidad, peor.

## Consecuencias

- La **frecuencia del monitor no importa a la simulación**: solo cambia cuántas
  veces se interpola el render.
- El test puede avanzar la simulación con `DT = 1/60` de forma determinista
  (convención de la suite de tests).
- El orden del frame (`captureState → preStep → physics.step → portals.update →
  entity.update → controllers → input.endStep`) queda **garantizado** por
  [`Level.update()`](../../src/levels/Level.ts:82); los invariantes de orden
  (p. ej. `captureState` antes de `physics.step`) se documentan en
  [bucle-principal.md](../bucle-principal.md).
