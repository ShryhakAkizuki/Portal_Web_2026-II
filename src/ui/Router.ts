/**
 * Navegación de alto nivel entre pantallas y el juego. Las escenas de UI
 * reciben un `Router` y piden transiciones sin conocer cómo se construyen las
 * demás escenas (desacople). Lo implementa `App` (orquestador en main).
 */
export interface Router {
  /** Ir al menú principal. */
  showMenu(): void;
  /** Mostrar la pantalla de créditos. */
  showCredits(): void;
  /** Empezar una partida nueva desde el primer nivel. */
  startGame(): void;
  /** Mostrar la pantalla de victoria (fin de la partida). */
  showVictory(): void;
}
