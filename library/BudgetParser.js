/**
 * Turns the "Monthly Budget" grid into categories. Pure function: it does not
 * call Google services, so it can be tested outside Apps Script.
 *
 * Layout: column A holds sections and grand totals, column B holds category
 * names and their "Total ..." rows, and column C holds the line items. Labels
 * are used instead of row numbers because clients can add or remove items.
 *
 * @param {Array<Array<*>>} rows Values of the sheet, starting at row 1.
 */
function parseBudget_(rows) {
  const columns = CONFIG.budget.columns;
  const categories = [];
  const totals = {};
  let section = null;
  let current = null;

  rows.forEach((row, index) => {
    const label = (column) => String(row[column] === null || row[column] === undefined ? '' : row[column]).trim();
    const amounts = () => ({
      planned: toAmount_(row[columns.planned], `D${index + 1}`),
      actual: toAmount_(row[columns.actual], `F${index + 1}`),
    });

    const sectionLabel = label(columns.section);
    if (sectionLabel === 'Income') section = 'income';
    else if (sectionLabel.startsWith('Expenses')) section = 'expense';
    else if (section && sectionLabel) totals[sectionLabel] = amounts();
    if (!section) return;

    const categoryLabel = label(columns.category);
    if (categoryLabel) {
      if (current && categoryLabel === `Total ${current.name}`) {
        categories.push(Object.assign(current, amounts()));
        current = null;
      } else if (current) {
        throw new Error(`Row ${index + 1}: expected "Total ${current.name}" but found "${categoryLabel}".`);
      } else {
        current = { name: categoryLabel, kind: categoryLabel === 'Savings' ? 'savings' : section, items: [] };
      }
      return;
    }
    const itemLabel = label(columns.item);
    if (current && itemLabel) current.items.push(Object.assign({ name: itemLabel }, amounts()));
  });

  if (current) throw new Error(`The "Total ${current.name}" row is missing.`);
  if (!categories.length) throw new Error('No budget categories were found.');
  return { categories, totals };
}

/** Blank cells count as zero. Any other text is an error, never a silent zero. */
function toAmount_(value, cell) {
  if (value === '' || value === null || value === undefined) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  throw new Error(`Cell ${cell} should contain a number but contains "${value}".`);
}
