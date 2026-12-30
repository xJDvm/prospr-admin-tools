/**
 * Reporte mensual automático de los clientes marcados en "Monthly report".
 *
 * Un activador revisa la lista cada día y prepara el mes anterior de quien aún no lo
 * tenga. Así un error o una lista larga se resuelven solos al día siguiente. Los
 * borradores quedan en el Gmail de la persona que pulsó "Turn on".
 */
const REPORT_TRIGGER = 'runScheduledReports';
const MONTH_NAMES = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

function turnOnMonthlyReports() {
  requirePermissions_();
  removeReportTriggers_();
  ScriptApp.newTrigger(REPORT_TRIGGER).timeBased().everyDays(1).atHour(REPORT_CONFIG.hour).create();
  SpreadsheetApp.getUi().alert(
    `Monthly reports are on. From day ${REPORT_CONFIG.firstDayOfMonth} of each month, the checked clients get last month's report, ` +
    'and the email drafts appear in your Gmail. Nothing is sent automatically.',
  );
}

function turnOffMonthlyReports() {
  requirePermissions_();
  removeReportTriggers_();
  SpreadsheetApp.getUi().alert('Monthly reports are off. If another person turned them on, that person must turn them off.');
}

function runReportsNow() {
  requirePermissions_();
  const ui = SpreadsheetApp.getUi();
  const lastMonth = previousPeriod_(new Date());
  const answer = ui.prompt('Run monthly reports', `Month to report, as YYYY-MM (blank for ${lastMonth.key}):`, ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const period = answer.getResponseText().trim() ? parsePeriod_(answer.getResponseText()) : lastMonth;
  const summary = runReports_(period, (client) => client.wantsReport);
  showSummary_(`Reports for ${period.key}`, Object.keys(summary).length ? summary : { 'Checked clients': 0 });
}

function runScheduledReports() {
  const today = new Date();
  if (today.getDate() < REPORT_CONFIG.firstDayOfMonth) return;
  const period = previousPeriod_(today);
  runReports_(period, (client) => client.wantsReport && client.lastReport !== period.key);
}

function runReports_(period, isSelected) {
  return withRegistry_((sheet, clients) => processClients_(clients.filter(isSelected), (client, hasTime) => {
    const result = hasTime
      ? tryCreateReport_(client, period)
      : { status: 'Pending', details: 'Time limit reached. The rest continues in the next run.' };
    if (result.status === 'Draft ready') {
      // Como texto, porque Sheets convertiría "2025-01" en una fecha.
      sheet.getRange(client.rowNumber, REGISTRY_COLUMNS.lastReport).setNumberFormat('@').setValue(period.key);
    }
    sheet.getRange(client.rowNumber, REGISTRY_COLUMNS.reportResult).setValue(`${period.key} - ${result.status}: ${result.details}`);
    SpreadsheetApp.flush();
    return result.status;
  }));
}

/** El fallo de un cliente no debe detener a los demás. */
function tryCreateReport_(client, period) {
  try {
    assertNotRepeated_(client);
    const spreadsheet = SpreadsheetApp.openById(parseSpreadsheetId_(client.url));
    ProsprAdmin.createReportForPeriod(spreadsheet, { month: period.month, year: period.year }, client.email);
    return { status: 'Draft ready', details: client.email || 'add the recipient in Gmail' };
  } catch (error) {
    console.error(`Row ${client.rowNumber}: ${error.stack}`);
    return { status: 'Error', details: error.message };
  }
}

function removeReportTriggers_() {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === REPORT_TRIGGER)
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
}

function previousPeriod_(date) {
  const lastMonth = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return toPeriod_(lastMonth.getFullYear(), lastMonth.getMonth() + 1);
}

function parsePeriod_(text) {
  const match = text.trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) throw new Error('Write the month as YYYY-MM, for example 2025-01.');
  return toPeriod_(Number(match[1]), Number(match[2]));
}

function toPeriod_(year, monthNumber) {
  return { key: `${year}-${String(monthNumber).padStart(2, '0')}`, month: MONTH_NAMES[monthNumber - 1], year: String(year) };
}
