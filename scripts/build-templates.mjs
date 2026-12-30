// Copies the client files into the deployer as raw templates, so the code that
// is deployed to clients has a single source of truth: the client/ folder.
import { copyFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
for (const name of ['AdminMenu', 'OnOpen']) {
  copyFileSync(new URL(`client/${name}.js`, root), new URL(`deployer/${name}.template.html`, root));
}
copyFileSync(new URL('client/appsscript.json', root), new URL('deployer/Manifest.template.html', root));
