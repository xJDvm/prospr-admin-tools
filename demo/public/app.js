/* global DEPLOY_CONFIG, REPORT_CONFIG, previousPeriod_, parseBudget_, buildReport_, buildReportRows_,
   assertValidRecipient_, buildEmailHtml_, formatMoney_, formatPercent_ */
import { buildBudgetRows, createClients } from './sample-data.js';

const MONTHS_OFFERED = 3;
const STEP_MS = 450;
const { version } = DEPLOY_CONFIG.library;

const byId = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const longMonth = (period) => new Date(`${period.key}-15T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

const periods = Array.from({ length: MONTHS_OFFERED }, (_, monthsAgo) => {
  const today = new Date();
  return previousPeriod_(new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1));
});

let clients = createClients();
let isRunning = false;

/** `createElement` y `textContent`: ningún dato se interpreta como HTML. */
function element(tag, { className = '', text = '', ...properties } = {}, ...children) {
  const node = Object.assign(document.createElement(tag), { className, textContent: text }, properties);
  node.append(...children);
  return node;
}

function detail(text, tone = '') {
  return element('span', { className: `detail ${tone}`, text });
}

function render() {
  byId('clients').replaceChildren(...clients.map(renderClient));
  ['preview', 'deploy', 'run-reports', 'month', 'reset'].forEach((id) => { byId(id).disabled = isRunning; });
}

function renderClient(client) {
  const cell = (label, ...content) => element('td', {}, element('span', { className: 'row-label', text: label }), element('div', {}, ...content));
  const lastRun = client.lastRun
    ? client.lastRun.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : 'Not yet';

  return element('tr', {},
    element('th', { scope: 'row', text: client.name }, detail(client.email)),
    cell('Admin menu', ...menuContent(client)),
    cell('Last run', element('span', { className: 'time', text: lastRun })),
    cell('Automatic report', reportSwitch(client)),
    cell('Last report', ...reportContent(client)));
}

function menuContent(client) {
  const content = [client.installedVersion ? `Version ${client.installedVersion}` : 'Not installed'];
  if (client.status) content.push(detail(client.details || client.status, toneOf(client.status)));
  return content;
}

function reportContent(client) {
  const { report } = client;
  if (!report) return ['None yet'];
  if (!report.model) return [longMonth(report.period), detail(report.message, toneOf(report.status))];
  const button = element('button', { type: 'button', text: 'View report', onclick: () => openReport(client) });
  button.setAttribute('aria-label', `View report for ${client.name}`);
  return [longMonth(report.period), detail(report.status, 'good'), button];
}

function reportSwitch(client) {
  const input = element('input', { type: 'checkbox', checked: client.wantsReport, disabled: isRunning });
  input.setAttribute('role', 'switch');
  input.setAttribute('aria-label', `Automatic report for ${client.name}`);
  const state = element('span', { text: client.wantsReport ? 'On' : 'Off' });
  input.onchange = () => {
    client.wantsReport = input.checked;
    state.textContent = input.checked ? 'On' : 'Off';
  };
  return element('label', { className: 'switch' }, input, element('span', { className: 'track' }), state);
}

function toneOf(status) {
  if (status === 'Error') return 'bad';
  return ['Installed', 'Updated', 'Up to date', 'Draft ready'].includes(status) ? 'good' : '';
}

/** Recorre los clientes de uno en uno. El fallo de uno no detiene a los demás. */
async function processClients(title, selected, process) {
  isRunning = true;
  byId('summary').textContent = 'Working...';
  render();
  const counts = {};
  for (const client of selected) {
    await wait(STEP_MS);
    const status = process(client);
    counts[status] = (counts[status] || 0) + 1;
    render();
  }
  isRunning = false;
  render();
  const totals = Object.entries(counts).map(([status, count]) => `${status}: ${count}`).join(', ');
  byId('summary').textContent = `${title}. ${totals || 'There are no clients to process'}.`;
}

/** Simulado: devuelve los mismos estados que deployer/Deployer.js, sin llamar a Google. */
function deployClient(client, isPreview) {
  client.lastRun = new Date();
  client.details = '';
  if (!client.hasEditAccess) {
    client.status = 'Error';
    client.details = 'You do not have permission to access the requested document.';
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
    const model = buildReport_(parseBudget_(buildBudgetRows(client, periodMonth(period))), period);
    client.report = { status: 'Draft ready', period, model };
  } catch (error) {
    client.report = { status: 'Error', period, message: error.message };
  }
  return client.report.status;
}

function periodMonth(period) {
  return Number(period.key.slice(-2));
}

function openReport(client) {
  const { model, period } = client.report;
  byId('report-title').textContent = client.name;
  byId('report-period').textContent = longMonth(period);
  // La primera fila es el título, que ya se muestra arriba.
  byId('report-rows').replaceChildren(...buildReportRows_(model).slice(2).map(renderReportRow));
  byId('email-recipient').textContent = `To: ${client.email}`;
  byId('email-body').srcdoc = buildEmailHtml_(model);
  selectTab('sheet');
  byId('report').showModal();
}

function renderReportRow({ type, values, favorable }) {
  const tone = type === 'driver' ? (favorable ? 'favorable' : 'unfavorable') : '';
  if (type === 'explanation' || type === 'blank') {
    return element('tr', { className: type }, element('td', { colSpan: values.length, text: values[0] }));
  }
  return element('tr', { className: `${type} ${tone}` }, ...values.map((value, column) => element('td', { text: formatValue(value, column) })));
}

function formatValue(value, column) {
  if (typeof value !== 'number') return value;
  return column === 4 ? formatPercent_(value) : formatMoney_(value);
}

function selectTab(selected) {
  ['sheet', 'email'].forEach((name) => {
    const isSelected = name === selected;
    byId(`tab-${name}`).setAttribute('aria-selected', String(isSelected));
    byId(`tab-${name}`).tabIndex = isSelected ? 0 : -1;
    byId(`panel-${name}`).hidden = !isSelected;
  });
}

byId('month').replaceChildren(...periods.map((period, index) => element('option', { value: String(index), text: longMonth(period) })));
byId('schedule').textContent = `In Google Sheets, automatic reports run from day ${REPORT_CONFIG.firstDayOfMonth} of each month for the clients that are on. Emails are drafts and are never sent automatically.`;
byId('confirm-text').textContent = `Install version ${version} for every client in the list?`;

byId('preview').onclick = () => processClients('Preview finished, no changes made', clients, (client) => deployClient(client, true));
byId('deploy').onclick = () => { byId('confirm').returnValue = ''; byId('confirm').showModal(); };
byId('confirm').onclose = () => {
  if (byId('confirm').returnValue === 'accept') processClients('Deployment finished', clients, (client) => deployClient(client, false));
};
byId('run-reports').onclick = () => {
  const period = periods[Number(byId('month').value)];
  const selected = clients.filter((client) => client.wantsReport);
  selected.forEach((client) => { client.report = null; });
  processClients(`Reports for ${longMonth(period)}`, selected, (client) => createReport(client, period));
};
byId('reset').onclick = () => {
  clients = createClients();
  byId('month').value = '0';
  byId('summary').textContent = '';
  render();
};
byId('close-report').onclick = () => byId('report').close();
['sheet', 'email'].forEach((name, index, names) => {
  byId(`tab-${name}`).onclick = () => selectTab(name);
  byId(`tab-${name}`).onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const next = names[1 - index];
    selectTab(next);
    byId(`tab-${next}`).focus();
  };
});

render();
