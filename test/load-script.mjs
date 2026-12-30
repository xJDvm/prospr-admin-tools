import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Apps Script shares one global scope between files; a vm context does the same.
export function loadScripts(files, globals = {}) {
  const context = vm.createContext({ console, ...globals });
  for (const file of files) {
    vm.runInContext(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), context, { filename: file });
  }
  return context;
}

// Objects from another vm context have different prototypes, so compare plain copies.
export const plain = (value) => JSON.parse(JSON.stringify(value));
