# Decision Records (ADR)

Registro de decisiones de diseño: **un archivo por decisión**. Formato de cada
entrada: estado, fecha, contexto, decisión, alternativas descartadas y
consecuencias. La tabla-resumen vive en
[arquitectura.md](../arquitectura.md) (sección "Decisiones de diseño").

| ADR | Decisión | Estado |
|---|---|---|
| [ADR-001](ADR-001-typescript.md) | TypeScript estricto + Vite (cambia el "sin TS" del plan original) | Aceptada |
| [ADR-002](ADR-002-rapier-compat.md) | Rapier `rapier3d-compat` (WASM embebido, 1 hilo) | Aceptada |
| [ADR-003](ADR-003-niveles-json.md) | Niveles como JSON propio validado, sin glTF todavía | Aceptada |
| [ADR-004](ADR-004-paso-fijo.md) | Paso fijo 60 Hz + interpolación en vez de paso variable | Aceptada |
| [ADR-005](ADR-005-portales.md) | Portales: huecos por reconstrucción de colliders + clones con clipping planes + RT ping-pong con near oblicuo | Aceptada |
| [ADR-006](ADR-006-eventos.md) | Eventos tipados para mecanismos; `userData.kind` para consultas de física | Aceptada |
| [ADR-007](ADR-007-contratos-di.md) | Contratos en `src/types/contracts.ts` + inyección de dependencias por constructor | Aceptada |

**Convención:** una decisión se registra aquí cuando hubo varias opciones
razonables (regla 8 de [guia-desarrollo.md](../guia-desarrollo.md)). Si la
decisión cambia, no se edita la historia: se marca *Superseded por ADR-00X* y
se abre el nuevo ADR.
