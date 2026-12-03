/**
 * DOM mínimo para probar la UI bajo el entorno `node` de vitest (sin jsdom).
 * Implementa solo lo que usa `Overlay`/escenas: createElement, createTextNode,
 * appendChild/remove, textContent, style.cssText, dataset, href/target/rel,
 * addEventListener/click y recorridos para inspección en los tests.
 */

export interface FakeNode {
  tag: string;
  children: FakeNode[];
  parent: FakeNode | null;
  text: string;
  attrs: Record<string, string>;
  dataset: Record<string, string>;
  style: { cssText: string };
  listeners: Map<string, Array<(ev: unknown) => void>>;
  appendChild(child: FakeNode): FakeNode;
  remove(): void;
  addEventListener(type: string, fn: (ev: unknown) => void): void;
  removeEventListener(type: string, fn: (ev: unknown) => void): void;
  click(): void;
  textContent: string;
}

function makeStyle(): { cssText: string } {
  // `style` mínimo: asignar una propiedad individual (p. ej. opacity) también
  // la refleja en cssText, para que los tests puedan inspeccionar cualquiera.
  const store: Record<string, string> = { cssText: '' };
  return new Proxy(store, {
    set(target, prop: string, value: string) {
      if (prop === 'cssText') {
        target.cssText = value;
        return true;
      }
      target[prop] = value;
      const others = Object.keys(target)
        .filter((k) => k !== 'cssText')
        .map((k) => `${k}:${target[k]}`)
        .join(';');
      target.cssText = (target.cssText ? target.cssText + ';' : '') + `${prop}:${value}`;
      void others;
      return true;
    },
  }) as unknown as { cssText: string };
}

function makeNode(tag: string): FakeNode {
  const node: FakeNode = {
    tag,
    children: [],
    parent: null,
    text: '',
    attrs: {},
    dataset: {},
    style: makeStyle(),
    listeners: new Map(),
    appendChild(child) {
      child.parent = node;
      node.children.push(child);
      return child;
    },
    remove() {
      if (node.parent) {
        const i = node.parent.children.indexOf(node);
        if (i !== -1) node.parent.children.splice(i, 1);
        node.parent = null;
      }
    },
    addEventListener(type, fn) {
      const list = node.listeners.get(type) ?? [];
      list.push(fn);
      node.listeners.set(type, list);
    },
    removeEventListener(type, fn) {
      const list = node.listeners.get(type);
      if (list) node.listeners.set(type, list.filter((f) => f !== fn));
    },
    click() {
      for (const fn of node.listeners.get('click') ?? []) fn({ type: 'click' });
    },
    textContent: '',
  };
  Object.defineProperty(node, 'textContent', {
    get() {
      if (node.children.length === 0) return node.text;
      return node.children.map((c) => c.textContent).join('');
    },
    set(v: string) {
      node.text = v;
      node.children = [];
    },
  });
  return node;
}

export interface FakeWindow {
  listeners: Map<string, Array<(ev: unknown) => void>>;
  addEventListener(type: string, fn: (ev: unknown) => void): void;
  removeEventListener(type: string, fn: (ev: unknown) => void): void;
  dispatch(type: string, ev: unknown): void;
}

export function makeFakeDom(): {
  doc: Document;
  win: FakeWindow;
  body: FakeNode;
  find: (root: FakeNode, pred: (n: FakeNode) => boolean) => FakeNode[];
} {
  const body = makeNode('body');
  const doc = {
    body,
    createElement: (tag: string) => makeNode(tag),
    createTextNode: (text: string) => {
      const n = makeNode('#text');
      n.text = text;
      return n;
    },
  } as unknown as Document;

  const win: FakeWindow = {
    listeners: new Map(),
    addEventListener(type, fn) {
      const list = win.listeners.get(type) ?? [];
      list.push(fn);
      win.listeners.set(type, list);
    },
    removeEventListener(type, fn) {
      const list = win.listeners.get(type);
      if (list) win.listeners.set(type, list.filter((f) => f !== fn));
    },
    dispatch(type, ev) {
      for (const fn of win.listeners.get(type) ?? []) fn(ev);
    },
  };

  const find = (root: FakeNode, pred: (n: FakeNode) => boolean): FakeNode[] => {
    const out: FakeNode[] = [];
    const walk = (n: FakeNode): void => {
      if (pred(n)) out.push(n);
      for (const c of n.children) walk(c);
    };
    walk(root);
    return out;
  };

  return { doc, win, body, find };
}
