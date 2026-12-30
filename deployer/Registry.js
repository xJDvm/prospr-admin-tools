/** Menús y lectura de la lista de clientes, compartidos por el despliegue y los reportes. */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('Deployment')
    .addItem('Set up registry', 'setUpRegistry')
    .addItem('Preview (no changes)', 'previewDeployment')
    .addItem('Deploy to clients', 'deployToClients')
    .addToUi();
  ui.createMenu('Monthly reports')
    .addItem('Turn on', 'turnOnMonthlyReports')
    .addItem('Turn off', 'turnOffMonthlyReports')
    .addSeparator()
    .addItem('Run now...', 'runReportsNow')
    .addToUi();
}

/** Añade o quita la casilla en cuanto se escribe o se borra el nombre de un cliente. */
function onEdit(event) {
  const { range } = event;
  const sheet = range.getSheet();
  if (sheet.getName() === DEPLOY_CONFIG.registrySheet && range.getColumn() === REGISTRY_COLUMNS.client) refreshCheckboxes_(sheet);
}

/**
 * Google deja aprobar solo una parte de los permisos. Si falta alguno, se detiene y
 * los vuelve a pedir, en lugar de fallar a mitad del proceso.
 */
function requirePermissions_() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
}

/** Prepara la pestaña. Se puede repetir: no borra clientes ni cambia las casillas. */
function setUpRegistry() {
  requirePermissions_();
  const spreadsheet = SpreadsheetApp.getActive();
  const sheet = spreadsheet.getSheetByName(DEPLOY_CONFIG.registrySheet) || spreadsheet.insertSheet(DEPLOY_CONFIG.registrySheet);
  sheet.getRange(1, 1, 1, REGISTRY_HEADERS.length).setValues([REGISTRY_HEADERS.slice()]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  REGISTRY_WIDTHS.forEach((width, index) => sheet.setColumnWidth(index + 1, width));
  refreshCheckboxes_(sheet);
}

/** Deja casilla solo en las filas con cliente, y conserva las que ya estaban marcadas. */
function refreshCheckboxes_(sheet) {
  const rowCount = sheet.getMaxRows() - 1;
  const names = sheet.getRange(2, REGISTRY_COLUMNS.client, rowCount, 1).getValues();
  const checkboxes = sheet.getRange(2, REGISTRY_COLUMNS.monthlyReport, rowCount, 1);
  const current = checkboxes.getValues();
  const rule = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  const hasClient = names.map(([name]) => String(name).trim() !== '');
  checkboxes.setDataValidations(hasClient.map((isClient) => [isClient ? rule : null]));
  checkboxes.setValues(hasClient.map((isClient, index) => [isClient ? current[index][0] === true : '']));
}

/** El bloqueo evita que dos personas procesen la misma lista a la vez. */
function withRegistry_(action) {
  const documentLock = LockService.getDocumentLock();
  if (!documentLock.tryLock(1000)) throw new Error('Another run is already in progress.');
  try {
    const sheet = SpreadsheetApp.getActive().getSheetByName(DEPLOY_CONFIG.registrySheet);
    const hasRows = sheet && sheet.getLastRow() > 1;
    const clients = hasRows ? readClients_(sheet.getRange(2, 1, sheet.getLastRow() - 1, REGISTRY_HEADERS.length).getValues()) : [];
    if (!clients.length) throw new Error('Add at least one client to the registry first.');
    return action(sheet, clients);
  } finally {
    documentLock.releaseLock();
  }
}

/** Primero las más antiguas: una lista larga se completa en varias ejecuciones. */
function readClients_(values) {
  const text = (row, column) => String(row[column - 1]).trim();
  const clients = values.map((row, index) => ({
    rowNumber: index + 2,
    url: text(row, REGISTRY_COLUMNS.url),
    scriptId: text(row, REGISTRY_COLUMNS.scriptId),
    lastRun: row[REGISTRY_COLUMNS.lastRun - 1],
    wantsReport: row[REGISTRY_COLUMNS.monthlyReport - 1] === true,
    email: text(row, REGISTRY_COLUMNS.email),
    lastReport: text(row, REGISTRY_COLUMNS.lastReport),
  })).filter((client) => client.url);

  const idOf = (client) => (client.url.match(SPREADSHEET_URL) || [])[1];
  clients.forEach((client) => {
    client.isRepeated = Boolean(idOf(client)) && clients.some((other) => other !== client && idOf(other) === idOf(client));
  });
  return clients.sort((a, b) => Number(a.lastRun || 0) - Number(b.lastRun || 0));
}

/** Una hoja repetida recibiría dos menús o dos correos. */
function assertNotRepeated_(client) {
  if (client.isRepeated) throw new Error('This spreadsheet is repeated in the list.');
}

/** Llama a `process` con cada cliente y cuenta los estados que devuelve. */
function processClients_(clients, process) {
  const startedAt = Date.now();
  const counts = {};
  clients.forEach((client) => {
    const status = process(client, Date.now() - startedAt < DEPLOY_CONFIG.maxRunMs);
    counts[status] = (counts[status] || 0) + 1;
  });
  return counts;
}

function showSummary_(title, counts) {
  const ui = SpreadsheetApp.getUi();
  ui.alert(title, Object.keys(counts).map((status) => `${status}: ${counts[status]}`).join('\n'), ui.ButtonSet.OK);
}
