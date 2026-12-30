/**
 * Funciones públicas de la biblioteca. Las demás terminan en "_", que las hace
 * privadas. Cada acción comprueba el acceso aquí, no solo en el menú.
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
    const sheetName = writeReportSheet_(spreadsheet, loadReport_(spreadsheet));
    spreadsheet.toast(`The report is ready in "${sheetName}".`, 'Admin');
  });
}

function createEmailDraft() {
  runAsAdmin_(() => {
    const ui = SpreadsheetApp.getUi();
    const answer = ui.prompt('Email draft', "Client's email address (leave it blank to add it later):", ui.ButtonSet.OK_CANCEL);
    if (answer.getSelectedButton() !== ui.Button.OK) return;
    const recipient = answer.getResponseText().trim();
    if (recipient && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(recipient)) throw new Error('That email address is not valid.');
    createReportDraft_(loadReport_(SpreadsheetApp.getActive()), recipient);
    ui.alert('The draft is in your Gmail. Review it before sending.');
  });
}

function loadReport_(spreadsheet) {
  const { sheetName, monthCell, yearCell } = CONFIG.budget;
  const sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) throw new Error(`The "${sheetName}" tab was not found.`);
  const period = { month: sheet.getRange(monthCell).getDisplayValue(), year: sheet.getRange(yearCell).getDisplayValue() };
  if (!period.month || !period.year) throw new Error('Choose a month in "Monthly Budget" first.');
  return buildReport_(parseBudget_(sheet.getDataRange().getValues()), period);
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
