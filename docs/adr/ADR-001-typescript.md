# ADR-001 — TypeScript estricto + Vite

**Estado:** Aceptada
**Fecha:** 2026-11-16
**Relacionado:** [arquitectura.md](../arquitectura.md), [guia-desarrollo.md](../guia-desarrollo.md)

## Contexto

El plan inicial (`docs/plan-mvp.md`, eliminado en el paso 8 de la
documentación) decidió **"sin TypeScript"** para minimizar el tooling. A medida
que el sistema creció (contratos de portales, esquema de datos de niveles,
suite de tests), la ausencia de un sistema de tipos compartió convirtió cada
contrato en implícito: un typo en el payload de un evento o en la fachada de
física era un bug de runtime, no un error de build. Además se necesitó un
servidor de desarrollo rápido y la carga de niveles como JSON importado.

## Decisión

- **TypeScript estricto**: `strict: true` y `noImplicitOverride` en
  [tsconfig.json](../../tsconfig.json).
- El build ejecuta `tsc --noEmit` **antes** de compilar
  ([package.json](../../package.json)): `npm run build` =
  `tsc --noEmit && vite build`. Un error de tipos rompe el build y la CI.
- **Vite** como bundler y servidor de desarrollo (HMR, import estático de JSON
  vía `resolveJsonModule`).

## Alternativas descartadas

- **JS plano**: sin chequeo de tipos; los contratos de
  [src/types/contracts.ts](../../src/types/contracts.ts) serían documentación
  muerta que nadie garantiza.
- **JS + JSDoc**: inferencia más débil y sin garantías compile-time entre
  módulos; no resolvería el problema de los contratos.

## Consecuencias

- Las interfaces de `src/types/contracts.ts` son la **API pública** de cada
  módulo (ver [ADR-007](ADR-007-contratos-di.md)); romperlas rompe el build.
- `resolveJsonModule` permite importar los niveles como JSON tipado
  (ver [ADR-003](ADR-003-niveles-json.md)).
- El equipo debe mantener el toolchain al día: Node 24 recomendado; mínimo
  20.19+/22.13+ (ver [despliegue.md](../despliegue.md)).
