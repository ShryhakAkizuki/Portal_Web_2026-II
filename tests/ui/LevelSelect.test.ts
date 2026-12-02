import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LevelSelectScene } from '../../src/ui/LevelSelectScene';
import { unlockLevel } from '../../src/core/Storage';
import type { Router } from '../../src/ui/Router';
import { makeFakeDom } from '../utils/fakeDom';

class SpyRouter implements Router {
  calls: Array<string | number> = [];
  showMenu(): void {
    this.calls.push('menu');
  }
  showCredits(): void {}
  startGame(levelIndex = 0): void {
    this.calls.push(levelIndex);
  }
  showLevelSelect(): void {}
  showSettings(): void {}
  showVictory(): void {}
  showDeath(): void {}
}

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
}

describe('LevelSelectScene', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: MemStorage }).localStorage = new MemStorage();
  });
  afterEach(() => {
    delete (globalThis as unknown as { localStorage?: MemStorage }).localStorage;
  });

  const names = ['01', '02', '03', '04'];

  it('solo permite jugar niveles desbloqueados', () => {
    unlockLevel(1); // niveles 0 y 1 desbloqueados
    const { doc, win, body, find } = makeFakeDom();
    const router = new SpyRouter();
    const scene = new LevelSelectScene(router, names, {
      doc,
      win,
      parent: body as unknown as HTMLElement,
    });
    scene.enter();

    const btns = find(body, (n) => n.tag === 'button');
    // 4 niveles + Volver
    expect(btns.length).toBe(5);
    // El nivel 0 (desbloqueado) inicia la partida en 0.
    btns[0].click();
    expect(router.calls).toEqual([0]);
    // El nivel 3 (bloqueado) no hace nada.
    btns[3].click();
    expect(router.calls).toEqual([0]);
    scene.exit();
  });
});
