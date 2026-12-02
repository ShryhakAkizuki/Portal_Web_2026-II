# Guía de desarrollo

**Objetivo.** Cómo trabajar en el proyecto: ramas y despliegue, reglas de
contribución, entorno de desarrollo y estado actual del prototipo en
`main.ts` (elementos provisionales aún sin migrar al JSON de nivel / a `ui/`).

Relacionado: [arquitectura.md](arquitectura.md) (capas y dependencias),
[despliegue.md](despliegue.md) (CI/CD), [adr/](adr/README.md) (decisiones de
diseño).

---

## Flujo de trabajo del equipo

### Ramas y despliegue

- `dev`: rama de desarrollo activa.
- `main`: rama estable; **cada push a `main` despliega a GitHub Pages**
  (workflow [.github/workflows/deploy.yml](../.github/workflows/deploy.yml)).
- El merge `dev → main` se hace cuando hay avances verificables; antes de
  mergear, comprobar la aceptación de la fase y la URL pública.

### Reglas para contribuir

1. Trabajar por hitos pequeños y verificables: avanzar una fase (o una parte
   pequeña de una fase) a la vez, sin pasar a la siguiente hasta cumplir su
   criterio de aceptación (estado de fases: [arquitectura.md](arquitectura.md)).
2. Al terminar una fase: actualizar el estado de fases en
   [docs/arquitectura.md](arquitectura.md).
3. Respetar la separación en capas y la dirección de dependencias
   ([arquitectura.md](arquitectura.md)).
4. Encapsular las librerías (Rapier, Three.js) detrás de sus fachadas; no
   exponer sus tipos en el resto del código.
5. Inyectar dependencias por constructor; no crear singletons.
6. Mantener la lógica de portales aislada en su propio módulo
   ([portales.md](portales.md)).
7. No incluir ni referenciar assets, nombres o marcas de Valve.
8. Cuando haya una decisión de diseño con varias opciones razonables,
   presentarlas de forma breve antes de implementar (y dejarla registrada en
   [docs/adr/](adr/README.md)).
9. Si cambia el código de un módulo documentado, actualizar su diagrama/doc en
   el mismo PR (regla de mantenimiento del plan de documentación).

---

## Entorno de desarrollo

```bash
npm install        # instala las dependencias (Node 24 recomendado; mínimo 20.19+/22.13+)
npm run dev        # servidor de desarrollo (http://localhost:5173)
npm run build      # typecheck + build de producción en dist/
npm run preview    # sirve el build localmente
npm run typecheck  # comprueba tipos (tsc --noEmit)
npm test           # corre las pruebas (vitest run)
```

- El build ejecuta `tsc --noEmit` **antes** de compilar: los contratos de
  [src/types/contracts.ts](../src/types/contracts.ts) son la API pública de
  cada módulo; romperlos es romper el build.
- Para compilar con la base de GitHub Pages:
  `BASE_PATH=/<repositorio>/ npm run build` (lo hace la CI automáticamente).

---

## Tests

La suite ([tests/](../tests/)) refleja la estructura de `src/` (34 archivos,
[tests/systems/PortalSystemCrossing.test.ts](../tests/systems/PortalSystemCrossing.test.ts),
`tests/math/`, …):

- **Unitarios puros de matemática** ([tests/math/](../tests/math/)): sin
  dependencias de render ni WASM; son los más rápidos.
- **Integración con Rapier real (WASM)** para cruce de portales y colisiones
  (p. ej. [tests/systems/PortalSystemCrossing.test.ts](../tests/systems/PortalSystemCrossing.test.ts),
  `tests/systems/virtualCameraWorld.test.ts`, `tests/systems/PortalClones.test.ts`).
- **Fakes de render** ([tests/utils/portalTestFakes.ts](../tests/utils/portalTestFakes.ts)):
  permiten probar las vistas de portal **sin WebGL**. Se inyectan por
  constructor (regla de [ADR-007](adr/ADR-007-contratos-di.md)); los fakes no
  importan `three` ni `@dimforge/rapier3d-compat`.
- **Convenciones**: `DT = 1/60` como paso de simulación (coincide con
  [ADR-004](adr/ADR-004-paso-fijo.md)); tags de tarea `T27/T29` en los nombres
  de `describe` de los módulos de portales.
- La CI corre `npm test` **antes** de compilar ([despliegue.md](despliegue.md)).

---

## Cómo agregar cosas

### Agregar un nivel (sin tocar código)

Crear un nuevo JSON en `src/levels/data/` (esquema y ejemplo comentado:
[niveles.md](niveles.md)), importarlo e inyectarlo en la raíz de composición
([src/main.ts](../src/main.ts:17)). `Level` lo valida y construye
automáticamente: si el JSON no es válido, el nivel **no se carga** (error con
ruta `LevelError.path`). La guía paso a paso completa está en
[niveles.md — «Guía: agregar un nivel sin tocar (casi)
código»](niveles.md).

### Agregar un tipo de entidad nuevo

1. Crear la clase en [src/gameplay/](../src/gameplay/) (extender
   `Mechanism` si emite/escucha eventos del bus; exponer `canCross: true` si
   puede cruzar portales).
2. Registrar su builder en
   [src/levels/registerAll.ts](../src/levels/registerAll.ts)
   (`registerBuilder('tipo', builder)`).
3. Añadir la definición al esquema `EntityDef` en
   [src/types/contracts.ts](../src/types/contracts.ts) y validarla en
   [src/levels/levelSchema.ts](../src/levels/levelSchema.ts).

Paso a paso completo: [niveles.md — «Cómo agregar un tipo de entidad
nuevo»](niveles.md).

---

## Controles

| Entrada | Acción |
|---|---|
| Clic en el canvas | Captura la cámara (Pointer Lock) y reanuda el audio. |
| `W` / `S` / `A` / `D` (o flechas) | Moverse |
| `Espacio` | Saltar |
| `E` | Interactuar (agarrar/soltar el cubo) |
| Ratón | Mirar |
| Clic izquierdo | Portal azul |
| Clic derecho | Portal naranja |
| `Esc` | Liberar la cámara (emite `pause`) |
| `R` | *(de prueba)* Reubicar el cubo frente a la cámara |

El `R` no es un control de juego: es una ayuda de depuración viva en
[src/main.ts](../src/main.ts) — ver abajo.

---

## Estado del prototipo en `main.ts` (pendiente migrar)

[main.ts](../src/main.ts) es la raíz de composición, pero contiene elementos
**provisionales** que el plan de documentación (D5) deja registrados para su
migración:

1. **Cubo, botón y puerta "de prueba"**: se crean a mano
   (`test-cube`, `test-button`, `test-door`) y se añaden al nivel con
   `level.add(...)`. El nivel actual
   ([src/levels/data/test-room.json](../src/levels/data/test-room.json)) **no**
   los declara en el JSON: existe solo el `exit` desde datos. Migrarlos al JSON
   ejercería el flujo completo de "nivel como datos" para esos tipos.
2. **Tecla `R`**: reubica el cubo de prueba frente a la cámara y le da
   velocidad; solo funciona con ese cubo.
3. **HUD de depuración**: div con `fps`, posición y estado `grounded` del
   jugador (actualizado cada 500 ms). El HUD definitivo (mira, portales
   colocados) debe vivir en `src/ui/` (carpeta reservada y vacía).
4. **`level:completed` → `console.log`**: hoy la salida de nivel no muestra
   ninguna UI de victoria (criterio pendiente de la fase 8).

> Nota de alcance: el flujo "nivel como datos" ya está ejercido para `exit`
> (y para la geometría `BoxDef` de la sala); los tipos `cube`, `button` y
> `door` del JSON están implementados y probados, pero aún no se usan desde el
> nivel cargado.
