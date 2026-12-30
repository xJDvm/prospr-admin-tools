/* global buildReportRows_, buildEmailHtml_, formatMoney_, formatPercent_ */
import { byId, element, setUpTabs } from './dom.js';
import { t } from './i18n.js';

const selectTab = setUpTabs(['sheet', 'email']);

export function openReport(client, periodName) {
  const { model } = client.report;
  byId('report-title').textContent = client.name;
  byId('report-period').textContent = client.hasBorrowedFigures ? t('sampleFigures', periodName) : periodName;
  // La primera fila es el título, que ya se muestra arriba.
  byId('report-rows').replaceChildren(...buildReportRows_(model).slice(2).map(renderRow));
  byId('email-recipient').textContent = client.email ? t('recipient', client.email) : t('noRecipient');
  byId('email-body').srcdoc = buildEmailHtml_(model);
  selectTab('sheet');
  byId('report').showModal();
}

function renderRow({ type, values, favorable }) {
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

byId('close-report').onclick = () => byId('report').close();
