/* global DEPLOY_CONFIG, REPORT_CONFIG, previousPeriod_, parseBudget_, buildReport_, assertValidRecipient_ */
import { byId, element, setUpTabs } from './dom.js';
import { richText, setLanguage, t, translatePage } from './i18n.js';
import { setUpImportDialog } from './import-dialog.js';
import { openReport } from './report-dialog.js';
import { buildBudgetRows, createClients, createImportedClient } from './sample-data.js';
import { LAST_DAY_OFFERED, nextRunDate } from './schedule.js';
import { setUpTooltips } from './tooltips.js';

const MONTHS_OFFERED = 3;
const STEP_MS = 350;
const NAMES_SHOWN = 3;
const { version } = DEPLOY_CONFIG.library;

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const formatDate = (date, options) => date.toLocaleDateString(t('locale'), options);
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const longMonth = (period) => formatDate(new Date(`${period.key}-15T12:00:00`), { month: 'long', year: 'numeric' });
const checkedClients = () => clients.filter((client) => client.wantsReport);

const periods = Array.from({ length: MONTHS_OFFERED }, (_, monthsAgo) => {
  const today = new Date();
  return previousPeriod_(new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1));
});

let clients = createClients();
let reportDay = REPORT_CONFIG.firstDayOfMonth;
let isRunning = false;
/** Una función, para poder repetir el último mensaje en otro idioma. */
let describeSummary = () => '';

function render() {
  byId('clients').replaceChildren(...clients.map(renderClient));
  byId('list-title').textContent = t('clientCount', clients.length);
  byId('deploy').textContent = t('deployTo', clients.length);
  byId('summary').textContent = describeSummary();
  ['preview', 'deploy', 'month', 'reset', 'open-import', 'check-all'].forEach((id) => { byId(id).disabled = isRunning; });
  renderSelection();
}

/** Todo lo que depende de las casillas: el botón "Run now" y la próxima ejecución automática. */
function renderSelection() {
  const checked = checkedClients();
  byId('run-reports').textContent = t('runNow', checked.length);
  byId('run-reports').disabled = isRunning || !checked.length;
  byId('run-scope').replaceChildren(...richText(checked.length ? t('runScope', summarizeNames(checked)) : t('runScopeEmpty')));
  byId('check-all').checked = checked.length === clients.length;
  byId('check-all').indeterminate = checked.length > 0 && checked.length < clients.length;
  renderNextRun(checked);
}

function summarizeNames(selected) {
  const names = selected.slice(0, NAMES_SHOWN).map((client) => client.name);
  const hidden = selected.length - names.length;
  return new Intl.ListFormat(t('locale')).format(hidden ? [...names, t('andMore', hidden)] : names);
}

function renderNextRun(checked) {
  const date = nextRunDate(new Date(), reportDay);
  byId('next-date').textContent = capitalize(formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' }));
  byId('next-scope').textContent = checked.length
    ? t('nextScope', longMonth(previousPeriod_(date)), checked.length)
    : t('nextScopeEmpty');
  byId('next-clients').replaceChildren(...checked.map((client) => element('li', { text: client.name })));
}

function renderClient(client) {
  const cell = (label, ...content) => element('td', {}, element('span', { className: 'row-label', text: label }), element('div', {}, ...content));
  const about = [client.email, client.notes].filter(Boolean).map((text) => detail(text));
  return element('tr', {},
    element('td', { className: 'selection' }, reportCheckbox(client)),
    element('th', { scope: 'row', text: client.name }, ...about),
    cell(t('adminMenu'), ...menuContent(client)),
    cell(t('lastReport'), ...reportContent(client)));
}

function reportCheckbox(client) {
  const input = element('input', { type: 'checkbox', checked: client.wantsReport, disabled: isRunning });
  input.setAttribute('aria-label', t('monthlyReportFor', client.name));
  input.onchange = () => {
    client.wantsReport = input.checked;
    renderSelection();
  };
  return element('label', { className: 'check' }, input, element('span', { className: 'row-label', text: t('monthlyReport') }));
}

function detail(text) {
  return element('span', { className: 'detail', text });
}

function badge(text, tone = '') {
  return element('span', { className: `badge ${tone}`, text });
}

function menuContent(client) {
  const isCurrent = client.installedVersion === version;
  const state = client.installedVersion
    ? badge(t(isCurrent ? 'current' : 'outdated', client.installedVersion), isCurrent ? 'good' : 'warn')
    : badge(t('notInstalled'));
  if (!client.lastRun) return [state];
  const time = client.lastRun.toLocaleTimeString(t('locale'), { hour: 'numeric', minute: '2-digit' });
  return [client.status === 'Error' ? badge(t('Error'), 'bad') : state, detail(`${t(client.details || client.status)}, ${time}`)];
}

function reportContent(client) {
  const { report } = client;
  if (!report) return [element('span', { className: 'muted', text: t('noReport') })];
  if (!report.model) return [badge(t('Error'), 'bad'), detail(`${capitalize(longMonth(report.period))}: ${translateReportError(report.message)}`)];
  const button = element('button', { type: 'button', className: 'compact', text: t('viewReport'), onclick: () => openReport(client, capitalize(longMonth(report.period))) });
  button.setAttribute('aria-label', t('viewReportFor', client.name));
  return [element('div', { className: 'outcome' }, element('div', {}, badge(t(report.status), 'good'), detail(capitalize(longMonth(report.period)))), button)];
}

/** El código real escribe sus errores en inglés. Aquí se traduce el que la demo puede mostrar. */
function translateReportError(message) {
  const [, cell, value] = message.match(/^Cell (\w+) should contain a number but contains "(.*)"\.$/) || [];
  return cell ? t('brokenCell', cell, value) : message;
}

function showSummary(describe) {
  describeSummary = describe;
  byId('summary').textContent = describe();
}

/** Recorre los clientes de uno en uno. El fallo de uno no detiene a los demás. */
async function processClients(getTitle, selected, process) {
  isRunning = true;
  render();
  const counts = {};
  for (const [index, client] of selected.entries()) {
    showSummary(() => t('working', index + 1, selected.length));
    await wait(STEP_MS);
    const status = process(client);
    counts[status] = (counts[status] || 0) + 1;
    render();
  }
  isRunning = false;
  render();
  showSummary(() => `${getTitle()}. ${Object.entries(counts).map(([status, count]) => `${t(status)}: ${count}`).join(', ')}.`);
}

/** Simulado: devuelve los mismos estados que deployer/Deployer.js, sin llamar a Google. */
function deployClient(client, isPreview) {
  client.lastRun = new Date();
  client.details = '';
  if (!client.hasEditAccess) {
    client.status = 'Error';
    client.details = 'noAccess';
  } else if (client.installedVersion === version) {
    client.status = 'Up to date';
  } else if (isPreview) {
    client.status = client.installedVersion ? 'Will update' : 'Will install';
  } else {
    client.status = client.installedVersion ? 'Updated' : 'Installed';
    client.installedVersion = version;
  }
  return client.status;
}

/** Usa las reglas reales del proyecto. Solo falta guardar la pestaña y el borrador en Google. */
function createReport(client, period) {
  try {
    assertValidRecipient_(client.email);
    const monthNumber = Number(period.key.slice(-2));
    const model = buildReport_(parseBudget_(buildBudgetRows(client, monthNumber)), period);
    client.report = { status: 'Draft ready', period, model };
  } catch (error) {
    client.report = { status: 'Error', period, message: error.message };
  }
  return client.report.status;
}

function renderDays() {
  byId('days').replaceChildren(...Array.from({ length: LAST_DAY_OFFERED }, (_, index) => {
    const day = index + 1;
    const input = element('input', { type: 'radio', name: 'report-day', value: String(day), checked: day === reportDay });
    input.setAttribute('aria-label', t('day', day));
    input.onchange = () => {
      reportDay = day;
      renderSelection();
    };
    return element('label', {}, input, element('span', { text: String(day) }));
  }));
}

function addClients(imported) {
  const added = imported.map((row, index) => {
    const position = clients.length + index;
    return createImportedClient({ ...row, name: row.name || t('unnamedClient', position + 1) }, position);
  });
  clients = [...clients, ...added];
  render();
  showSummary(() => t('clientsAdded', added.length));
}

function reset() {
  clients = createClients();
  reportDay = REPORT_CONFIG.firstDayOfMonth;
  byId('month').value = '0';
  describeSummary = () => '';
  renderDays();
  render();
}

function renderMonths() {
  const selected = byId('month').value || '0';
  byId('month').replaceChildren(...periods.map((period, index) => element('option', { value: String(index), text: capitalize(longMonth(period)) })));
  byId('month').value = selected;
}

function renderLanguage() {
  translatePage();
  byId('schedule-note').textContent = t('scheduleNote', REPORT_CONFIG.firstDayOfMonth);
  renderMonths();
  renderDays();
  render();
}

const selectView = setUpTabs(['clients', 'schedule']);

byId('preview').onclick = () => processClients(() => t('previewDone'), clients, (client) => deployClient(client, true));
byId('deploy').onclick = () => {
  byId('confirm-title').textContent = t('confirmTitle', version, clients.length);
  byId('confirm').returnValue = '';
  byId('confirm').showModal();
};
byId('confirm').onclose = () => {
  if (byId('confirm').returnValue === 'accept') processClients(() => t('deployDone'), clients, (client) => deployClient(client, false));
};
byId('run-reports').onclick = () => {
  const period = periods[Number(byId('month').value)];
  const selected = checkedClients();
  // Como en la hoja, se borra el resultado anterior de los marcados.
  selected.forEach((client) => { client.report = null; });
  processClients(() => t('reportsDone', longMonth(period)), selected, (client) => createReport(client, period));
};
byId('check-all').onchange = () => {
  clients.forEach((client) => { client.wantsReport = byId('check-all').checked; });
  render();
};
byId('edit-clients').onclick = () => {
  selectView('clients');
  byId('tab-clients').focus();
};
byId('reset').onclick = reset;
document.querySelectorAll('[data-language]').forEach((button) => {
  button.onclick = () => {
    setLanguage(button.dataset.language);
    renderLanguage();
  };
});

setUpImportDialog({ getExistingIds: () => clients.map((client) => client.spreadsheetId), onAccept: addClients });
setUpTooltips();
selectView('clients');
renderLanguage();
