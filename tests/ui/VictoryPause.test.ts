import { describe, expect, it } from 'vitest';
import { VictoryScene } from '../../src/ui/VictoryScene';
import { PauseScene } from '../../src/ui/PauseScene';
import type { Router } from '../../src/ui/Router';
import { makeFakeDom } from '../utils/fakeDom';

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

describe('VictoryScene', () => {
  it('ofrece volver al menú y ver créditos', () => {
    const { doc, win, body, find } = makeFakeDom();
    const router = new SpyRouter();
    const scene = new VictoryScene(router, { doc, win, parent: body as unknown as HTMLElement });
    scene.enter();

    const btns = find(body, (n) => n.tag === 'button');
    btns.find((b) => b.textContent === 'Menú principal')!.click();
    btns.find((b) => b.textContent === 'Créditos')!.click();
    expect(router.calls).toEqual(['menu', 'credits']);
    scene.exit();
    expect(body.children.length).toBe(0);
  });
});

describe('PauseScene', () => {
  it('Reanudar llama onResume; Menú llama onMenu', () => {
    const { doc, win, body, find } = makeFakeDom();
    const calls: string[] = [];
    const scene = new PauseScene(
      { onResume: () => calls.push('resume'), onMenu: () => calls.push('menu') },
      { doc, win, parent: body as unknown as HTMLElement },
    );
    scene.enter();

    const btns = find(body, (n) => n.tag === 'button');
    btns.find((b) => b.textContent === 'Reanudar')!.click();
    btns.find((b) => b.textContent === 'Menú principal')!.click();
    expect(calls).toEqual(['resume', 'menu']);
    scene.exit();
  });

  it('se desmonta al salir sin dejar nodos', () => {
    const { doc, win, body } = makeFakeDom();
    const scene = new PauseScene(
      { onResume: () => {}, onMenu: () => {} },
      { doc, win, parent: body as unknown as HTMLElement },
    );
    scene.enter();
    expect(body.children.length).toBe(1);
    scene.exit();
    expect(body.children.length).toBe(0);
  });
});
