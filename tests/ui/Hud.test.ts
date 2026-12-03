import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import { Hud } from '../../src/ui/Hud';
import { makeFakeDom, type FakeNode } from '../utils/fakeDom';

describe('Hud', () => {
  it('monta una mira y dos indicadores de portal (apagados al inicio)', () => {
    const { doc, body, find } = makeFakeDom();
    const bus = new EventBus();
    const hud = new Hud(bus, { doc, parent: body as unknown as HTMLElement });
    hud.mount();

    // Hay nodos con box-shadow de los colores de portal (los indicadores).
    const dots = find(body, (n) => n.style.cssText.includes('border-radius:50%'));
    // mira (1) + 2 indicadores = al menos 3 circulos
    expect(dots.length).toBeGreaterThanOrEqual(3);
    hud.dispose();
    expect(body.children.length).toBe(0);
  });

  it('enciende el indicador al colocar un portal (portal:placed)', () => {
    const { doc, body, find } = makeFakeDom();
    const bus = new EventBus();
    const hud = new Hud(bus, { doc, parent: body as unknown as HTMLElement });
    hud.mount();

    const blueDot = find(body, (n) => n.style.cssText.includes('#3aa0ff'))[0];
    expect(blueDot.style.cssText).toContain('opacity:0.25');
    bus.emit('portal:placed', { color: 'blue' });
    expect(blueDot.style.cssText).toContain('opacity:1');

    hud.dispose();
  });

  it('muestra mensaje al completar el nivel y deja de escuchar tras dispose', () => {
    const { doc, body, find } = makeFakeDom();
    const bus = new EventBus();
    const hud = new Hud(bus, { doc, parent: body as unknown as HTMLElement });
    hud.mount();

    bus.emit('level:completed', { levelId: 'x' });
    const msg = find(body, (n: FakeNode) => n.textContent === '¡Nivel completado!');
    expect(msg.length).toBe(1);

    hud.dispose();
    // tras dispose el bus no debe tener listeners del HUD
    expect(bus.listenerCount('portal:placed')).toBe(0);
    expect(bus.listenerCount('level:completed')).toBe(0);
  });
});
