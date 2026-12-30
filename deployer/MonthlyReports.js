/**
 * Reporte mensual automático. La casilla "Monthly report" lo activa o desactiva.
 *
 * Un activador revisa la lista cada día y prepara el mes anterior de quien aún no lo
 * tenga. Así un error o una lista larga se resuelven solos al día siguiente. Los
 * borradores quedan en el Gmail de la persona que pulsó "Set up".
 */
const REPORT_TRIGGER = 'runScheduledReports';
const MONTH_NAMES = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

/** Crea la revisión diaria una sola vez. Si no hay casillas marcadas, no hace nada. */
function scheduleReports_() {
  const isScheduled = ScriptApp.getProjectTriggers().some((trigger) => trigger.getHandlerFunction() === REPORT_TRIGGER);
  if (isScheduled) return;
  ScriptApp.newTrigger(REPORT_TRIGGER).timeBased().everyDays(1).atHour(REPORT_CONFIG.hour).create();
}

function runReportsNow() {
  requirePermissions_();
  const ui = SpreadsheetApp.getUi();
  const lastMonth = previousPeriod_(new Date());
  const answer = ui.prompt('Run monthly reports', `Month to report, as YYYY-MM (blank for ${lastMonth.key}):`, ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const period = answer.getResponseText().trim() ? parsePeriod_(answer.getResponseText()) : lastMonth;
  showSummary_(`Reports for ${period.key}`, runReports_(period, (client) => client.wantsReport));
}

function runScheduledReports() {
  const today = new Date();
  if (today.getDate() < REPORT_CONFIG.firstDayOfMonth) return;
  const period = previousPeriod_(today);
  runReports_(period, (client) => client.wantsReport && !hasReport_(client, period));
}

function runReports_(period, isSelected) {
  return withRegistry_((sheet, clients) => {
    const selected = clients.filter(isSelected);
    // Se borra el resultado anterior para que lo que se vea sea siempre de esta ejecución.
    selected.forEach((client) => sheet.getRange(client.rowNumber, REGISTRY_COLUMNS.lastReport, 1, 2).clearContent());
    SpreadsheetApp.flush();

    return processClients_(selected, (client, hasTime) => {
      const result = hasTime
        ? tryCreateReport_(client, period)
        : { status: 'Pending', details: 'Time limit reached. The rest continues in the next run.' };
      const isReady = result.status === 'Draft ready';
      if (isReady) rememberReport_(client, period);
      // Como texto, porque Sheets convertiría "2025-01" en una fecha.
      sheet.getRange(client.rowNumber, REGISTRY_COLUMNS.lastReport, 1, 2).setNumberFormat('@')
        .setValues([[isReady ? period.key : '', `${period.key} - ${result.status}: ${result.details}`]]);
      SpreadsheetApp.flush();
      return result.status;
    });
  });
}

/**
 * El último mes hecho se guarda aparte de las columnas, que son solo informativas. Así,
 * borrarlas o repetir un mes antiguo no provoca un segundo borrador del mes actual.
 */
function hasReport_(client, period) {
  const lastPeriod = PropertiesService.getDocumentProperties().getProperty(reportKey_(client));
  return Boolean(lastPeriod) && lastPeriod >= period.key;
}

function rememberReport_(client, period) {
  if (!hasReport_(client, period)) PropertiesService.getDocumentProperties().setProperty(reportKey_(client), period.key);
}

function reportKey_(client) {
  return `lastReport:${client.spreadsheetId}`;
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
