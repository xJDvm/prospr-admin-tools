/** Crea un borrador en Gmail. Nunca se envía: antes lo revisa una persona. */
function createReportDraft_(report, recipient) {
  assertValidRecipient_(recipient);
  GmailApp.createDraft(recipient, `Your monthly budget report - ${report.month} ${report.year}`, buildEmailText_(report), {
    htmlBody: buildEmailHtml_(report),
  });
}

function assertValidRecipient_(recipient) {
  if (recipient && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(recipient)) throw new Error('The email address is not valid.');
}

function buildEmailText_(report) {
  const totals = (line) => `${line.name}: ${formatMoney_(line.actual)} (Actual) vs ${formatMoney_(line.planned)} (Planned)`;
  const lines = ['Hello,', '', emailIntro_(report), '', ...report.summary.map(totals), ''];
  report.categories.forEach((category) => {
    lines.push(totals(category));
    if (!category.flagged) return;
    lines.push(`  ${category.explanation}`, ...category.drivers.map((driver) => `  - ${describeDriver_(driver)}`), '');
  });
  return lines.concat(['', 'If you have any questions, just reply to this email.']).join('\n');
}

function buildEmailHtml_(report) {
  const cell = 'padding:8px 10px;border-bottom:1px solid #dde3ea;';
  const amount = `${cell}text-align:right;white-space:nowrap;`;
  const row = (line, bold) => `<tr style="${bold ? 'font-weight:bold;' : ''}">` +
    `<td style="${cell}">${escapeHtml_(line.name)}</td>` +
    `<td style="${amount}">${formatMoney_(line.planned)}</td><td style="${amount}">${formatMoney_(line.actual)}</td></tr>`;
  const details = (category) => {
    const color = category.favorable ? '#d9ead3' : '#f4cccc';
    const items = category.drivers.map((driver) => `<li>${escapeHtml_(describeDriver_(driver))}</li>`).join('');
    return `<tr><td colspan="3" style="${cell}background:${color};">${escapeHtml_(category.explanation)}` +
      `<ul style="margin:6px 0 0;padding-left:20px;">${items}</ul></td></tr>`;
  };
  const head = '<tr style="background:#1f3a5f;color:#ffffff;text-align:left;"><th style="padding:8px 10px;">Category</th>' +
    '<th style="padding:8px 10px;text-align:right;">Planned</th><th style="padding:8px 10px;text-align:right;">Actual</th></tr>';

  return '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1d2328;max-width:640px;">' +
    `<p>Hello,</p><p>${escapeHtml_(emailIntro_(report))}</p>` +
    `<table style="border-collapse:collapse;width:100%;">${head}` +
    report.summary.map((line) => row(line, true)).join('') +
    report.categories.map((category) => row(category, category.flagged) + (category.flagged ? details(category) : '')).join('') +
    '</table><p>If you have any questions, just reply to this email.</p></div>';
}

function emailIntro_(report) {
  const count = report.categories.filter((category) => category.flagged).length;
  const highlight = count === 0
    ? 'Everything stayed close to the plan.'
    : `${count} ${count === 1 ? 'category was' : 'categories were'} noticeably different from the plan.`;
  return `Here is your budget summary for ${report.month} ${report.year}. ${highlight}`;
}

function escapeHtml_(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, (character) => entities[character]);
}
