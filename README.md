# Portal_Web_2026-II

Recreación **académica** de la mecánica de "portales" en 3D, jugable en el
navegador (Three.js + Rapier + Vite + TypeScript). Proyecto del curso de
Cómputo Visual (2026-II).

## Equipo

| Integrante | GitHub |
|---|---|
| Oscar Leonardo Riveros Perez | [ShryhakAkizuki](https://github.com/ShryhakAkizuki) |
| Camilo Ferney Londoño Moreno | [CamiloLM](https://github.com/CamiloLM) |
| Omar Nicolas Guerrero Guerrero | [camisabo](https://github.com/camisabo) |
| Oscar Ivan Ulises Gutiérrez Palacios | [10scar](https://github.com/10scar) |

## Cómo ejecutar

Requisitos: Node.js 20.19+ (o 22.12+).

```bash
npm install        # instala las dependencias
npm run dev        # servidor de desarrollo (http://localhost:5173)
npm run build      # typecheck + build de producción en dist/
npm run preview    # sirve el build localmente
npm run typecheck  # comprueba tipos (tsc --noEmit)
npm test           # corre las pruebas (vitest run)
```

Para compilar con la base de GitHub Pages: `BASE_PATH=/<repositorio>/ npm run build`.

## Despliegue

El sitio se publica automáticamente en **GitHub Pages** mediante el workflow
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), que se
dispara en `push` a `main` y manualmente (pestaña *Actions* → *Run
workflow*). El build usa `BASE_PATH=/<repositorio>/` de forma automática.

Configuración manual (una sola vez, desde el panel de GitHub):

1. **Settings → Pages → Source** → elegir **GitHub Actions**.
2. Esperar a que el primer despliegue termine.
3. La URL pública es `https://<usuario>.github.io/<repositorio>/`.

## Política de assets

Repositorio público: solo se usan assets **propios o CC0**. Ningún material de
Valve ni de otros terceros.

Créditos de audio (todos CC0):

- Pasos, impactos del cubo, láser y zumbido del cubo — [Kenney](https://kenney.nl) (CC0).
- Apertura/cierre de puerta — [saangosu](https://freesound.org/people/saangosu/) en Freesound (CC0).

Las texturas de los niveles y los modelos del jugador y la pistola son
procedurales (generados por código), sin dependencias externas.

## Licencia

[AGPL-3.0](LICENSE)
