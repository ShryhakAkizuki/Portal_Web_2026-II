/**
 * Puente ligero entre la UI (DOM, sin dependencia del audio) y el AudioSystem.
 * El `App` registra aquí una función que reproduce el clic; el `Overlay` la
 * invoca al pulsar un botón. Si nadie la registra (tests, sin audio), no suena.
 */
let clickSink: (() => void) | null = null;

export function setUiClickSound(fn: (() => void) | null): void {
  clickSink = fn;
}

export function playUiClick(): void {
  clickSink?.();
}
