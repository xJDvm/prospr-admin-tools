/**
 * Instala o actualiza el menú Admin en muchas hojas de clientes.
 *
 * Google no permite averiguar qué scripts tiene ya una hoja. Por eso cada cliente
 * recibe un proyecto aparte, "Prospr Admin Tools", cuyo ID se guarda en la lista.
 * El código que el cliente ya tuviera no se modifica nunca.
 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Deployment')
    .addItem('Set up registry', 'setUpRegistry')
    .addItem('Preview (no changes)', 'previewDeployment')
    .addItem('Deploy to clients', 'deployToClients')
    .addToUi();
}

function setUpRegistry() {
  const spreadsheet = SpreadsheetApp.getActive();
  const sheet = spreadsheet.getSheetByName(DEPLOY_CONFIG.registrySheet) || spreadsheet.insertSheet(DEPLOY_CONFIG.registrySheet);
  sheet.getRange(1, 1, 1, REGISTRY_HEADERS.length).setValues([REGISTRY_HEADERS.slice()]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  REGISTRY_WIDTHS.forEach((width, index) => sheet.setColumnWidth(index + 1, width));
}

function previewDeployment() {
  runDeployment_(true);
}

function deployToClients() {
  const ui = SpreadsheetApp.getUi();
  const { version } = DEPLOY_CONFIG.library;
  const answer = ui.alert('Deploy to clients', `Install library version ${version} in every client of the list?`, ui.ButtonSet.YES_NO);
  if (answer === ui.Button.YES) runDeployment_(false);
}

function runDeployment_(isPreview) {
  const documentLock = LockService.getDocumentLock();
  if (!documentLock.tryLock(1000)) throw new Error('Another deployment is already running.');
  try {
    const sheet = SpreadsheetApp.getActive().getSheetByName(DEPLOY_CONFIG.registrySheet);
    if (!sheet || sheet.getLastRow() < 2) throw new Error('Add at least one client to the registry first.');

    const startedAt = Date.now();
    const files = buildClientFiles_();
    const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, REGISTRY_HEADERS.length).getValues();
    const clients = readClients_(values);
    const counts = {};

    clients.forEach((client) => {
      const hasTime = Date.now() - startedAt < DEPLOY_CONFIG.maxRunMs;
      const result = hasTime
        ? tryDeployClient_(sheet, client, files, isPreview)
        : { status: 'Pending', details: 'Time limit reached. Run it again to continue.' };
      // Las filas pendientes conservan su fecha, así la próxima ejecución empieza por ellas.
      const lastRun = hasTime ? new Date() : client.lastRun;
      counts[result.status] = (counts[result.status] || 0) + 1;
      sheet.getRange(client.rowNumber, REGISTRY_COLUMNS.status, 1, 3).setValues([[result.status, lastRun, result.details]]);
    });

    const summary = Object.keys(counts).map((status) => `${status}: ${counts[status]}`).join('\n');
    SpreadsheetApp.getUi().alert(isPreview ? 'Preview finished (no changes made)' : 'Deployment finished', summary, SpreadsheetApp.getUi().ButtonSet.OK);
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
  })).filter((client) => client.url);

  // Instalar dos veces en la misma hoja crearía dos menús.
  const idOf = (client) => (client.url.match(SPREADSHEET_URL) || [])[1];
  clients.forEach((client) => {
    client.isRepeated = Boolean(idOf(client)) && clients.some((other) => other !== client && idOf(other) === idOf(client));
  });
  return clients.sort((a, b) => Number(a.lastRun || 0) - Number(b.lastRun || 0));
}

/** El fallo de un cliente no debe detener a los demás. */
function tryDeployClient_(sheet, client, files, isPreview) {
  try {
    if (client.isRepeated) throw new Error('This spreadsheet is repeated in the list.');
    return deployClient_({
      spreadsheetId: parseSpreadsheetId_(client.url),
      scriptId: client.scriptId,
      files,
      isPreview,
      saveScriptId: (id) => {
        sheet.getRange(client.rowNumber, REGISTRY_COLUMNS.scriptId).setValue(id);
        SpreadsheetApp.flush();
      },
    });
  } catch (error) {
    console.error(`Row ${client.rowNumber}: ${error.stack}`);
    return { status: 'Error', details: error.message };
  }
}

/** @returns {{status: string, details: string}} */
function deployClient_({ spreadsheetId, scriptId, files, isPreview, saveScriptId }) {
  const spreadsheetName = SpreadsheetApp.openById(spreadsheetId).getName();
  if (scriptId && haveSameContent_(getProjectFiles_(scriptId), files)) {
    return { status: 'Up to date', details: spreadsheetName };
  }
  if (isPreview) return { status: scriptId ? 'Will update' : 'Will install', details: spreadsheetName };

  let targetId = scriptId;
  if (!targetId) {
    targetId = createBoundProject_(DEPLOY_CONFIG.projectTitle, spreadsheetId);
    // Se guarda antes de subir el código: si la subida falla, se reutiliza este proyecto.
    saveScriptId(targetId);
  }
  updateProjectFiles_(targetId, files);
  return { status: scriptId ? 'Updated' : 'Installed', details: spreadsheetName };
}
