# Bus de eventos

**Objetivo.** Documenta el bus de eventos tipado ([src/core/EventBus.ts](../src/core/EventBus.ts)): el
contrato [`GameEvents`](../src/types/contracts.ts:9), la **tabla completa de eventos**
(quién emite, quién escucha, payload), el comportamiento de la implementación
(protección por listener, unsubscribe) y la regla de uso: el bus es para
**eventos discretos**, nunca para datos por fotograma. Incluye el diagrama D4
(mapa de eventos) del catálogo.

Relacionado: [jugador-y-fisica.md](jugador-y-fisica.md) (E1: botón→puerta,
E2/E3: gun y props), [portales.md](portales.md) (`portal:placed` /
`portal:crossed`), [niveles.md](niveles.md) (`level:completed`),
[guia-desarrollo.md](guia-desarrollo.md) (pola de eventos y convenciones de
tests), [glossario.md](glossario.md) (términos).

Fuentes principales: [src/core/EventBus.ts](../src/core/EventBus.ts),
[src/types/contracts.ts](../src/types/contracts.ts:9),
[src/systems/AudioSystem.ts](../src/systems/AudioSystem.ts:159),
[src/main.ts](../src/main.ts:111).

---

## Mapa de módulos

| Módulo | Archivo | API pública | Rol |
|---|---|---|---|
| Bus | [src/core/EventBus.ts](../src/core/EventBus.ts) | [`IEventBus`](../src/types/contracts.ts:21) | Pub/sub tipado: `on`/`off`/`emit`/`listenerCount`/`clear`. |
| Contrato | [src/types/contracts.ts](../src/types/contracts.ts:9) | `GameEvents` (unión de tipos) | El *shape* exacto de cada payload; tipado estático. |
| Instancia | [src/main.ts](../src/main.ts:31) | — | Un solo `EventBus` para toda la app, inyectado por constructor. |

---

## El contrato `GameEvents`

```ts
export type GameEvents = {
  'gun:fired':       { color: PortalColor; placed: boolean };
  'portal:placed':   { color: PortalColor };
  'portal:crossed':  { entityId: string; entering: PortalColor };
  'button:pressed':  { id: string };
  'button:released': { id: string };
  'door:changed':    { id: string; open: boolean };
  'prop:grabbed':    { id: string };
  'prop:released':   { id: string };
  'prop:impact':     { id: string; strength: number };
  'level:completed': { levelId: string };
};
```

([src/types/contracts.ts](../src/types/contracts.ts:9))

- **Tipado de extremo a extremo**: `bus.on('door:changed', (d) => …)` infiere
  `d: { id: string; open: boolean }`; un `emit` con el payload equivocado es
  **error de compile** (`tsc --noEmit` en el build lo vigila). El contrato es
  la API pública: romperlo es romper el build (invariante global).
- **Nomenclatura** `dominio:verbo` (pasado para lo ocurrido: `pressed`,
  `grabbed`, `crossed`).
- `EventBus` es genérico (`IEventBus<E extends … = GameEvents>`): los tests
  pueden instanciar buses con contratos propios.

---

## Tabla completa de eventos (estado real)

| Evento | Payload | Emite (dónde) | Escucha (dónde) |
|---|---|---|---|
| `gun:fired` | `{ color, placed }` | [`PortalGun.fire()`](../src/gameplay/PortalGun.ts:62) — siempre, se coloque o no el portal | [`AudioSystem`](../src/systems/AudioSystem.ts:160) → láser. *(futuro: HUD "último disparo")* |
| `portal:placed` | `{ color }` | [`PortalSystem.place()`](../src/systems/PortalSystem.ts:101) — tras guardar el estado y mostrar la superficie | — (nadie hoy; candidato a HUD "portales activos") |
| `portal:crossed` | `{ entityId, entering }` | [`PortalSystem.teleport()`](../src/systems/PortalSystem.ts:183) — tras el teletransporte | — (nadie hoy; candidato a HUD/audio de cruce) |
| `button:pressed` | `{ id }` | [`Button.activate()`](../src/gameplay/Button.ts:69) | **Todas las `Door`** ([constructor](../src/gameplay/Door.ts:42)); cada una filtra por `opensOn`. |
| `button:released` | `{ id }` | [`Button.deactivate()`](../src/gameplay/Button.ts:76) | **Todas las `Door`** (filtro `opensOn`). |
| `door:changed` | `{ id, open }` | [`Door.setOpen()`](../src/gameplay/Door.ts:104) — solo si cambió el estado | [`AudioSystem`](../src/systems/AudioSystem.ts:169) → sonido puerta. *(futuro: HUD)* |
| `prop:grabbed` | `{ id }` | [`Prop.grab()`](../src/gameplay/Prop.ts:93) | [`AudioSystem`](../src/systems/AudioSystem.ts:161) → loop de contención. |
| `prop:released` | `{ id }` | [`Prop.release()`](../src/gameplay/Prop.ts:111) | [`AudioSystem`](../src/systems/AudioSystem.ts:163) → stop del loop + "clack". |
| `prop:impact` | `{ id, strength }` | [`Prop.update()`](../src/gameplay/Prop.ts:72) — por desaceleración del paso (sin eventos de contacto) | [`AudioSystem`](../src/systems/AudioSystem.ts:168) → golpe (volumen/tono por `strength`). |
| `level:completed` | `{ levelId }` | [`ExitZone.update()`](../src/gameplay/ExitZone.ts:51) — una sola vez (`completed`) | [`main.ts`](../src/main.ts:111) → `console.log` *(hoy sin UI de victoria; D5/E4)* |

**Lectura de la tabla:**

- **Un solo bus para toda la app** (se crea en [main.ts](../src/main.ts:31) y
  se inyecta por constructor): no hay buses por nivel. Por eso el `dispose` de
  cada entidad con listeners es **obligatorio** al salir del nivel (ver
  abajo).
- **Emisor único, múltiples oyentes** es el patrón: `Button` no sabe cuántas
  puertas existen ni cuáles lo usan; `Door` se suscribe y filtra por `id`
  (`opensOn`). Es el [ADR-006](adr/ADR-006-eventos.md): eventos tipados para
  mecanismos en vez de referencias directas.
- `button:*` viaja **sin saber el resultado** para la puerta (la puerta
  reevalúa su modo `all`/`any` con su propio `Set` activo); `door:changed`
  ya es el **estado resultante** de la puerta.
- Los eventos con oyentes vacíos hoy (`portal:placed`, `portal:crossed`) son
  *puntos de extensión* ya tipados: el HUD definitivo (criterio pendiente,
  [guia-desarrollo.md](guia-desarrollo.md)) los consumirá sin tocar emisores.
- `pause` **no** es un evento del bus: es una *acción* de entrada
  ([`Action`](../src/types/contracts.ts:53)) que aún no se consume (ver
  [jugador-y-fisica.md](jugador-y-fisica.md), *Entrada*).

---

## Comportamiento de la implementación

[`EventBus`](../src/core/EventBus.ts:3) (clase, única implementación de
`IEventBus`):

| Método | Comportamiento | Fuente |
|---|---|---|
| `on(type, fn)` | Añade el listener a un `Set` por tipo y **devuelve el *unsubscribe*** `() => this.off(type, fn)`. | [EventBus.ts](../src/core/EventBus.ts:6) |
| `off(type, fn)` | Elimina el listener (no-op si no existe). | [EventBus.ts](../src/core/EventBus.ts:16) |
| `emit(type, data)` | Recorre una **copia** del set (`[...set]`, ver abajo) y llama cada listener; **try/catch por listener**: el error se loguea (`console.error`) y no interrumpe a los demás. Sin listeners, no-op. | [EventBus.ts](../src/core/EventBus.ts:20) |
| `listenerCount(type?)` | Cantidad por tipo o total (para asserts en tests: "sin fugas" = 0). | [EventBus.ts](../src/core/EventBus.ts:32) |
| `clear()` | Vacía todo el registro (tests). | [EventBus.ts](../src/core/EventBus.ts:43) |

### Decisiones de diseño de la implementación

1. **`emit` itera sobre una copia** (`[...set]`): un listener que se
   *unsubscribes* a sí mismo (o a otro) dentro del `emit` no rompe la
   iteración ni se salta oyentes.
2. **try/catch por listener**: un oyente roto (p. ej. el HUD) **no** derriba
   al resto ni a la simulación; el error va a consola con el nombre del
   evento.
3. **`on` devuelve *unsubscribe***: los listeners de nivel **deben**
   conservarlo y llamarlo en `dispose` (patrón de
   [`Door.unsubs`](../src/gameplay/Door.ts:42) y de
   [`AudioSystem.offBus`](../src/systems/AudioSystem.ts:160)). Cualquier
   listener nuevo debe seguir ese patrón, o se fuga entre niveles
   (invariante global §6).
4. **Tipado estricto**: la firma de `on`/`emit` viene de `GameEvents`; no
   hay strings sueltos ni payloads `any` en el código del proyecto.

---

## Regla de uso: datos por fotograma NO van por el bus

El bus es para **eventos discretos** (algo *ocurrió*): disparo, cruce,
presión, apertura, impacto, nivel completado.

**No** va por el bus lo que cambia cada frame/paso:

| Dato por fotograma | Canal correcto |
|---|---|
| Posición/velocidad del jugador o del cubo | El propio objeto entidad (`player.velocity`, `physics.getVelocity`) |
| ¿El botón está presionado? (estado continuo) | `button.pressed` (lo lee quien necesita; el *cambio* sí emite) |
| ¿La puerta está abierta / cuánto? | `door.open` / `door.openAmount`; la animación la hace `preStep` |
| ¿Qué ve el raycast de interacción? | `PropHolder` lo consulta directamente (raycast) |

Criterio rápido: si el oyente necesita el valor **a cada paso** para
interpolarlo o mover algo, es *estado* (getter/fachada); si reacciona a un
**cambio** (sonar, abrir, registrar), es *evento*. Mezclarlos (p. ej. emitir
`player:pos` a 60 Hz) sobrecarga el bus y crea acoplamiento oculto.

---

## Diagrama D4 — Mapa de eventos del bus

```mermaid
graph LR
    subgraph EMISORES
        PG[PortalGun]
        PS[PortalSystem]
        BT[Button]
        DR[Door]
        PR[Prop]
        EX[ExitZone]
    end
    subgraph BUS[EventBus]
        E1[gun:fired]
        E2[portal:placed]
        E3[portal:crossed]
        E4[button:pressed]
        E5[button:released]
        E6[door:changed]
        E7[prop:grabbed]
        E8[prop:released]
        E9[prop:impact]
        E10[level:completed]
    end
    subgraph ESCUCHAS
        AU[AudioSystem]
        DA[Door — todas, filtran por opensOn]
        MA[main.ts: console.log]
        HU["HUD futuro (portales / cruce)"]
    end
    PG --> E1
    PS --> E2
    PS --> E3
    BT --> E4
    BT --> E5
    DR --> E6
    PR --> E7
    PR --> E8
    PR --> E9
    EX --> E10
    E1 --> AU
    E2 -.-> HU
    E3 -.-> HU
    E4 --> DA
    E5 --> DA
    E6 --> AU
    E7 --> AU
    E8 --> AU
    E9 --> AU
    E10 --> MA
```

*Fuentes: [src/types/contracts.ts](../src/types/contracts.ts:9)
(`GameEvents`), emisores: [src/gameplay/PortalGun.ts](../src/gameplay/PortalGun.ts:62),
[src/systems/PortalSystem.ts](../src/systems/PortalSystem.ts:101),
[src/gameplay/Button.ts](../src/gameplay/Button.ts:69),
[src/gameplay/Door.ts](../src/gameplay/Door.ts:104),
[src/gameplay/Prop.ts](../src/gameplay/Prop.ts:93),
[src/gameplay/ExitZone.ts](../src/gameplay/ExitZone.ts:51);
oyentes: [src/systems/AudioSystem.ts](../src/systems/AudioSystem.ts:159),
[src/gameplay/Door.ts](../src/gameplay/Door.ts:42),
[src/main.ts](../src/main.ts:111). Las líneas punteadas marcan oyentes que
aún no existen (candidatos al HUD).*

---

## Ciclo de vida de los listeners (sin fugas)

El bus es **permanente** (vive toda la app), pero los listeners de nivel no:

1. **Al construir**: la entidad guarda cada unsubscribe que `on` devuelve
   (p. ej. `this.unsubs.push(bus.on(...))`).
2. **En `dispose()`**: se invocan los guardados **antes** del `super.dispose()`
   ([Door.dispose()](../src/gameplay/Door.ts:71)). `Level.dispose()` recorre
   entidades en orden inverso y llama a cada `dispose`, así que al salir de un
   nivel no queda ningún listener apuntando a objetos ya desechados (ver
   [niveles.md](niveles.md), *Ciclo de vida*).
3. **`AudioSystem` y `main.ts`** son oyentes de *aplicación* (viven toda la
   sesión): no se desuscriben hasta el final (el `dispose` del `AudioSystem`
   sí limpia sus `offBus`).
4. **Verificación en tests**: `bus.listenerCount()` a cero tras el `dispose`
   es el assert de "sin fugas"
   ([tests/levels/LevelDispose.test.ts](../tests/levels/LevelDispose.test.ts)).

---

## API pública

| Miembro | Firma | Nota |
|---|---|---|
| `new EventBus()` | `() => IEventBus` | Sin argumentos; contrato por default `GameEvents`. |
| `on(type, fn)` | `() => void` (el unsubscribe) | **Guardar el retorno.** |
| `off(type, fn)` | `void` | No-op si no está. |
| `emit(type, data)` | `void` | try/catch por listener; itera copia. |
| `listenerCount(type?)` | `number` | Por tipo o total. |
| `clear()` | `void` | Solo tests. |

---

## Tests del módulo

- [tests/core/EventBus.test.ts](../tests/core/EventBus.test.ts): on/off/emit,
  unsubscribe, `listenerCount`, `clear`, try/catch por listener, tipado.
- El flujo **botón→puerta** por bus con Rapier real:
  [tests/levels/MechanismIntegration.test.ts](../tests/levels/MechanismIntegration.test.ts)
  (`T31`).
- Los oyentes de audio se prueban con fakes de bus
  (p. ej. [tests/gameplay/Prop.test.ts](../tests/gameplay/Prop.test.ts)
  verifica los `emit` de `Prop`).

---

## Puntos frágiles e invariantes

1. **Guardar el unsubscribe de `on`**: cualquier listener de nivel que no lo
   conserve en `dispose` se fuga entre niveles (el bus es global y no se
   recrea). Patrón de referencia: `Door.unsubs`.
2. **No emitir en el constructor**: los oyentes se registran en el
   constructor; si un constructor emitiera, orden de instanciación implicaría
   comportamiento (hoy ningún emisor lo hace).
3. **`emit` no debe lanzar**: el try/catch interno garantiza que un oyente
   roto no interrumpe a los demás ni a la simulación; si se "mejora" quitando
   el catch, un bug del HUD tumba el juego.
4. **Ids en los payloads son la única conexión**: `Door` filtra por `id` del
   botón vía `opensOn` (validado al cargar el nivel). Un cambio de id en el
   JSON rompe el mecanismo *silenciosamente* (la puerta simplemente no abre).
5. **`level:completed` es de una sola vez** (`ExitZone.completed`): no re-emite
   al re-entrar; la lógica de "siguiente nivel" vive fuera del bus
   (hoy: `console.log` en [main.ts](../src/main.ts:111)).
6. **`pause` no es evento**: es una acción de entrada sin consumir; no añadir
   un `GameEvents['pause']` inventado — el flag `Game.paused` es el mecanismo
   previsto.
7. **Datos por fotograma fuera del bus** (ver arriba): el único valor
   continuo que viaja es `prop:impact.strength` (discreto: ocurre por golpe),
   que es correcto.
