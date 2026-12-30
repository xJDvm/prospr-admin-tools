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

/** Prepara la pestaña. Se puede repetir: no borra clientes ni cambia las casillas. */
function setUpRegistry() {
  const spreadsheet = SpreadsheetApp.getActive();
  const sheet = spreadsheet.getSheetByName(DEPLOY_CONFIG.registrySheet) || spreadsheet.insertSheet(DEPLOY_CONFIG.registrySheet);
  sheet.getRange(1, 1, 1, REGISTRY_HEADERS.length).setValues([REGISTRY_HEADERS.slice()]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  REGISTRY_WIDTHS.forEach((width, index) => sheet.setColumnWidth(index + 1, width));
  // insertCheckboxes() desmarcaría las casillas; la validación conserva su valor.
  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  sheet.getRange(2, REGISTRY_COLUMNS.monthlyReport, sheet.getMaxRows() - 1, 1).setDataValidation(checkbox);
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
