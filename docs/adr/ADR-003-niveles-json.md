# ADR-003 — Niveles como JSON propio validado (sin glTF todavía)

**Estado:** Aceptada
**Fecha:** 2026-11-18
**Relacionado:** [niveles.md](../niveles.md) (esquema, validación y guía para agregar niveles)

## Contexto

El plan inicial contemplaba editores externos: **TrenchBroom** (formato Doom) y
**Blender → glTF**. Para el MVP se necesita un formato **simple, editable a
mano y versionable** que además lleve *metadatos de juego* que los formatos 3D
genéricos no transportan: `opensOn`, `portalable`, `mode: 'all' | 'any'`,
`spawn`.

## Decisión

Definir un esquema propio [`LevelData`](../../src/types/contracts.ts:157)
(`BoxDef`, `CubeDef`, `ButtonDef`, `DoorDef`, `ExitDef`) en
[src/types/contracts.ts](../../src/types/contracts.ts:151), **validado al
cargar** por [`validateLevel()`](../../src/levels/levelSchema.ts:69)
(ids únicos, `size > 0`, `opensOn` no vacío y referenciando botones
existentes, exactamente un exit, `geometry` no vacío). Los niveles viven en
`src/levels/data/*.json` y se cargan por **import estático**
([src/main.ts](../../src/main.ts:17)).

## Alternativas descartadas

- **glTF**: excelente para mallas estáticas, pero exige herramienta externa,
  no transporta la lógica de juego (¿dónde iría `opensOn`?) y su carga es
  asíncrona; añadiría fricción al MVP.
- **TrenchBroom / formato Doom**: ecosistema ajeno al navegador.

## Consecuencias

- "Agregar un nivel" = nuevo JSON + import en `main.ts`, **sin tocar el motor**
  (guía en [niveles.md](../niveles.md)).
- La validación es atómica: el nivel **nunca queda a medias** (diagrama D2 en
  [niveles.md](../niveles.md)).
- glTF podría llegar en la fase 9 a través de `AssetLoader` (ya disponible,
  pendiente de uso) **sin cambiar esta decisión**.
