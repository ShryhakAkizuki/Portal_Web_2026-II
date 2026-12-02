import { describe, expect, it } from 'vitest';
import { MenuScene } from '../../src/ui/MenuScene';
import { CreditsScene } from '../../src/ui/CreditsScene';
import { TEAM } from '../../src/ui/credits';
import type { Router } from '../../src/ui/Router';
import { makeFakeDom, type FakeNode } from '../utils/fakeDom';

class SpyRouter implements Router {
  calls: string[] = [];
  showMenu(): void {
    this.calls.push('menu');
  }
  showCredits(): void {
    this.calls.push('credits');
  }
  startGame(): void {
    this.calls.push('start');
  }
  showVictory(): void {
    this.calls.push('victory');
  }
  showDeath(): void {
    this.calls.push('death');
  }
  showLevelSelect(): void {
    this.calls.push('levels');
  }
  showSettings(): void {
    this.calls.push('settings');
  }
}

describe('MenuScene', () => {
  it('monta un overlay con botones Jugar y Créditos; se desmonta al salir', () => {
    const { doc, win, body, find } = makeFakeDom();
    const router = new SpyRouter();
    const scene = new MenuScene(router, { doc, win, parent: body as unknown as HTMLElement });

    scene.enter();
    expect(body.children.length).toBe(1); // overlay montado
    const buttons = find(body, (n) => n.tag === 'button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Jugar', 'Niveles', 'Ajustes', 'Créditos']);

    scene.exit();
    expect(body.children.length).toBe(0); // desmontado sin dejar nodos
  });

  it('"Jugar" pide startGame y "Créditos" pide showCredits', () => {
    const { doc, win, body, find } = makeFakeDom();
    const router = new SpyRouter();
    const scene = new MenuScene(router, { doc, win, parent: body as unknown as HTMLElement });
    scene.enter();

    const btns = find(body, (n) => n.tag === 'button');
    btns.find((b) => b.textContent === 'Jugar')!.click();
    btns.find((b) => b.textContent === 'Créditos')!.click();

    expect(router.calls).toEqual(['start', 'credits']);
  });
});

describe('CreditsScene', () => {
  it('lista a los 4 integrantes del equipo con su GitHub', () => {
    const { doc, win, body, find } = makeFakeDom();
    const router = new SpyRouter();
    const scene = new CreditsScene(router, { doc, win, parent: body as unknown as HTMLElement });
    scene.enter();

    const links = find(body, (n) => n.tag === 'a') as unknown as Array<FakeNode & { href?: string }>;
    expect(links.length).toBe(TEAM.length);
    for (const c of TEAM) {
      const link = links.find((l) => l.href === `https://github.com/${c.github}`);
      expect(link, `falta enlace de ${c.github}`).toBeDefined();
    }
    scene.exit();
    expect(body.children.length).toBe(0);
  });

  it('"Volver" regresa al menú', () => {
    const { doc, win, body, find } = makeFakeDom();
    const router = new SpyRouter();
    const scene = new CreditsScene(router, { doc, win, parent: body as unknown as HTMLElement });
    scene.enter();

    find(body, (n) => n.tag === 'button' && n.textContent === 'Volver')[0].click();
    expect(router.calls).toEqual(['menu']);
  });
});
