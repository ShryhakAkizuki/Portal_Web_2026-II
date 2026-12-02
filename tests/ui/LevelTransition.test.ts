import { describe, expect, it } from 'vitest';
import { LevelTransition } from '../../src/ui/LevelTransition';
import { quoteForLevel, LEVEL_QUOTES, DEFAULT_QUOTE } from '../../src/levels/levelQuotes';
import { makeFakeDom, type FakeNode } from '../utils/fakeDom';

/** Reloj + cola de rAF manuales para avanzar la animación de forma determinista. */
function makeClock() {
  let t = 0;
  const queue: Array<(t: number) => void> = [];
  return {
    now: () => t,
    raf: (cb: (t: number) => void) => {
      queue.push(cb);
    },
    /** Avanza el tiempo y ejecuta los frames encolados hasta ese instante. */
    advanceTo: (ms: number) => {
      t = ms;
      // Ejecuta todos los callbacks pendientes con el tiempo actual.
      while (queue.length > 0) {
        const cb = queue.shift()!;
        cb(t);
        break; // un frame por avance (se reencola el siguiente)
      }
    },
  };
}

describe('quoteForLevel', () => {
  it('devuelve una frase propia por cada nivel de la campaña', () => {
    for (const id of ['level-1', 'level-2', 'level-3', 'level-4', 'level-5']) {
      expect(quoteForLevel(id)).toBe(LEVEL_QUOTES[id]);
      expect(quoteForLevel(id).length).toBeGreaterThan(0);
    }
  });

  it('usa la frase por defecto para un nivel sin frase', () => {
    expect(quoteForLevel('inexistente')).toBe(DEFAULT_QUOTE);
  });
});

describe('LevelTransition', () => {
  it('sin DOM ejecuta el intercambio de inmediato y resuelve', async () => {
    const t = new LevelTransition({ doc: undefined, parent: undefined });
    // En el entorno node no hay document: degrada a inmediato.
    let swapped = false;
    await t.run(() => {
      swapped = true;
    });
    expect(swapped).toBe(true);
  });

  it('onReveal se dispara al cerrarse la cortina, antes que onClosed', () => {
    const { doc, body } = makeFakeDom();
    const clock = makeClock();
    const halfMs = 100;
    const holdMs = 100;
    const caption = 'FRASE';
    const typeMs = (caption.length / 34) * 1000;
    const closeEnd = halfMs + typeMs + holdMs;
    const t = new LevelTransition({
      doc,
      parent: body as unknown as HTMLElement,
      halfMs,
      holdMs,
      now: clock.now,
      raf: clock.raf,
    });
    const order: string[] = [];
    void t.run(() => order.push('closed'), {
      caption,
      onReveal: () => order.push('reveal'),
    });

    clock.advanceTo(0);
    expect(order).toEqual([]);
    // Cortina cerrada: reveal (voz) ya, pero aún no la carga.
    clock.advanceTo(halfMs);
    expect(order).toEqual(['reveal']);
    // Fin de la ventana cerrada: ahora sí la carga.
    clock.advanceTo(closeEnd);
    expect(order).toEqual(['reveal', 'closed']);
  });

  it('espera a que termine el audio del diálogo antes de abrir (onReveal devuelve ms)', () => {
    const { doc, body } = makeFakeDom();
    const clock = makeClock();
    const halfMs = 100;
    const holdMs = 100;
    const caption = 'HOLA'; // corto: la ventana cerrada normal sería pequeña
    const typeMs = (caption.length / 34) * 1000;
    const audioMs = 4000; // el audio dura mucho más que la ventana normal
    const normalCloseEnd = halfMs + typeMs + holdMs;
    const t = new LevelTransition({
      doc,
      parent: body as unknown as HTMLElement,
      halfMs,
      holdMs,
      now: clock.now,
      raf: clock.raf,
    });

    let closedCount = 0;
    const done = t.run(() => closedCount += 1, {
      caption,
      onReveal: () => audioMs, // simula un diálogo de 4 s
    });

    // Avanza en pasos pequeños para que el `onReveal` se dispare cerca de halfMs
    // (como en un rAF real), y el audio extienda la ventana cerrada desde ahí.
    for (let tms = 0; tms <= normalCloseEnd + 20; tms += 16) {
      clock.advanceTo(tms);
    }
    // En el punto donde SIN audio ya se habría cargado el nivel, aún NO ocurre:
    // la cortina sigue cerrada esperando a que termine la voz (~halfMs + audioMs).
    expect(closedCount).toBe(0);

    // Pasado el tiempo del audio (desde el reveal ~halfMs), ya carga.
    clock.advanceTo(halfMs + audioMs + 20);
    expect(closedCount).toBe(1);

    // Y abre después (se desmonta al terminar la apertura).
    clock.advanceTo(halfMs + audioMs + 20 + halfMs);
    void done;
    expect(body.children.length).toBe(0);
  });

  it('con DOM: cierra, escribe la frase, llama onClosed tras escribirla y abre', async () => {
    const { doc, body } = makeFakeDom();
    const clock = makeClock();
    const halfMs = 100;
    const holdMs = 100;
    const caption = 'CÁMARA DE PRUEBAS';
    const typeCps = 34; // velocidad fija interna del componente
    const typeMs = (caption.length / typeCps) * 1000;
    const closeEnd = halfMs + typeMs + holdMs; // onClosed se dispara aquí
    const t = new LevelTransition({
      doc,
      parent: body as unknown as HTMLElement,
      halfMs,
      holdMs,
      now: clock.now,
      raf: clock.raf,
    });

    let closedCount = 0;
    const done = t.run(() => {
      closedCount += 1;
    }, { caption });

    // Primer frame (t=0): cortina abierta, overlay montado, aún sin cierre.
    clock.advanceTo(0);
    expect(body.children.length).toBe(1);
    expect(closedCount).toBe(0);

    // Cortina cerrada pero la frase aún se está escribiendo: no dispara la carga.
    clock.advanceTo(halfMs);
    expect(closedCount).toBe(0);
    clock.advanceTo(halfMs + typeMs / 2);
    expect(closedCount).toBe(0);

    // Terminada la escritura + pausa de lectura: se dispara el intercambio UNA vez.
    clock.advanceTo(closeEnd);
    expect(closedCount).toBe(1);

    // Fin de la apertura: el overlay se desmonta y la promesa resuelve.
    clock.advanceTo(closeEnd + halfMs);
    await done;
    expect(closedCount).toBe(1);
    expect(body.children.length).toBe(0);
  });

  it('escribe la frase carácter a carácter (máquina de escribir)', () => {
    const { doc, body, find } = makeFakeDom();
    const clock = makeClock();
    const halfMs = 100;
    const holdMs = 400;
    const text = 'FRASE DE PRUEBA';
    const typeCps = 34; // velocidad fija interna del componente
    const typeMs = (text.length / typeCps) * 1000;
    const t = new LevelTransition({
      doc,
      parent: body as unknown as HTMLElement,
      halfMs,
      holdMs,
      now: clock.now,
      raf: clock.raf,
    });
    void t.run(() => {}, { caption: text });

    // El texto completo se guarda para referencia; el <span> arranca vacío.
    clock.advanceTo(0);
    const wrap = find(
      body as unknown as FakeNode,
      (n) => n.dataset?.fullText === text,
    );
    expect(wrap.length).toBe(1);
    const spans = find(body as unknown as FakeNode, (n) => n.tag === 'span');
    // El primer span es la línea de texto (empieza vacía con la cortina abierta).
    expect(spans[0].textContent).toBe('');

    // Justo al cerrarse (aún sin tiempo de escritura) no hay caracteres.
    clock.advanceTo(halfMs);
    expect(spans[0].textContent.length).toBe(0);

    // A mitad de la escritura hay una parte (pero no todo).
    clock.advanceTo(halfMs + typeMs / 2);
    const partial = spans[0].textContent.length;
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(text.length);

    // Terminada la escritura, la frase está completa (antes de disparar la carga).
    clock.advanceTo(halfMs + typeMs);
    expect(spans[0].textContent).toBe(text);
  });
});
