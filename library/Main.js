/**
 * Funciones públicas de la biblioteca. Las demás terminan en "_", que las hace
 * privadas. Cada acción del menú comprueba el acceso aquí, no solo al mostrarlo.
 */

/** Añade el menú Admin bloqueado. Se llama desde onOpen() en la hoja del cliente. */
function onOpen() {
  renderLockedMenu_();
}

/**
 * Usa una ventana estándar y no una HTML. Con varias cuentas de Google abiertas,
 * la HTML se ejecuta con la cuenta principal del navegador, no con la de la hoja.
 */
function unlock() {
  // Google deja aprobar solo una parte de los permisos: si falta alguno, se vuelve a pedir.
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('Admin access', 'Admin code:', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const result = tryUnlock_(answer.getResponseText());
  if (!result.ok) {
    ui.alert(result.message);
    return;
  }
  renderUnlockedMenu_();
  SpreadsheetApp.getActive().toast(result.message, 'Admin');
}

function lock() {
  closeSession_();
  renderLockedMenu_();
}

function createReportSheet() {
  runAsAdmin_(() => {
    const spreadsheet = SpreadsheetApp.getActive();
    const sheet = writeReportSheet_(spreadsheet, loadReport_(spreadsheet));
    spreadsheet.setActiveSheet(sheet);
    spreadsheet.toast(`The report is ready in "${sheet.getName()}".`, 'Admin');
  });
}

function createEmailDraft() {
  runAsAdmin_(() => {
    const ui = SpreadsheetApp.getUi();
    const answer = ui.prompt('Email draft', "Client's email address (leave it blank to add it later):", ui.ButtonSet.OK_CANCEL);
    if (answer.getSelectedButton() !== ui.Button.OK) return;
    const recipient = answer.getResponseText().trim();
    createReportDraft_(loadReport_(SpreadsheetApp.getActive()), recipient);
    ui.alert('The draft is in your Gmail. Review it before sending.');
  });
}

/**
 * Crea la pestaña y el borrador de un mes concreto, sin menú ni código. La usa la
 * lista de clientes. No da acceso extra: quien la ejecuta ya debe poder editar la hoja.
 *
 * @param {Spreadsheet} spreadsheet
 * @param {{month: string, year: string}} period Por ejemplo, { month: 'Jan', year: '2025' }.
 * @param {string} recipient Correo del cliente, o vacío para añadirlo después.
 */
function createReportForPeriod(spreadsheet, period, recipient) {
  assertValidRecipient_(recipient);
  const report = loadReportForPeriod_(spreadsheet, period);
  if (report.categories.every((category) => category.actual === 0)) {
    throw new Error(`There are no transactions for ${period.month} ${period.year} yet.`);
  }
  writeReportSheet_(spreadsheet, report);
  createReportDraft_(report, recipient);
}

function loadReport_(spreadsheet) {
  const { monthCell, yearCell } = CONFIG.budget;
  const sheet = getBudgetSheet_(spreadsheet);
  const period = { month: sheet.getRange(monthCell).getDisplayValue(), year: sheet.getRange(yearCell).getDisplayValue() };
  if (!period.month || !period.year) throw new Error('Choose a month in "Monthly Budget" first.');
  return buildReport_(parseBudget_(sheet.getDataRange().getValues()), period);
}

/** La hoja calcula un solo mes a la vez: se elige el pedido, se lee y se deja como estaba. */
function loadReportForPeriod_(spreadsheet, period) {
  const monthCell = getBudgetSheet_(spreadsheet).getRange(CONFIG.budget.monthCell);
  const originalMonth = monthCell.getValue();
  try {
    monthCell.setValue(period.month);
    SpreadsheetApp.flush();
    const report = loadReport_(spreadsheet);
    if (report.month !== period.month || report.year !== period.year) {
      throw new Error(`The plan covers ${report.month} ${report.year}, not ${period.month} ${period.year}.`);
    }
    return report;
  } finally {
    monthCell.setValue(originalMonth);
    SpreadsheetApp.flush();
  }
}

function getBudgetSheet_(spreadsheet) {
  const { sheetName } = CONFIG.budget;
  const sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) throw new Error(`The "${sheetName}" tab was not found.`);
  return sheet;
}

function runAsAdmin_(action) {
  const ui = SpreadsheetApp.getUi();
  if (!isUnlocked_()) {
    renderLockedMenu_();
    ui.alert('Your admin session has expired. Unlock the Admin menu again.');
    return;
  }
  try {
    action();
  } catch (error) {
    console.error(error);
    ui.alert('The action could not be completed', error.message, ui.ButtonSet.OK);
  }
}

/** Las opciones llaman a funciones de la hoja del cliente: ver client/AdminMenu.js. */
function renderLockedMenu_() {
  SpreadsheetApp.getUi().createMenu('Admin').addItem('Unlock...', 'adminUnlock').addToUi();
}

function renderUnlockedMenu_() {
  SpreadsheetApp.getUi().createMenu('Admin')
    .addItem('Create monthly report', 'adminCreateReportSheet')
    .addItem('Create report email draft', 'adminCreateEmailDraft')
    .addSeparator()
    .addItem('Lock', 'adminLock')
    .addToUi();
}
