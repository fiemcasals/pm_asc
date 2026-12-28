import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// registerSW sólo existe dentro de Vite (módulo virtual) y lo que importa es el registro que
// corre una vez al arrancar: se verifica sobre el fuente, como en chat/avisos.test.ts.
const main = readFileSync(fileURLToPath(new URL('./main.tsx', import.meta.url)), 'utf8');

describe('la app busca la versión nueva con la app abierta', () => {
  it('pregunta cada media hora', () => {
    expect(main).toContain('const CADA = 30 * 60 * 1000;');
    expect(main).toContain('setInterval(buscar, CADA);');
  });

  it('y también cada vez que se vuelve a la app', () => {
    expect(main).toContain("document.addEventListener('visibilitychange'");
    expect(main).toContain("if (document.visibilityState === 'visible') buscar();");
  });

  it('sin señal no pregunta: en el campo el update falla y ensucia la consola', () => {
    expect(main).toContain('if (navigator.onLine) void registro.update();');
  });
});
