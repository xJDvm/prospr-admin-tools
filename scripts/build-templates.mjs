// Copia los archivos de client/ al desplegador como plantillas. Así el código que
// reciben los clientes tiene un único origen: la carpeta client/.
import { copyFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
for (const name of ['AdminMenu', 'OnOpen']) {
  copyFileSync(new URL(`client/${name}.js`, root), new URL(`deployer/${name}.template.html`, root));
}
copyFileSync(new URL('client/appsscript.json', root), new URL('deployer/Manifest.template.html', root));
