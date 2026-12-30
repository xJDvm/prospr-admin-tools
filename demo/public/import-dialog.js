/* global SPREADSHEET_URL */
import { MAX_FILE_BYTES, readClientList } from './client-list.js';
import { byId, element, plural } from './dom.js';

/** El archivo se lee en el navegador: no se sube a ningún sitio. */
export function setUpImportDialog({ getExistingIds, onAccept }) {
  const dialog = byId('import');
  const dropZone = byId('drop-zone');
  const fileInput = byId('import-file');
  const pasted = byId('import-text');
  let clients = [];

  const show = (result) => {
    clients = result.clients;
    byId('import-ready').textContent = clients.length ? `${plural(clients.length, 'client')} ready to add` : '';
    byId('import-problems').replaceChildren(...result.problems.map(({ line, text, problem }) => element('li', {},
      element('strong', { text: `Line ${line}: ` }), `${problem} `, element('span', { className: 'muted', text }))));
    byId('import-problems').hidden = !result.problems.length;
    byId('import-accept').disabled = !clients.length;
    byId('import-accept').textContent = clients.length ? `Add ${plural(clients.length, 'client')}` : 'Add clients';
  };
  const read = (text) => show(readClientList(text, { urlPattern: SPREADSHEET_URL, existingIds: getExistingIds() }));
  const readFile = async (file) => {
    if (!file) return;
    pasted.value = '';
    byId('file-name').textContent = file.name;
    if (file.size > MAX_FILE_BYTES) {
      show({ clients: [], problems: [{ line: 1, text: file.name, problem: 'The file is larger than 1 MB.' }] });
      return;
    }
    read(await file.text());
  };
  const clear = () => {
    fileInput.value = '';
    pasted.value = '';
    byId('file-name').textContent = '';
    show({ clients: [], problems: [] });
  };

  fileInput.onchange = () => readFile(fileInput.files[0]);
  pasted.oninput = () => {
    fileInput.value = '';
    byId('file-name').textContent = '';
    read(pasted.value);
  };
  dialog.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropZone.classList.add('is-over');
  });
  dialog.addEventListener('dragleave', (event) => {
    if (!dialog.contains(event.relatedTarget)) dropZone.classList.remove('is-over');
  });
  dialog.addEventListener('drop', (event) => {
    event.preventDefault();
    dropZone.classList.remove('is-over');
    readFile(event.dataTransfer.files[0]);
  });
  dialog.onclose = () => { if (dialog.returnValue === 'accept') onAccept(clients); };
  byId('open-import').onclick = () => {
    clear();
    dialog.returnValue = '';
    dialog.showModal();
  };
}
