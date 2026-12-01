# Portal_Web_2026-II

Recreación **académica** de la mecánica de "portales" en 3D, jugable en el
navegador (Three.js + Rapier + Vite + TypeScript). Proyecto del curso de
Cómputo Visual (2026-II).

El juego ya es jugable: sala con jugador FPS, portal gun (clic izq = azul, clic
der = naranja), vista a través de los portales, cruce conservando el momento,
cubo agarrable, botón/puerta y salida de nivel.

## Cómo ejecutar

Requisitos: **Node 24** (la CI usa Node 24; la toolchain requiere mínimo
20.19+ / 22.13+).

```bash
npm install        # instala las dependencias
npm run dev        # servidor de desarrollo (http://localhost:5173)
npm run build      # typecheck + build de producción en dist/
npm run preview    # sirve el build localmente
npm run typecheck  # comprueba tipos (tsc --noEmit)
npm test           # corre las pruebas (vitest run)
```

Para compilar con la base de GitHub Pages: `BASE_PATH=/<repositorio>/ npm run build`.

Controles: clic para capturar el ratón, `WASD`/flechas para moverse, `Espacio`
para saltar, `E` para agarrar/soltar, `Esc` para liberar.

## Documentación

- [docs/arquitectura.md](docs/arquitectura.md) — stack, capas, dependencias,
  fases (entrada a la documentación técnica).
- [docs/portales.md](docs/portales.md) — el sistema de portales.
- [docs/guia-desarrollo.md](docs/guia-desarrollo.md) — ramas, contribución y
  estado del prototipo en `main.ts`.
- [docs/despliegue.md](docs/despliegue.md) — GitHub Pages y CI/CD.

## Despliegue

El sitio se publica automáticamente en **GitHub Pages** mediante el workflow
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), que se
dispara en `push` a `main` y manualmente (pestaña *Actions* → *Run
workflow*). El build usa `BASE_PATH=/<repositorio>/` de forma automática y
corre los tests antes de compilar.

Configuración manual (una sola vez, desde el panel de GitHub):

1. **Settings → Pages → Source** → elegir **GitHub Actions**.
2. Esperar a que el primer despliegue termine.
3. La URL pública es `https://<usuario>.github.io/<repositorio>/`.

## Política de assets

Repositorio público: solo se usan assets **propios o CC0**. Ningún material de
Valve ni de otros terceros.

## Licencia

[AGPL-3.0](LICENSE)
