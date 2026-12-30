/** Settings that the business may want to change. Nothing here is secret. */
const CONFIG = Object.freeze({
  budget: Object.freeze({
    sheetName: 'Monthly Budget',
    yearCell: 'F2',
    monthCell: 'F3',
    // Zero-based positions of the columns that the report reads.
    columns: Object.freeze({ section: 0, category: 1, item: 2, planned: 3, actual: 5 }),
  }),
  report: Object.freeze({
    // A difference is significant when it reaches BOTH limits.
    minDeviationRatio: 0.15,
    minDeviationAmount: 50,
    maxDrivers: 5,
  }),
  access: Object.freeze({
    sessionSeconds: 30 * 60,
    maxFailedAttempts: 5,
    lockoutSeconds: 10 * 60,
  }),
});
