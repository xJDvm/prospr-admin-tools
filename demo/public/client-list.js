/** Lee la lista de clientes de un CSV o de enlaces pegados, uno por línea. */
export const MAX_CLIENTS = 200;
export const MAX_FILE_BYTES = 1024 * 1024;
const MAX_TEXT = 120;

const HEADERS = {
  name: ['name', 'client', 'nombre', 'cliente'],
  url: ['link', 'url', 'spreadsheet url', 'enlace'],
  details: ['details', 'notes', 'detalles', 'notas'],
};
const DEFAULT_COLUMNS = { name: 0, url: 1, details: 2 };

/**
 * Devuelve los clientes válidos y, aparte, las filas con problemas y su motivo.
 * `urlPattern` es la misma expresión que usa el despliegue real para reconocer una hoja.
 */
export function readClientList(text, { urlPattern, existingIds = [] }) {
  const records = parseCsv(text);
  const columns = records.length ? findColumns(records[0].cells) : null;
  const rows = columns ? records.slice(1) : records;
  const seen = new Set(existingIds);
  const clients = [];
  const problems = [];

  rows.forEach(({ line, cells }) => {
    const { name, url, details } = readRow(cells, columns);
    const id = (url.match(urlPattern) || [])[1];
    const problem = findProblem({ url, id, seen, isFull: clients.length >= MAX_CLIENTS });
    if (problem) {
      problems.push({ line, text: name || url || 'Empty name', problem });
      return;
    }
    seen.add(id);
    clients.push({ name, url, spreadsheetId: id, details });
  });
  return { clients, problems };
}

function findProblem({ url, id, seen, isFull }) {
  if (!url) return 'The link is missing.';
  if (!id) return 'This is not a Google Sheets link.';
  if (seen.has(id)) return 'This spreadsheet is already in the list.';
  return isFull ? `The demo accepts up to ${MAX_CLIENTS} clients at a time.` : '';
}

function readRow(cells, columns) {
  const isOnlyLink = !columns && cells.length === 1;
  const { name, url, details } = isOnlyLink ? { url: 0 } : columns || DEFAULT_COLUMNS;
  const read = (column) => (cells[column] || '').slice(0, 2048);
  return { name: read(name).slice(0, MAX_TEXT), url: read(url), details: read(details).slice(0, MAX_TEXT) };
}

/** Reconoce la cabecera por sus nombres. Sin una columna de enlace, no hay cabecera. */
function findColumns(cells) {
  const names = cells.map((cell) => cell.toLowerCase());
  const find = (options) => names.findIndex((name) => options.includes(name));
  const columns = { name: find(HEADERS.name), url: find(HEADERS.url), details: find(HEADERS.details) };
  return columns.url === -1 ? null : columns;
}

/** Admite comillas y saltos de línea dentro de una celda, y el punto y coma del Excel en español. */
export function parseCsv(text) {
  const source = text.replace(/^\uFEFF/, '');
  const separator = findSeparator(source);
  const records = [];
  let cells = [];
  let cell = '';
  let isQuoted = false;
  let line = 1;
  let startLine = 1;

  const endCell = () => { cells.push(cell.trim()); cell = ''; };
  const endRecord = () => {
    endCell();
    if (cells.some(Boolean)) records.push({ line: startLine, cells });
    cells = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === '\n') line += 1;
    if (isQuoted) {
      if (character !== '"') cell += character;
      else if (source[index + 1] === '"') { cell += '"'; index += 1; } else isQuoted = false;
    } else if (character === '"' && !cell.trim()) {
      cell = '';
      isQuoted = true;
    } else if (character === separator) endCell();
    else if (character === '\n') { endRecord(); startLine = line; } else cell += character;
  }
  endRecord();
  return records;
}

function findSeparator(source) {
  const [firstLine] = source.trimStart().split('\n');
  const count = (separator) => firstLine.split(separator).length;
  return [',', ';', '\t'].reduce((best, separator) => (count(separator) > count(best) ? separator : best));
}
