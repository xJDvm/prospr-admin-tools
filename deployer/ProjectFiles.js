/** Files installed in every client, read from the templates copied from client/. */
function buildClientFiles_() {
  const readTemplate = (name) => HtmlService.createTemplateFromFile(`${name}.template`).getRawContent();
  const { symbol, id, version } = DEPLOY_CONFIG.library;
  const manifest = JSON.parse(readTemplate('Manifest'));
  manifest.dependencies = { libraries: [{ userSymbol: symbol, libraryId: id, version, developmentMode: false }] };
  return [
    { name: 'appsscript', type: 'JSON', source: JSON.stringify(manifest, null, 2) },
    { name: 'AdminMenu', type: 'SERVER_JS', source: readTemplate('AdminMenu') },
    { name: 'OnOpen', type: 'SERVER_JS', source: readTemplate('OnOpen') },
  ];
}

function haveSameContent_(current, expected) {
  return fingerprintFiles_(current) === fingerprintFiles_(expected);
}

/** Ignores the order of files and JSON keys, and values that Google leaves out when false. */
function fingerprintFiles_(files) {
  const sortKeys = (value) => {
    if (Array.isArray(value)) return value.map(sortKeys);
    if (!value || typeof value !== 'object') return value;
    return Object.keys(value).sort().filter((key) => value[key] !== false)
      .reduce((sorted, key) => Object.assign(sorted, { [key]: sortKeys(value[key]) }), {});
  };
  const normalized = files.map(({ name, type, source }) => ({
    name, type, source: type === 'JSON' ? JSON.stringify(sortKeys(JSON.parse(source))) : source.trim(),
  }));
  return JSON.stringify(normalized.sort((a, b) => (a.name < b.name ? -1 : 1)));
}

function parseSpreadsheetId_(url) {
  const match = String(url).match(SPREADSHEET_URL);
  if (!match) throw new Error('The spreadsheet URL is not valid.');
  return match[1];
}
