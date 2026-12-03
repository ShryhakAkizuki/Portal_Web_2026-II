# Despliegue (GitHub Pages)

**Objetivo.** Explica cómo se publica el proyecto en GitHub Pages, las
restricciones de la plataforma que condicionan las decisiones técnicas y el
pipeline de CI/CD.

---

## Restricciones de GitHub Pages

El sitio es **100 % cliente**: HTML, JS, WASM y assets estáticos.

- **No se pueden configurar cabeceras HTTP** (COOP/COEP) → sin
  `SharedArrayBuffer` → **sin multihilo en WASM**. Rapier corre en un solo
  hilo; es suficiente para el juego.
- Por eso la dependencia es **`rapier3d-compat`**: el WASM va incrustado en el
  JS (base64), lo que evita problemas de tipo MIME al servirlo desde Pages.
  Alternativas consideradas y descartadas: `cannon-es` (más simple, menos
  precisa) y Rapier multihilo (imposible sin COOP/COEP) — ver
  [ADR-002](adr/ADR-002-rapier-compat.md).
- El *base path* estático de Vite lo controla la variable de entorno
  `BASE_PATH` ([vite.config.ts](../vite.config.ts)):
  `base: process.env.BASE_PATH ?? '/'`. Un build local funciona sin ella; la CI
  la fija en `/<repositorio>/`.
- **Límites de la plataforma** (plan gratuito): ~1 GB por repositorio, 100 MB
  por archivo, ~100 GB/mes de ancho de banda.
- **Optimización para fases tardías**: texturas WebP/KTX2, glTF con Draco o
  meshopt.
- **Solo assets propios o CC0** (repositorio público, plan gratuito).

---

## Pipeline de CI/CD

[.github/workflows/deploy.yml](../.github/workflows/deploy.yml):

```mermaid
flowchart LR
    A["push a main o workflow_dispatch"] --> B["job build: ubuntu-latest"]
    B --> B1["actions/checkout"]
    B1 --> B2["setup-node 24 + cache npm"]
    B2 --> B3["npm ci"]
    B3 --> B4["npm test (vitest)"]
    B4 --> B5["npm run build (tsc --noEmit + vite build) con BASE_PATH=/repositorio/"]
    B5 --> B6["upload-pages-artifact: dist/"]
    B6 --> C["job deploy (environment: github-pages)"]
    C --> D["actions/deploy-pages → URL pública"]
```

- El disparador es **`push` a `main`** (y manualmente: pestaña *Actions* →
  *Run workflow*). El merge `dev → main` es el único camino para desplegar
  (ver [guia-desarrollo.md](guia-desarrollo.md)).
- **Node en la CI: 24** (misma versión recomendada en local; ver
  [README.md](../README.md)).
- El build ejecuta **los tests antes de compilar**; si `npm test` o `tsc`
  fallan, no se despliega nada.
- `concurrency: pages` sin cancelar en curso: los despliegues no se
  entrecruzan.

---

## Configuración manual (una sola vez)

1. **Settings → Pages → Source** → elegir **GitHub Actions**.
2. Esperar a que el primer despliegue termine.
3. La URL pública es `https://<usuario>.github.io/<repositorio>/`.

---

## Versiones de Node

| Contexto | Versión |
|---|---|
| CI (despliegue) | 24 |
| Local (recomendada) | 24 |
| Mínimo de la toolchain (Vite/Vitest) | 20.19+ o 22.13+ |
