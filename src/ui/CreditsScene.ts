import { UiScene, type UiEnv } from './UiScene';
import type { OverlayOptions } from './Overlay';
import type { Router } from './Router';
import { UI_COLORS } from './theme';
import { ASSET_CREDITS, TEAM } from './credits';

/** Pantalla de créditos: equipo del proyecto y assets CC0 usados. */
export class CreditsScene extends UiScene {
  constructor(
    private readonly router: Router,
    env?: UiEnv,
  ) {
    super(env);
  }

  protected build(): OverlayOptions {
    return {
      title: 'Créditos',
      subtitle: 'Equipo — Computación Visual 2026-II',
      body: this.buildBody(),
      buttons: [{ label: 'Volver', onClick: () => this.router.showMenu() }],
    };
  }

  private buildBody(): HTMLElement {
    const doc = this.doc;
    const wrap = doc.createElement('div');
    wrap.style.cssText = 'margin:0 0 18px;max-width:560px;';

    const list = doc.createElement('div');
    list.dataset.role = 'team';
    list.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin-bottom:16px;';
    for (const c of TEAM) {
      const row = doc.createElement('div');
      row.style.cssText = 'font-weight:600;';
      const name = doc.createTextNode(c.name + '  ');
      const link = doc.createElement('a');
      link.href = `https://github.com/${c.github}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `@${c.github}`;
      link.style.cssText = `color:${UI_COLORS.blue};text-decoration:none;`;
      row.appendChild(name);
      row.appendChild(link);
      list.appendChild(row);
    }
    wrap.appendChild(list);

    const assets = doc.createElement('div');
    assets.style.cssText = `color:${UI_COLORS.textDim};font-size:13px;font-weight:400;line-height:1.6;`;
    const assetsTitle = doc.createElement('div');
    assetsTitle.textContent = 'Assets';
    assetsTitle.style.cssText = 'font-weight:700;margin-bottom:4px;';
    assets.appendChild(assetsTitle);
    for (const line of ASSET_CREDITS) {
      const p = doc.createElement('div');
      p.textContent = line;
      assets.appendChild(p);
    }
    wrap.appendChild(assets);

    return wrap;
  }
}
