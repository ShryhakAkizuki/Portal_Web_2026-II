# ADR-007 — Contratos en `src/types/contracts.ts` + inyección de dependencias por constructor

**Estado:** Aceptada
**Fecha:** 2026-11-16
**Relacionado:** [arquitectura.md](../arquitectura.md) (capas y raíz de composición)

## Contexto

El proyecto creció rápido en complejidad (10+ sistemas, 10+ entidades, 34
archivos de test). Sin una frontera explícita entre capas, cada módulo empezó a
importar clases concretas de las demás: `Button` importando `PhysicsWorld`,
`PortalSystem` importando `Renderer`… El resultado: **imports circulares**
entre capas, imposibilidad de testar un módulo sin su stack completo, y
incapacidad de sustituir una dependencia (p. ej. la física) por un fake en los
tests.

## Decisión

- **Contratos centrales**: todas las interfaces que definen la API pública de
  los módulos viven en [src/types/contracts.ts](../../src/types/contracts.ts):
  `IPhysicsWorld`, `IRenderer`, `IEventBus`, `IPortalSystem`, `ILevel`,
  `Entity`, `IPlayer`, `Controller`, `Scene`/`ISceneManager`, `GameEvents`,
  esquema de niveles… El resto del código **se programa contra las interfaces**,
  no contra las clases.
- **Inyección de dependencias por constructor**: cada clase recibe sus
  dependencias (fachadas, bus, renderer) por su constructor, p. ej.
  `new Button({ physics, renderer, bus }, def)`. No hay singletons ni
  `import { PhysicsWorld }` de una implementación concreta fuera de la raíz de
  composición.
- **Raíz de composición** única en [src/main.ts](../../src/main.ts:22): es el
  único lugar que instancia las implementaciones concretas (`Renderer`,
  `PhysicsWorld`, `InputManager`, `EventBus`, `PortalSystem`, `Level`,
  controllers) y las conecta.

## Alternativas descartadas

- **Singletons** (`PhysicsWorld.getInstance()`): estado global oculto, imports
  circulares entre capas, imposible de resetear entre niveles y en tests.
- **Imports directos de clases** (sin contratos): acoplamiento fuerte; probar
  `Button` exigiría un `PhysicsWorld` real (WASM) cuando un fake bastaría.
- **Inversión de control por contenedor** (IoC/DI container): sobredimensionado
  para un juego; el constructor basta y es legible.

## Consecuencias

- **Testeabilidad**: la suite de tests inyecta **fakes por constructor**
  ([tests/utils/portalTestFakes.ts](../../tests/utils/portalTestFakes.ts)); la
  física real (WASM) solo se usa donde importa (tests de cruce/colisión).
- **Encapsulamiento de librerías**: Rapier y Three.js solo son visibles en
  [src/systems/](../../src/systems/) y en los contratos; el gameplay no importa
  `three` ni `@dimforge/rapier3d-compat` directamente.
- **El build protege los contratos**: `tsc --noEmit` corre antes de compilar
  (ver [ADR-001](ADR-001-typescript.md)); romper una interfaz es romper el
  build, no un bug de runtime.
- `main.ts` **no debería crecer**: si hay que añadir código ahí, probablemente
  corresponda a una capa inferior (estado de `main.ts` y elementos provisionales
  documentado en [guia-desarrollo.md](../guia-desarrollo.md)).
