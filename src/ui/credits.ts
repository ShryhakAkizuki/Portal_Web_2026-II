/** Integrantes del equipo (créditos del juego y del README). */
export interface Credit {
  name: string;
  github: string;
}

export const TEAM: readonly Credit[] = [
  { name: 'Oscar Leonardo Riveros Perez', github: 'ShryhakAkizuki' },
  { name: 'Camilo Ferney Londoño Moreno', github: 'CamiloLM' },
  { name: 'Omar Nicolas Guerrero Guerrero', github: 'camisabo' },
  { name: 'Oscar Ivan Ulises Gutiérrez Palacios', github: '10scar' },
];

/** Créditos de assets externos usados (todos CC0). */
export const ASSET_CREDITS: readonly string[] = [
  'Sonidos de pasos, impactos, láser y cubo: Kenney (kenney.nl) — CC0',
  'Sonidos de puerta: saangosu (freesound.org) — CC0',
];
