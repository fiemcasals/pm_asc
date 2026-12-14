/**
 * HU-09 RF-03: el reloj de las pruebas. `fijarReloj` hace que `Date` (y `Date.now()`) arranquen en el instante pedido y desde ahí el tiempo
 * pase igual que el real: no es el reloj falso de Jest, que avanza más lento y rompe las pruebas que miden cuánto dura algo.
 * Se puede llamar varias veces en una misma prueba (por ejemplo, para pasar del 30/11 a la noche al 1/12): siempre parte del reloj real.
 */
const DateReal: DateConstructor = (globalThis as { __DateReal?: DateConstructor }).__DateReal ?? Date;
(globalThis as { __DateReal?: DateConstructor }).__DateReal = DateReal;

export function fijarReloj(instante: string | number): void {
  const ms = typeof instante === 'number' ? instante : DateReal.parse(instante);
  if (Number.isNaN(ms)) throw new Error(`fijarReloj: no es una fecha válida: ${instante}`);
  const desfase = ms - DateReal.now();
  class DateDesfasada extends DateReal {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(DateReal.now() + desfase);
      else super(...(args as [string | number | Date]));
    }
    static now(): number {
      return DateReal.now() + desfase;
    }
  }
  globalThis.Date = DateDesfasada as DateConstructor;
}

/** Vuelve al reloj real. */
export function relojReal(): void {
  globalThis.Date = DateReal;
}
