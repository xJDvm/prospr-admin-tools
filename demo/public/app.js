/* global DEPLOY_CONFIG, REPORT_CONFIG, previousPeriod_, parseBudget_, buildReport_, assertValidRecipient_ */
import { byId, element, plural, setUpTabs } from './dom.js';
import { setUpImportDialog } from './import-dialog.js';
import { openReport } from './report-dialog.js';
import { buildBudgetRows, createClients, createImportedClient } from './sample-data.js';
import { LAST_DAY_OFFERED, nextRunDate, ordinal } from './schedule.js';
import { setUpTooltips } from './tooltips.js';

const MONTHS_OFFERED = 3;
const STEP_MS = 350;
const NAMES_SHOWN = 3;
const { version } = DEPLOY_CONFIG.library;

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const formatDate = (date, options) => date.toLocaleDateString('en-US', options);
const longMonth = (period) => formatDate(new Date(`${period.key}-15T12:00:00`), { month: 'long', year: 'numeric' });
const checkedClients = () => clients.filter((client) => client.wantsReport);

const periods = Array.from({ length: MONTHS_OFFERED }, (_, monthsAgo) => {
  const today = new Date();
  return previousPeriod_(new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1));
});

let clients = createClients();
let reportDay = REPORT_CONFIG.firstDayOfMonth;
let isRunning = false;

function render() {
  byId('clients').replaceChildren(...clients.map(renderClient));
  byId('list-title').textContent = plural(clients.length, 'client');
  byId('deploy').textContent = `Deploy to ${clients.length === 1 ? '1 client' : `all ${clients.length} clients`}`;
  ['preview', 'deploy', 'month', 'reset', 'open-import', 'check-all'].forEach((id) => { byId(id).disabled = isRunning; });
  renderSelection();
}

/** Todo lo que depende de las casillas: el botón "Run now" y la próxima ejecución automática. */
function renderSelection() {
  const checked = checkedClients();
  byId('run-reports').textContent = checked.length ? `Run now for ${plural(checked.length, 'checked client')}` : 'Run now';
  byId('run-reports').disabled = isRunning || !checked.length;
  byId('run-scope').replaceChildren(...(checked.length
    ? ['Only for the checked clients: ', element('strong', { text: summarizeNames(checked) }), '.']
    : ['Check at least one client in the list to create its report.']));
  byId('check-all').checked = checked.length === clients.length;
  byId('check-all').indeterminate = checked.length > 0 && checked.length < clients.length;
  renderNextRun(checked);
}

function summarizeNames(selected) {
  const names = selected.slice(0, NAMES_SHOWN).map((client) => client.name);
  const hidden = selected.length - names.length;
  return new Intl.ListFormat('en').format(hidden ? [...names, `${hidden} more`] : names);
}

function renderNextRun(checked) {
  const date = nextRunDate(new Date(), reportDay);
  byId('next-date').textContent = formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' });
  byId('next-scope').textContent = checked.length
    ? `Creates the ${longMonth(previousPeriod_(date))} report for ${plural(checked.length, 'checked client')}:`
    : 'No client is checked, so no report will be created.';
  byId('next-clients').replaceChildren(...checked.map((client) => element('li', { text: client.name })));
}

function renderClient(client) {
  const cell = (label, ...content) => element('td', {}, element('span', { className: 'row-label', text: label }), element('div', {}, ...content));
  const about = [client.email, client.notes].filter(Boolean).map((text) => detail(text));
  return element('tr', {},
    element('td', { className: 'selection' }, reportCheckbox(client)),
    element('th', { scope: 'row', text: client.name }, ...about),
    cell('Admin menu', ...menuContent(client)),
    cell('Last report', ...reportContent(client)));
}

function reportCheckbox(client) {
  const input = element('input', { type: 'checkbox', checked: client.wantsReport, disabled: isRunning });
  input.setAttribute('aria-label', `Monthly report for ${client.name}`);
  input.onchange = () => {
    client.wantsReport = input.checked;
    renderSelection();
  };
  return element('label', { className: 'check' }, input, element('span', { className: 'row-label', text: 'Monthly report' }));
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
    ? badge(isCurrent ? `Version ${version}` : `Version ${client.installedVersion}, outdated`, isCurrent ? 'good' : 'warn')
    : badge('Not installed');
  if (!client.lastRun) return [state];
  const time = client.lastRun.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return [client.status === 'Error' ? badge('Error', 'bad') : state, detail(`${client.details || client.status}, ${time}`)];
}

function reportContent(client) {
  const { report } = client;
  if (!report) return [element('span', { className: 'muted', text: 'None yet' })];
  if (!report.model) return [badge('Error', 'bad'), detail(`${longMonth(report.period)}: ${report.message}`)];
  const button = element('button', { type: 'button', className: 'compact', text: 'View report', onclick: () => openReport(client, longMonth(report.period)) });
  button.setAttribute('aria-label', `View report for ${client.name}`);
  return [element('div', { className: 'outcome' }, element('div', {}, badge(report.status, 'good'), detail(longMonth(report.period))), button)];
}

/** Recorre los clientes de uno en uno. El fallo de uno no detiene a los demás. */
async function processClients(title, selected, process) {
  isRunning = true;
  render();
  const counts = {};
  for (const [index, client] of selected.entries()) {
    byId('summary').textContent = `Working on ${index + 1} of ${selected.length}...`;
    await wait(STEP_MS);
    const status = process(client);
    counts[status] = (counts[status] || 0) + 1;
    render();
  }
  isRunning = false;
  render();
  byId('summary').textContent = `${title}. ${Object.entries(counts).map(([status, count]) => `${status}: ${count}`).join(', ')}.`;
}

/** Simulado: devuelve los mismos estados que deployer/Deployer.js, sin llamar a Google. */
function deployClient(client, isPreview) {
  client.lastRun = new Date();
  client.details = '';
  if (!client.hasEditAccess) {
    client.status = 'Error';
    client.details = 'You do not have permission to access the requested document';
  } else if (client.installedVersion === version) {
    client.status = 'Up to date';
  } else if (isPreview) {
    client.status = client.installedVersion ? 'Will update' : 'Will install';
    client.details = `${client.status} version ${version}`.replace('update', 'update to');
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
    input.setAttribute('aria-label', ordinal(day));
    input.onchange = () => {
      reportDay = day;
      renderSelection();
    };
    return element('label', {}, input, element('span', { text: String(day) }));
  }));
}

function addClients(imported) {
  const added = imported.map((row, index) => createImportedClient(row, clients.length + index));
  clients = [...clients, ...added];
  render();
  byId('summary').textContent = `${plural(added.length, 'client')} added. Check the ones that should get a report.`;
}

function reset() {
  clients = createClients();
  reportDay = REPORT_CONFIG.firstDayOfMonth;
  byId('month').value = '0';
  byId('summary').textContent = '';
  renderDays();
  render();
}

const selectView = setUpTabs(['clients', 'schedule']);
byId('month').replaceChildren(...periods.map((period, index) => element('option', { value: String(index), text: longMonth(period) })));
byId('real-day').textContent = String(REPORT_CONFIG.firstDayOfMonth);

byId('preview').onclick = () => processClients('Preview finished, no changes made', clients, (client) => deployClient(client, true));
byId('deploy').onclick = () => {
  byId('confirm-title').textContent = `Install version ${version} for ${plural(clients.length, 'client')}?`;
  byId('confirm').returnValue = '';
  byId('confirm').showModal();
};
byId('confirm').onclose = () => {
  if (byId('confirm').returnValue === 'accept') processClients('Deployment finished', clients, (client) => deployClient(client, false));
};
byId('run-reports').onclick = () => {
  const period = periods[Number(byId('month').value)];
  const selected = checkedClients();
  // Como en la hoja, se borra el resultado anterior de los marcados.
  selected.forEach((client) => { client.report = null; });
  processClients(`Reports for ${longMonth(period)}`, selected, (client) => createReport(client, period));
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

setUpImportDialog({ getExistingIds: () => clients.map((client) => client.spreadsheetId), onAccept: addClients });
setUpTooltips();
selectView('clients');
reset();
