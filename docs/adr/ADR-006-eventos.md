# ADR-006 — Eventos tipados para mecanismos; `userData.kind` para consultas de física

**Estado:** Aceptada
**Fecha:** 2026-11-16
**Relacionado:** [bus-de-eventos.md](../bus-de-eventos.md) (tabla de eventos)

## Contexto

Los mecanismos (botón ↔ puerta) y las entidades dinámicas (jugador, prop)
interactúan entre sí, pero **no deben conocerse mutuamente**: la puerta no sabe
cuántos botones existen ni quién los apretará; el botón no sabe cuántas puertas
lo usan. Por otro lado, las consultas de física (raycast de la portal gun,
interacción, sensores) necesitan saber *qué clase de cosa* tocó un rayo o
solapó un sensor, sin que Rapier conozca el concepto de "botón" o "cubo".

## Decisión

Dos canales de comunicación, cada uno para su dominio:

1. **Bus de eventos tipado** para el dominio de **juego**
   ([EventBus](../../src/core/EventBus.ts) + [`GameEvents`](../../src/types/contracts.ts:9)):
   payloads tipados (`button:pressed { id }`, `door:changed { id, open }`,
   `portal:crossed`, `prop:*`, …). `EventBus.on` devuelve un *unsubscribe* que
   el dueño del listener debe conservar y llamar en `dispose` (patrón
   obligatorio — invariante de "sin fugas entre niveles").
2. **`userData.kind`** en los cuerpos de Rapier para el dominio de **física**
   ([`BodyUserData`](../../src/types/contracts.ts:66)): etiqueta
   `'world' | 'player' | 'prop' | 'sensor' | 'door'` que viaja con cada hit de
   raycast / resultado de overlap, y que el gameplay lee desde
   [`RayHit.userData`](../../src/types/contracts.ts:78).

## Alternativas descartadas

- **Referencias directas entre entidades** (`button.door = door`): acoplamiento
  N×M; añadir una segunda puerta que reaccione al botón obligaría a tocar el
  botón.
- **Un solo bus para todo** (incluidas las consultas de física): el raycast es
  una **consulta síncrona por fotograma** (se necesita el resultado *ahora*);
  un bus asíncrono no encaja. Regla del bus: **no se usa para datos por
  fotograma**.
- **Subtipar los cuerpos de Rapier** para distinguir entidades: Rapier no expone
  subtipos por usuario; `userData` es el canal previsto.

## Consecuencias

- `button:*` viaja **sin el resultado** para la puerta (cada puerta reevalúa su
  modo `all`/`any` con su propio `Set` activo); `door:changed` ya es el estado
  resultante.
- Un solo bus para toda la app (se crea en [main.ts](../../src/main.ts:31) y se
  inyecta por constructor): no hay buses por nivel, por lo que el `dispose` de
  cada entidad con listeners es **obligatorio** al salir del nivel.
- Los raycasts de portal gun e interacción **excluyen** el cuerpo del jugador
  (`excludeBody`) y los raycasts de física **excluyen sensores**
  (`EXCLUDE_SENSORS`): invariantes documentados en
  [jugador-y-fisica.md](../jugador-y-fisica.md).
