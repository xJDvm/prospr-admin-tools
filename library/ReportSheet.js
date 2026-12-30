const REPORT_COLORS = Object.freeze({
  header: '#1f3a5f', headerText: '#ffffff', category: '#eef2f7', favorable: '#d9ead3', unfavorable: '#f4cccc',
});
const REPORT_WIDTH = 5;

/** Writes the report to its own tab. Running it again refreshes the same month. */
function writeReportSheet_(spreadsheet, report) {
  const name = `Monthly Report - ${report.month} ${report.year}`;
  const sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name, spreadsheet.getNumSheets());
  sheet.clear();

  const rows = buildReportRows_(report);
  sheet.getRange(1, 1, rows.length, REPORT_WIDTH).setValues(rows.map((row) => row.values)).setVerticalAlignment('middle');
  sheet.getRange(1, 2, rows.length, 3).setNumberFormat('$#,##0.00;-$#,##0.00').setHorizontalAlignment('right');
  sheet.getRange(1, 5, rows.length, 1).setNumberFormat('0%').setHorizontalAlignment('right');

  rows.forEach((row, index) => {
    const range = sheet.getRange(index + 1, 1, 1, REPORT_WIDTH);
    if (row.type === 'title') range.setFontSize(14).setFontWeight('bold');
    if (row.type === 'header') {
      range.setFontWeight('bold').setBackground(REPORT_COLORS.header).setFontColor(REPORT_COLORS.headerText);
    }
    if (row.type === 'category') range.setFontWeight('bold').setBackground(REPORT_COLORS.category);
    if (row.type === 'explanation') range.setFontStyle('italic');
    if (row.type === 'driver') {
      range.setBackground(row.favorable ? REPORT_COLORS.favorable : REPORT_COLORS.unfavorable);
    }
  });
  sheet.setColumnWidth(1, 380).setColumnWidths(2, REPORT_WIDTH - 1, 110);
  spreadsheet.setActiveSheet(sheet);
  return name;
}

/** Pure function: the rows and their type, without any formatting calls. */
function buildReportRows_(report) {
  const blank = () => ({ type: 'blank', values: ['', '', '', '', ''] });
  const text = (type, value) => ({ type, values: [asPlainText_(value), '', '', '', ''] });
  const figures = (type, line, extra) => Object.assign({
    type,
    values: [asPlainText_(line.name), line.planned, line.actual, line.difference, line.ratio === null ? 'n/a' : line.ratio],
  }, extra);
  const header = (label) => ({ type: 'header', values: [label, 'Planned', 'Actual', 'Difference', 'Diff. %'] });

  const rows = [text('title', `Monthly Budget Report - ${report.month} ${report.year}`), blank(), header('Summary')];
  report.summary.forEach((line) => rows.push(figures('summary', line)));
  rows.push(blank(), header('Category'));
  report.categories.forEach((category) => {
    rows.push(figures('category', category));
    if (!category.flagged) return;
    rows.push(text('explanation', category.explanation));
    category.drivers.forEach((driver) => {
      const line = Object.assign({}, driver, { name: `   - ${driver.name}` });
      rows.push(figures('driver', line, { favorable: category.favorable }));
    });
  });
  return rows;
}

/** Prevents a client label that starts with "=" from being run as a formula. */
function asPlainText_(value) {
  const text = String(value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}
