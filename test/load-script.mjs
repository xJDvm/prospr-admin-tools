import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Apps Script comparte un ámbito global entre archivos; un contexto de vm hace lo mismo.
export function loadScripts(files, globals = {}) {
  const context = vm.createContext({ console, ...globals });
  for (const file of files) {
    vm.runInContext(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), context, { filename: file });
  }
  return context;
}

// Los objetos de otro contexto tienen otro prototipo: se comparan copias simples.
export const plain = (value) => JSON.parse(JSON.stringify(value));
