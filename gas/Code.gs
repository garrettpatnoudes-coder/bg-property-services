/**
 * B&G Property Services — Google Sheets Dispatch, Payouts, P&L & Booking Webhook
 *
 * Production Google Apps Script (V8 Runtime)
 *
 * Setup:
 *   1. Open your Dispatch Google Sheet -> Extensions -> Apps Script.
 *   2. Paste this entire file into Code.gs and save.
 *   3. Select `setupSheets` from the toolbar dropdown and click Run.
 *   4. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 *   5. Paste the resulting /exec URL into config.json -> "webhookUrl".
 */

// ============================================================================
// CONFIGURATION CONSTANTS
// ============================================================================

const ALERT_EMAIL = 'bgsnowoswego@gmail.com';
const BUSINESS_NAME = 'B&G Property Services';
const DEFAULT_HELPER_CUT = 0.60;

const TAB_ACTIVE_JOBS = 'Active Jobs';
const TAB_CREW_PAYOUTS = 'Crew & Payouts';
const TAB_PL_LEDGER = 'P&L Ledger';

const TIMEZONE_DEFAULT = 'America/Chicago';

// Brand palette (matches website & marketing assets)
const COLOR_NAVY = '#16243E';
const COLOR_SLATE = '#334E68';
const COLOR_GLACIER = '#2563EB';
const COLOR_AMBER_FILL = '#FEF3C7';
const COLOR_AMBER_TEXT = '#B45309';
const COLOR_GREEN_FILL = '#DCFCE7';
const COLOR_GREEN_TEXT = '#166534';
const COLOR_BLUE_FILL = '#DBEAFE';
const COLOR_BLUE_TEXT = '#1E40AF';
const COLOR_RED_FILL = '#FEE2E2';
const COLOR_RED_TEXT = '#B91C1C';
const COLOR_ICE_TINT = '#F1F5F9';
const COLOR_ROW_ALT = '#F8FAFC';
const COLOR_WHITE = '#FFFFFF';
const COLOR_BORDER = '#CBD5E1';
const COLOR_MUTED_TEXT = '#64748B';

// Dropdown options
const STATUS_OPTIONS = ['New', 'Quoted', 'Assigned', 'Completed', 'Paid', 'Cancelled'];
const ASSIGNED_OPTIONS = ['Garrett & Braden', 'Garrett', 'Braden', 'Helper Crew'];
const YES_NO_OPTIONS = ['No', 'Yes'];
const EXPENSE_CATEGORIES = [
  'Fuel',
  'Pet-Safe Salt',
  'Equipment / Maintenance',
  'Marketing',
  'Other'
];
const PAID_BY_OPTIONS = ['B&G Shared', 'Garrett', 'Braden'];

const ACTIVE_JOBS_HEADERS = [
  'Timestamp',
  'Job ID',
  'Status',
  'Customer Name',
  'Phone',
  'Address',
  'Town',
  'Satellite Map Link',
  'Driveway Tier',
  'Snow Condition',
  'Salt Preference',
  'Add-Ons',
  'Service Window',
  'Quoted Price',
  'Assigned To',
  'Photo Proof (Y/N)',
  'Notes'
];

const CREW_PAYOUTS_HEADERS = [
  'Date',
  'Job ID',
  'Helper Name',
  'Job Total ($)',
  'Helper Cut %',
  'Helper Payout ($)',
  'B&G Net ($)',
  'Photo Verified (Y/N)',
  'Paid Out (Y/N)'
];

const EXPENSES_HEADERS = [
  'Date',
  'Category',
  'Description',
  'Amount ($)',
  'Paid By'
];

const ACTIVE_JOBS_FORMAT_ROWS = 500;
const CREW_PAYOUTS_FORMULA_ROWS = 100; // Rows 2 through 100
const EXPENSES_LAST_ROW = 200;         // Rows 12 through 200

const PHOTO_POLICY_NOTE =
  'NO BEFORE & AFTER BARE-PAVEMENT PHOTO = NO PAYOUT.\n' +
  'Confirm timestamped bare-pavement photos from helper before setting Paid Out to Yes.';

// ============================================================================
// SPREADSHEET MENU
// ============================================================================

/**
 * Adds a quick operator menu inside Google Sheets.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('B&G Dispatch')
    .addItem('Setup / Refresh All Tabs', 'setupSheets')
    .addSeparator()
    .addItem('Run Test Standard Booking', 'testDoPost')
    .addItem('Run Test Oversized + No-Salt Quote', 'testOversizedNoSaltPost')
    .addToUi();
}

// ============================================================================
// 1. ONE-CLICK SHEET INITIALIZER (IDEMPOTENT / NON-DESTRUCTIVE)
// ============================================================================

/**
 * Creates or cleanly updates all 3 tabs (Active Jobs, Crew & Payouts, P&L Ledger)
 * with frozen Navy headers, column widths, number formats, dropdown validations,
 * conditional formatting, and live Google Sheets formulas while preserving existing data.
 */
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('No active spreadsheet found. Open this script from inside your Google Sheet.');
  }

  // Ensure America/Chicago timezone on brand-new spreadsheets if still default GMT
  if (ss.getSpreadsheetTimeZone() === 'Etc/GMT' || ss.getSpreadsheetTimeZone() === 'GMT') {
    ss.setSpreadsheetTimeZone(TIMEZONE_DEFAULT);
  }

  const activeJobsSheet = getOrCreateSheet_(ss, TAB_ACTIVE_JOBS);
  const crewPayoutsSheet = getOrCreateSheet_(ss, TAB_CREW_PAYOUTS);
  const plLedgerSheet = getOrCreateSheet_(ss, TAB_PL_LEDGER);

  configureActiveJobsTab_(activeJobsSheet);
  configureCrewPayoutsTab_(crewPayoutsSheet);
  configurePlLedgerTab_(plLedgerSheet);

  // Remove untouched default "Sheet1" if completely empty
  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && defaultSheet.getLastRow() === 0 && ss.getSheets().length > 3) {
    ss.deleteSheet(defaultSheet);
  }

  // Order tabs cleanly: Active Jobs (1), Crew & Payouts (2), P&L Ledger (3)
  ss.setActiveSheet(plLedgerSheet);
  ss.moveActiveSheet(3);
  ss.setActiveSheet(crewPayoutsSheet);
  ss.moveActiveSheet(2);
  ss.setActiveSheet(activeJobsSheet);
  ss.moveActiveSheet(1);

  SpreadsheetApp.flush();
  Logger.log('setupSheets() completed cleanly for %s.', BUSINESS_NAME);
}

/**
 * Configures Tab 1: Active Jobs (17 columns, A through Q).
 */
function configureActiveJobsTab_(sheet) {
  const colCount = ACTIVE_JOBS_HEADERS.length; // 17
  const totalRows = Math.max(ACTIVE_JOBS_FORMAT_ROWS, sheet.getLastRow() + 50);
  const dataRowCount = totalRows - 1;

  ensureSheetCapacity_(sheet, totalRows, colCount);

  // Header row (Row 1)
  const headerRange = sheet.getRange(1, 1, 1, colCount);
  headerRange.setValues([ACTIVE_JOBS_HEADERS]);
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 36);

  // Helpful operator note on Salt Preference header
  sheet.getRange(1, 11).setNote(
    'ALWAYS CHECK BEFORE SALTING!\n' +
    'Amber highlight = NO SALT (new concrete poured within 1-2 years or customer request).'
  );
  sheet.getRange(1, 14).setNote(
    'Standard bookings store numeric dollars automatically for P&L SUMIF totals.\n' +
    'Oversized jobs arrive as "Custom Quote" — overwrite with the final dollar amount once quoted.'
  );

  // Clean alternating row banding across active table area
  clearBandings_(sheet);
  const tableRange = sheet.getRange(1, 1, totalRows, colCount);
  const banding = tableRange.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  banding.setHeaderRowColor(COLOR_NAVY);
  banding.setFirstRowColor(COLOR_WHITE);
  banding.setSecondRowColor(COLOR_ROW_ALT);

  // Style header after banding so Navy/White styling is guaranteed
  styleHeaderRange_(headerRange);

  // Base body typography & alignment
  const bodyRange = sheet.getRange(2, 1, dataRowCount, colCount);
  bodyRange
    .setFontFamily('Inter')
    .setFontSize(10)
    .setVerticalAlignment('middle');

  // Wrap text on multi-word detail columns
  sheet.getRange(2, 6, dataRowCount, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);  // Address
  sheet.getRange(2, 12, dataRowCount, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP); // Add-Ons
  sheet.getRange(2, 13, dataRowCount, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP); // Service Window
  sheet.getRange(2, 17, dataRowCount, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP); // Notes

  // Number & currency formats
  sheet.getRange(2, 1, dataRowCount, 1).setNumberFormat('yyyy-mm-dd h:mm am/pm'); // A: Timestamp
  sheet.getRange(2, 2, dataRowCount, 1).setNumberFormat('@').setHorizontalAlignment('center'); // B: Job ID
  sheet.getRange(2, 3, dataRowCount, 1).setHorizontalAlignment('center');        // C: Status
  sheet.getRange(2, 5, dataRowCount, 1).setNumberFormat('@');                    // E: Phone
  sheet.getRange(2, 14, dataRowCount, 1).setNumberFormat('$#,##0').setHorizontalAlignment('right'); // N: Quoted Price
  sheet.getRange(2, 16, dataRowCount, 1).setHorizontalAlignment('center');       // P: Photo Proof (Y/N)

  // Data validation dropdowns
  const statusRule = buildDropdownRule_(STATUS_OPTIONS, false);
  const assignedRule = buildDropdownRule_(ASSIGNED_OPTIONS, false);
  const yesNoRule = buildDropdownRule_(YES_NO_OPTIONS, false);

  sheet.getRange(2, 3, dataRowCount, 1).setDataValidation(statusRule);   // C: Status
  sheet.getRange(2, 15, dataRowCount, 1).setDataValidation(assignedRule); // O: Assigned To
  sheet.getRange(2, 16, dataRowCount, 1).setDataValidation(yesNoRule);    // P: Photo Proof (Y/N)

  // Conditional formatting rules
  const saltRange = sheet.getRange(2, 11, dataRowCount, 1);   // K: Salt Preference
  const statusRange = sheet.getRange(2, 3, dataRowCount, 1);  // C: Status

  const rules = [
    // Bright amber/red warning when Salt Preference contains "NO SALT"
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextContains('NO SALT')
      .setBackground(COLOR_AMBER_FILL)
      .setFontColor(COLOR_AMBER_TEXT)
      .setBold(true)
      .setRanges([saltRange])
      .build(),

    // Status = Paid (soft green)
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('Paid')
      .setBackground(COLOR_GREEN_FILL)
      .setFontColor(COLOR_GREEN_TEXT)
      .setBold(true)
      .setRanges([statusRange])
      .build(),

    // Status = New (soft blue)
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('New')
      .setBackground(COLOR_BLUE_FILL)
      .setFontColor(COLOR_BLUE_TEXT)
      .setBold(true)
      .setRanges([statusRange])
      .build(),

    // Status = Quoted (warm amber tint)
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('Quoted')
      .setBackground(COLOR_AMBER_FILL)
      .setFontColor(COLOR_AMBER_TEXT)
      .setBold(true)
      .setRanges([statusRange])
      .build(),

    // Status = Cancelled (muted gray)
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('Cancelled')
      .setBackground(COLOR_ICE_TINT)
      .setFontColor(COLOR_MUTED_TEXT)
      .setStrikethrough(true)
      .setRanges([statusRange])
      .build()
  ];
  sheet.setConditionalFormatRules(rules);

  // Comfortable desktop & mobile column widths
  const widths = [
    155, // A: Timestamp
    100, // B: Job ID
    115, // C: Status
    160, // D: Customer Name
    135, // E: Phone
    210, // F: Address
    135, // G: Town
    165, // H: Satellite Map Link
    170, // I: Driveway Tier
    180, // J: Snow Condition
    205, // K: Salt Preference
    215, // L: Add-Ons
    220, // M: Service Window
    120, // N: Quoted Price
    150, // O: Assigned To
    135, // P: Photo Proof (Y/N)
    260  // Q: Notes
  ];
  applyColumnWidths_(sheet, widths);
}

/**
 * Configures Tab 2: Crew & Payouts (9 columns, A through I).
 */
function configureCrewPayoutsTab_(sheet) {
  const colCount = CREW_PAYOUTS_HEADERS.length; // 9
  const lastRow = Math.max(CREW_PAYOUTS_FORMULA_ROWS, sheet.getLastRow() + 20);
  const dataRowCount = lastRow - 1;

  ensureSheetCapacity_(sheet, lastRow, colCount);

  // Header row (Row 1)
  const headerRange = sheet.getRange(1, 1, 1, colCount);
  headerRange.setValues([CREW_PAYOUTS_HEADERS]);
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 36);

  // Mandatory payout policy header notes
  sheet.getRange(1, 5).setNote(
    'Default helper split is 60% (' + DEFAULT_HELPER_CUT + ').\n' +
    'Auto-fills when Job Total is entered in Column D; overwrite any cell to use a custom split.'
  );
  sheet.getRange(1, 8).setNote(PHOTO_POLICY_NOTE);
  sheet.getRange(1, 9).setNote(PHOTO_POLICY_NOTE);

  // Alternating row banding
  clearBandings_(sheet);
  const tableRange = sheet.getRange(1, 1, lastRow, colCount);
  const banding = tableRange.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  banding.setHeaderRowColor(COLOR_NAVY);
  banding.setFirstRowColor(COLOR_WHITE);
  banding.setSecondRowColor(COLOR_ROW_ALT);

  styleHeaderRange_(headerRange);

  // Body formatting
  const bodyRange = sheet.getRange(2, 1, dataRowCount, colCount);
  bodyRange
    .setFontFamily('Inter')
    .setFontSize(10)
    .setVerticalAlignment('middle');

  sheet.getRange(2, 1, dataRowCount, 1).setNumberFormat('yyyy-mm-dd').setHorizontalAlignment('center'); // A: Date
  sheet.getRange(2, 2, dataRowCount, 1).setNumberFormat('@').setHorizontalAlignment('center');         // B: Job ID
  sheet.getRange(2, 4, dataRowCount, 1).setNumberFormat('$#,##0.00').setHorizontalAlignment('right');  // D: Job Total ($)
  sheet.getRange(2, 5, dataRowCount, 1).setNumberFormat('0%').setHorizontalAlignment('center');        // E: Helper Cut %
  sheet.getRange(2, 6, dataRowCount, 1).setNumberFormat('$#,##0.00').setHorizontalAlignment('right');  // F: Helper Payout ($)
  sheet.getRange(2, 7, dataRowCount, 1).setNumberFormat('$#,##0.00').setHorizontalAlignment('right');  // G: B&G Net ($)
  sheet.getRange(2, 8, dataRowCount, 2).setHorizontalAlignment('center');                              // H-I: Y/N columns

  // Populate live row formulas on rows 2 through 100 without overwriting custom manual entries
  const formulaRowCount = CREW_PAYOUTS_FORMULA_ROWS - 1; // 99 rows (2..100)
  const calcRange = sheet.getRange(2, 5, formulaRowCount, 3); // E2:G100
  const existingValues = calcRange.getValues();
  const existingFormulas = calcRange.getFormulas();
  const updatedRows = [];

  for (let i = 0; i < formulaRowCount; i++) {
    const r = i + 2;

    // E: Default 60% Helper Cut when D is populated (cleanly blank while empty; easily overridable)
    let colE;
    if (existingFormulas[i][0]) {
      colE = existingFormulas[i][0];
    } else if (existingValues[i][0] !== '' && existingValues[i][0] !== null) {
      colE = existingValues[i][0];
    } else {
      colE = '=IF(D' + r + '="","",' + DEFAULT_HELPER_CUT + ')';
    }

    // F: Helper Payout ($) — live formula containing D*E
    let colF;
    if (existingFormulas[i][1]) {
      colF = existingFormulas[i][1];
    } else if (existingValues[i][1] !== '' && existingValues[i][1] !== null) {
      colF = existingValues[i][1];
    } else {
      colF = '=IF(D' + r + '="","",D' + r + '*E' + r + ')';
    }

    // G: B&G Net ($) — live formula containing D-F
    let colG;
    if (existingFormulas[i][2]) {
      colG = existingFormulas[i][2];
    } else if (existingValues[i][2] !== '' && existingValues[i][2] !== null) {
      colG = existingValues[i][2];
    } else {
      colG = '=IF(D' + r + '="","",D' + r + '-F' + r + ')';
    }

    updatedRows.push([colE, colF, colG]);
  }
  calcRange.setValues(updatedRows);

  // Data validation dropdowns for Photo Verified (H) and Paid Out (I)
  const yesNoRule = buildDropdownRule_(YES_NO_OPTIONS, false);
  sheet.getRange(2, 8, dataRowCount, 1).setDataValidation(yesNoRule);
  sheet.getRange(2, 9, dataRowCount, 1).setDataValidation(yesNoRule);

  // Conditional formatting: loud red warning if Paid Out = Yes and Photo Verified <> Yes
  const fullDataRange = sheet.getRange(2, 1, dataRowCount, colCount);
  const paidOutRange = sheet.getRange(2, 9, dataRowCount, 1);

  const rules = [
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($I2="Yes",$H2<>"Yes")')
      .setBackground(COLOR_RED_FILL)
      .setFontColor(COLOR_RED_TEXT)
      .setBold(true)
      .setRanges([fullDataRange])
      .build(),

    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($I2="Yes",$H2="Yes")')
      .setBackground(COLOR_GREEN_FILL)
      .setFontColor(COLOR_GREEN_TEXT)
      .setBold(true)
      .setRanges([paidOutRange])
      .build()
  ];
  sheet.setConditionalFormatRules(rules);

  const widths = [
    115, // A: Date
    105, // B: Job ID
    170, // C: Helper Name
    130, // D: Job Total ($)
    120, // E: Helper Cut %
    145, // F: Helper Payout ($)
    130, // G: B&G Net ($)
    165, // H: Photo Verified (Y/N)
    130  // I: Paid Out (Y/N)
  ];
  applyColumnWidths_(sheet, widths);
}

/**
 * Configures Tab 3: P&L Ledger (Summary Block A1:B8 + Operating Expenses Table A11:E200).
 */
function configurePlLedgerTab_(sheet) {
  const colCount = EXPENSES_HEADERS.length; // 5
  const totalRows = Math.max(EXPENSES_LAST_ROW, sheet.getLastRow() + 20);
  const expenseDataRows = totalRows - 11; // Rows 12..totalRows

  ensureSheetCapacity_(sheet, totalRows, colCount);

  // Clear existing bandings before re-applying cleanly
  clearBandings_(sheet);

  // -------------------------------------------------------------------------
  // Top Summary Block (Rows 1-8, Columns A-B)
  // -------------------------------------------------------------------------
  const summaryData = [
    ['Metric', 'Amount'],
    ['Total Gross Revenue (Paid Jobs)', '=SUMIF(\'Active Jobs\'!C2:C,"Paid",\'Active Jobs\'!N2:N)'],
    ['Total Helper Payouts (Verified/Paid)', '=SUM(\'Crew & Payouts\'!F2:F)'],
    ['Fuel, Salt & Equipment Expenses', '=SUM(D12:D200)'],
    ['Net Profit', '=B2-B3-B4'],
    ['Garrett 50% Split', '=B5*0.5'],
    ['Braden 50% Split', '=B5*0.5'],
    ['Completed Unpaid Pipeline', '=SUMIF(\'Active Jobs\'!C2:C,"Completed",\'Active Jobs\'!N2:N)']
  ];

  const summaryRange = sheet.getRange(1, 1, 8, 2);
  summaryRange.setValues(summaryData);

  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 36);

  // Summary header styling (A1:B1)
  const summaryHeader = sheet.getRange(1, 1, 1, 2);
  styleHeaderRange_(summaryHeader);
  sheet.getRange(1, 2).setHorizontalAlignment('right');

  // Summary body styling (A2:B8)
  const summaryBody = sheet.getRange(2, 1, 7, 2);
  summaryBody
    .setFontFamily('Inter')
    .setFontSize(11)
    .setVerticalAlignment('middle')
    .setBackground(COLOR_WHITE)
    .setFontColor('#1E293B')
    .setFontWeight('normal')
    .setBorder(true, true, true, true, true, true, COLOR_BORDER, SpreadsheetApp.BorderStyle.SOLID);

  for (let r = 2; r <= 8; r++) {
    sheet.setRowHeight(r, 28);
  }

  // Row-specific accents for quick executive readability
  sheet.getRange(2, 1, 1, 2).setBackground(COLOR_WHITE);
  sheet.getRange(3, 1, 1, 2).setBackground(COLOR_ROW_ALT);
  sheet.getRange(4, 1, 1, 2).setBackground(COLOR_WHITE);

  // Net Profit highlight (Row 5)
  sheet.getRange(5, 1, 1, 2)
    .setBackground(COLOR_ICE_TINT)
    .setFontWeight('bold')
    .setFontColor(COLOR_NAVY)
    .setBorder(true, true, true, true, false, false, COLOR_NAVY, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  // 50/50 Partner Splits (Rows 6-7)
  sheet.getRange(6, 1, 2, 2)
    .setBackground('#EFF6FF')
    .setFontWeight('bold')
    .setFontColor(COLOR_NAVY);

  // Completed Unpaid Pipeline (Row 8)
  sheet.getRange(8, 1, 1, 2)
    .setBackground(COLOR_AMBER_FILL)
    .setFontColor(COLOR_AMBER_TEXT)
    .setFontWeight('bold');

  // Currency formatting on B2:B8
  sheet.getRange(2, 2, 7, 1)
    .setNumberFormat('$#,##0.00')
    .setHorizontalAlignment('right');

  // Helpful cell notes explaining cross-tab formulas
  sheet.getRange(2, 2).setNote('Auto-sums Quoted Price from Active Jobs where Status = "Paid".');
  sheet.getRange(3, 2).setNote('Auto-sums Helper Payout ($) from Crew & Payouts Column F.');
  sheet.getRange(4, 2).setNote('Auto-sums Amount ($) from the Expenses table below (D12:D200).');
  sheet.getRange(8, 2).setNote('Completed jobs awaiting customer payment (Status = "Completed").');

  // Section divider label on Row 10
  sheet.getRange(10, 1).setValue('Operating Expenses Log (Auto-Summed into Row 4 Above)');
  sheet.getRange(10, 1, 1, colCount)
    .setBackground(COLOR_ICE_TINT)
    .setFontFamily('Inter')
    .setFontSize(10)
    .setFontWeight('bold')
    .setFontColor(COLOR_SLATE)
    .setVerticalAlignment('middle');
  sheet.setRowHeight(10, 26);

  // -------------------------------------------------------------------------
  // Mini Expenses Table (Row 11 headers, Rows 12-200 entries)
  // -------------------------------------------------------------------------
  const expenseHeaderRange = sheet.getRange(11, 1, 1, colCount);
  expenseHeaderRange.setValues([EXPENSES_HEADERS]);
  sheet.setRowHeight(11, 34);

  const expenseTableRange = sheet.getRange(11, 1, totalRows - 10, colCount);
  const banding = expenseTableRange.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  banding.setHeaderRowColor(COLOR_NAVY);
  banding.setFirstRowColor(COLOR_WHITE);
  banding.setSecondRowColor(COLOR_ROW_ALT);

  styleHeaderRange_(expenseHeaderRange);
  sheet.getRange(11, 4).setHorizontalAlignment('right');

  // Expense body formatting (preserves all existing logged expense rows!)
  const expenseBodyRange = sheet.getRange(12, 1, expenseDataRows, colCount);
  expenseBodyRange
    .setFontFamily('Inter')
    .setFontSize(10)
    .setVerticalAlignment('middle');

  sheet.getRange(12, 1, expenseDataRows, 1).setNumberFormat('yyyy-mm-dd').setHorizontalAlignment('center'); // A: Date
  sheet.getRange(12, 3, expenseDataRows, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);             // C: Description
  sheet.getRange(12, 4, expenseDataRows, 1).setNumberFormat('$#,##0.00').setHorizontalAlignment('right');  // D: Amount ($)
  sheet.getRange(12, 5, expenseDataRows, 1).setHorizontalAlignment('center');                              // E: Paid By

  // Data validations for Category (Col B) and Paid By (Col E) on rows 12..200
  const categoryRule = buildDropdownRule_(EXPENSE_CATEGORIES, false);
  const paidByRule = buildDropdownRule_(PAID_BY_OPTIONS, false);
  sheet.getRange(12, 2, expenseDataRows, 1).setDataValidation(categoryRule);
  sheet.getRange(12, 5, expenseDataRows, 1).setDataValidation(paidByRule);

  // Highlight negative Net Profit in red if expenses/payouts ever exceed collected revenue
  const netProfitCell = sheet.getRange(5, 2, 1, 1);
  const rules = [
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0)
      .setBackground(COLOR_RED_FILL)
      .setFontColor(COLOR_RED_TEXT)
      .setBold(true)
      .setRanges([netProfitCell])
      .build()
  ];
  sheet.setConditionalFormatRules(rules);

  const widths = [
    275, // A: Metric / Date
    195, // B: Amount / Category
    290, // C: Description
    135, // D: Amount ($)
    145  // E: Paid By
  ];
  applyColumnWidths_(sheet, widths);
}

// ============================================================================
// 2. WEB APP ENDPOINTS (doGet HEALTH CHECK + doPost BOOKING HANDLER)
// ============================================================================

/**
 * Simple health check endpoint for verifying Web App deployment.
 */
function doGet(e) {
  return createJsonResponse_({
    ok: true,
    service: BUSINESS_NAME + ' Dispatch API',
    timestamp: new Date().toISOString()
  });
}

/**
 * Receives booking / custom satellite quote submissions from the website,
 * logs the row into `Active Jobs` with a live Google Maps Satellite formula,
 * and sends an immediate dispatch alert email to ALERT_EMAIL.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  let hasLock = false;

  try {
    const data = parseIncomingPayload_(e);

    // Extract & normalize incoming fields matching frontend contract
    const customerName = cleanString_(data.customerName, 'Not Provided');
    const phone = cleanString_(data.phone, 'Not Provided');
    const address = cleanString_(data.address, '');
    const town = cleanString_(data.town, 'Oswego');
    const zone = cleanString_(data.zone, '');
    const drivewayKey = cleanString_(data.drivewayKey, '').toLowerCase();
    const drivewayTier = cleanString_(data.drivewayTier, mapDrivewayKeyLabel_(drivewayKey));
    const isCustomQuote = Boolean(toBool_(data.isOversized) || drivewayKey === 'oversized');

    const snowDepthKey = cleanString_(data.snowDepthKey, '');
    const wetSlush = toBool_(data.wetSlush);
    let snowCondition = cleanString_(data.snowCondition, mapSnowDepthLabel_(snowDepthKey));
    if (wetSlush && snowCondition.toLowerCase().indexOf('slush') === -1 && snowCondition.toLowerCase().indexOf('wet') === -1) {
      snowCondition += ' + Wet/Heavy Slush';
    }

    const rawSaltPref = cleanString_(data.saltPreference, '');
    const noSalt = Boolean(
      toBool_(data.skipSalt) ||
      rawSaltPref.toUpperCase().indexOf('NO SALT') !== -1
    );
    const saltPreference = noSalt
      ? (rawSaltPref.toUpperCase().indexOf('NO SALT') !== -1 ? rawSaltPref : 'NO SALT - NEW CONCRETE')
      : (rawSaltPref || 'Pet-Safe Ice Melt Included');

    const neighborBundle = toBool_(data.neighborBundle);
    const travelFee = parseNumericAmount_(data.travelFee);
    const travelFeeWaived = toBool_(data.travelFeeWaived);
    const addOnsDisplay = formatAddOns_(data.addOns, neighborBundle, travelFee, travelFeeWaived);

    const serviceWindow = cleanString_(data.serviceWindow, 'Before-You-Get-Home (1:30 PM – 5:00 PM)');
    const weatherSummary = cleanString_(data.weatherSummary, 'Not reported');
    const notes = cleanString_(data.notes, '');

    // Quoted Price: numeric dollars for standard bookings (for SUMIF), "Custom Quote" for oversized
    const numericQuoted = parseNumericAmount_(data.quotedPrice);
    const fallbackDisplayNum = parseNumericAmount_(data.quotedPriceDisplay);
    const resolvedPriceNum = numericQuoted !== null ? numericQuoted : fallbackDisplayNum;

    let quotedPriceCellValue;
    let quotedPriceDisplay;
    if (isCustomQuote) {
      quotedPriceCellValue = 'Custom Quote';
      quotedPriceDisplay = cleanString_(data.quotedPriceDisplay, 'Custom Quote');
    } else if (resolvedPriceNum !== null) {
      quotedPriceCellValue = resolvedPriceNum;
      quotedPriceDisplay = cleanString_(data.quotedPriceDisplay, '$' + Math.round(resolvedPriceNum));
    } else {
      quotedPriceCellValue = cleanString_(data.quotedPriceDisplay, 'Custom Quote');
      quotedPriceDisplay = quotedPriceCellValue;
    }

    // Build direct Google Maps Satellite URL
    const satelliteQuery = [address, town, 'IL'].filter(Boolean).join(', ');
    const satelliteUrl = 'https://www.google.com/maps?t=k&q=' + encodeURIComponent(satelliteQuery);

    // Acquire lock so concurrent storm bookings never collide on Job ID or row index
    hasLock = lock.tryLock(15000);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      throw new Error('Active spreadsheet unavailable. Ensure this Web App is bound to your Dispatch Sheet.');
    }

    let activeSheet = ss.getSheetByName(TAB_ACTIVE_JOBS);
    if (!activeSheet) {
      setupSheets();
      activeSheet = ss.getSheetByName(TAB_ACTIVE_JOBS);
    }

    const jobId = generateUniqueJobId_(activeSheet);
    const now = new Date();
    const tz = ss.getSpreadsheetTimeZone() || TIMEZONE_DEFAULT;
    const formattedTimestamp = Utilities.formatDate(now, tz, 'EEE, MMM d, yyyy h:mm a z');

    // Append row safely at next open row
    const newRow = Math.max(activeSheet.getLastRow() + 1, 2);
    ensureSheetCapacity_(activeSheet, newRow, ACTIVE_JOBS_HEADERS.length);

    const rowValues = [
      now,                                   // A: Timestamp
      jobId,                                 // B: Job ID
      'New',                                 // C: Status
      sanitizeSheetText_(customerName),      // D: Customer Name
      sanitizeSheetText_(phone),             // E: Phone
      sanitizeSheetText_(address),           // F: Address
      sanitizeSheetText_(town),              // G: Town
      '',                                    // H: Satellite Map Link (set as live formula below)
      sanitizeSheetText_(drivewayTier),      // I: Driveway Tier
      sanitizeSheetText_(snowCondition),     // J: Snow Condition
      sanitizeSheetText_(saltPreference),    // K: Salt Preference
      sanitizeSheetText_(addOnsDisplay),     // L: Add-Ons
      sanitizeSheetText_(serviceWindow),     // M: Service Window
      quotedPriceCellValue,                  // N: Quoted Price (numeric or "Custom Quote")
      '',                                    // O: Assigned To
      'No',                                  // P: Photo Proof (Y/N)
      sanitizeSheetText_(notes)              // Q: Notes
    ];

    // Pre-format Phone & Quoted Price cells before writing values
    activeSheet.getRange(newRow, 1).setNumberFormat('yyyy-mm-dd h:mm am/pm');
    activeSheet.getRange(newRow, 2).setNumberFormat('@').setHorizontalAlignment('center');
    activeSheet.getRange(newRow, 5).setNumberFormat('@');
    activeSheet.getRange(newRow, 14).setNumberFormat('$#,##0').setHorizontalAlignment('right');

    activeSheet.getRange(newRow, 1, 1, ACTIVE_JOBS_HEADERS.length).setValues([rowValues]);

    // Set live Google Maps Satellite formula in Column H (column 8)
    const satelliteFormula =
      '=HYPERLINK("https://www.google.com/maps?t=k&q=" & ENCODEURL(F' + newRow +
      ' & ", " & G' + newRow + ' & ", IL"), "Open Satellite View")';
    activeSheet.getRange(newRow, 8).setFormula(satelliteFormula);

    // Ensure validations exist even if volume grows past initial 500-row setup
    if (newRow > ACTIVE_JOBS_FORMAT_ROWS) {
      activeSheet.getRange(newRow, 3).setDataValidation(buildDropdownRule_(STATUS_OPTIONS, false));
      activeSheet.getRange(newRow, 15).setDataValidation(buildDropdownRule_(ASSIGNED_OPTIONS, false));
      activeSheet.getRange(newRow, 16).setDataValidation(buildDropdownRule_(YES_NO_OPTIONS, false));
    }

    SpreadsheetApp.flush();

    if (hasLock) {
      lock.releaseLock();
      hasLock = false;
    }

    // Send immediate formatted email alert (both plain text and HTML)
    let emailError = null;
    try {
      sendBookingAlertEmail_({
        jobId: jobId,
        isCustomQuote: isCustomQuote,
        noSalt: noSalt,
        customerName: customerName,
        phone: phone,
        address: address,
        town: town,
        zone: zone,
        drivewayTier: drivewayTier,
        snowCondition: snowCondition,
        saltPreference: saltPreference,
        addOnsDisplay: addOnsDisplay,
        neighborBundle: neighborBundle,
        serviceWindow: serviceWindow,
        quotedPriceDisplay: quotedPriceDisplay,
        travelFee: travelFee,
        travelFeeWaived: travelFeeWaived,
        weatherSummary: weatherSummary,
        notes: notes,
        satelliteUrl: satelliteUrl,
        formattedTimestamp: formattedTimestamp,
        sheetUrl: ss.getUrl()
      });
    } catch (mailErr) {
      emailError = mailErr && mailErr.message ? mailErr.message : String(mailErr);
      console.error('Email alert failed after saving booking ' + jobId + ':', mailErr);
    }

    const responsePayload = {
      ok: true,
      jobId: jobId,
      isCustomQuote: isCustomQuote,
      satelliteUrl: satelliteUrl
    };
    if (emailError) {
      responsePayload.emailWarning = emailError;
    }

    return createJsonResponse_(responsePayload);
  } catch (err) {
    console.error('doPost failed:', err && err.stack ? err.stack : err);
    return createJsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    if (hasLock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        console.error('Lock release error:', releaseErr);
      }
    }
  }
}

// ============================================================================
// 3. EMAIL DISPATCH ALERT BUILDER
// ============================================================================

/**
 * Sends an immediate, mobile-friendly plain-text + HTML dispatch email to ALERT_EMAIL.
 */
function sendBookingAlertEmail_(booking) {
  const noSaltTag = booking.noSalt ? ' [NO SALT]' : '';
  const subject = booking.isCustomQuote
    ? '[CUSTOM SATELLITE QUOTE] ' + booking.jobId + ' — ' + booking.customerName + ' (' + booking.town + ')' + noSaltTag
    : '[NEW BOOKING] ' + booking.jobId + ' — ' + booking.quotedPriceDisplay + ' — ' + booking.customerName + ' (' + booking.town + ')' + noSaltTag;

  const phoneHref = extractPhoneHref_(booking.phone);
  const fullAddress = [booking.address, booking.town, 'IL'].filter(Boolean).join(', ');

  let travelLine = 'Included ($0)';
  if (booking.travelFeeWaived) {
    travelLine = '$0 (Extended Zone Fee Waived)';
  } else if (booking.travelFee && booking.travelFee > 0) {
    travelLine = '+$' + booking.travelFee + ' (Extended Zone)';
  } else if (booking.zone) {
    travelLine = '$0 (' + booking.zone + ')';
  }

  // Plain-text fallback body
  const textLines = [];
  if (booking.noSalt) {
    textLines.push('==============================================================');
    textLines.push('⚠️ WARNING: NO SALT — NEW CONCRETE / CUSTOMER REQUEST');
    textLines.push('DO NOT APPLY ICE MELT TO THIS DRIVEWAY.');
    textLines.push('==============================================================');
    textLines.push('');
  }

  textLines.push(
    (booking.isCustomQuote ? 'CUSTOM SATELLITE QUOTE REQUEST' : 'NEW SNOW CLEARING BOOKING') +
    ' — ' + BUSINESS_NAME
  );
  textLines.push('Job ID:          ' + booking.jobId);
  textLines.push('Quoted Price:    ' + booking.quotedPriceDisplay);
  textLines.push('Submitted:       ' + booking.formattedTimestamp);
  textLines.push('');
  textLines.push('--- CUSTOMER & LOCATION ---');
  textLines.push('Name:            ' + booking.customerName);
  textLines.push('Phone:           ' + booking.phone);
  textLines.push('Text Customer:   sms:' + phoneHref);
  textLines.push('Call Customer:   tel:' + phoneHref);
  textLines.push('Address:         ' + fullAddress);
  if (booking.zone) {
    textLines.push('Service Zone:    ' + booking.zone);
  }
  textLines.push('Satellite View:  ' + booking.satelliteUrl);
  textLines.push('');
  textLines.push('--- JOB DETAILS ---');
  textLines.push('Driveway Tier:   ' + booking.drivewayTier);
  textLines.push('Snow Condition:  ' + booking.snowCondition);
  textLines.push('Salt Preference: ' + booking.saltPreference);
  textLines.push('Add-Ons:         ' + booking.addOnsDisplay);
  textLines.push('Travel Fee:      ' + travelLine);
  textLines.push('Service Window:  ' + booking.serviceWindow);
  textLines.push('Weather Snapshot:' + ' ' + booking.weatherSummary);
  textLines.push('Notes:           ' + (booking.notes || 'None'));

  if (booking.isCustomQuote) {
    textLines.push('');
    textLines.push('--- OVERSIZED QUOTE QUICK STEPS ---');
    textLines.push('1. Open Satellite View link above.');
    textLines.push('2. Right-click -> "Measure distance" to estimate sq ft.');
    textLines.push('3. Multiply by $0.06-$0.09/sq ft ($95+ minimum).');
    textLines.push('4. Update Quoted Price & set Status = Quoted in Active Jobs.');
    textLines.push('5. Text exact all-inclusive price to ' + booking.phone + '.');
  }

  if (booking.sheetUrl) {
    textLines.push('');
    textLines.push('Open Dispatch Sheet: ' + booking.sheetUrl);
  }

  const plainBody = textLines.join('\n');

  // Clean HTML email body
  const badgeBg = booking.isCustomQuote ? '#D97706' : COLOR_GLACIER;
  const badgeLabel = booking.isCustomQuote ? 'CUSTOM SATELLITE QUOTE' : 'NEW INSTANT BOOKING';

  const noSaltBannerHtml = booking.noSalt
    ? '<div style="background-color:#FEF3C7;border:2px solid #D97706;border-radius:8px;padding:14px 16px;margin:0 0 18px 0;">' +
        '<div style="color:#B45309;font-size:15px;font-weight:800;letter-spacing:0.02em;">' +
          '&#9888;&#65039; WARNING: NO SALT &mdash; NEW CONCRETE / CUSTOMER REQUEST' +
        '</div>' +
        '<div style="color:#92400E;font-size:13px;margin-top:4px;font-weight:600;">' +
          'Do NOT apply ice melt to this driveway. Verify before dispatching crew or helpers.' +
        '</div>' +
      '</div>'
    : '';

  const saltValueHtml = booking.noSalt
    ? '<span style="display:inline-block;background-color:#FEF3C7;color:#B45309;border:1px solid #D97706;padding:3px 8px;border-radius:4px;font-weight:700;">' +
        escapeHtml_(booking.saltPreference) +
      '</span>'
    : '<span style="color:#166534;font-weight:600;">' + escapeHtml_(booking.saltPreference) + '</span>';

  const oversizedGuideHtml = booking.isCustomQuote
    ? '<div style="background-color:#EFF6FF;border-left:4px solid #2563EB;border-radius:4px;padding:12px 14px;margin-top:18px;font-size:13px;color:#1E293B;line-height:1.5;">' +
        '<strong style="color:#16243E;">Oversized Satellite Quote Steps:</strong><br>' +
        '1. Tap <strong>Open Satellite View</strong> above and right-click <em>Measure distance</em>.<br>' +
        '2. Multiply sq ft by <strong>$0.06&ndash;$0.09/sq ft</strong> ($95+ minimum).<br>' +
        '3. Update <em>Quoted Price</em> &amp; set <em>Status = Quoted</em> in <strong>Active Jobs</strong>, then text the homeowner.' +
      '</div>'
    : '';

  const htmlBody =
    '<!DOCTYPE html><html><body style="margin:0;padding:16px;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Arial,sans-serif;color:#1E293B;">' +
      '<div style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:10px;overflow:hidden;">' +

        // Top Navy Header
        '<div style="background-color:#16243E;padding:20px 24px;color:#FFFFFF;">' +
          '<div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#93C5FD;">' +
            escapeHtml_(BUSINESS_NAME) + ' &bull; Dispatch Alert' +
          '</div>' +
          '<div style="margin-top:8px;">' +
            '<span style="display:inline-block;background-color:' + badgeBg + ';color:#FFFFFF;font-size:11px;font-weight:800;letter-spacing:0.05em;padding:4px 10px;border-radius:4px;">' +
              badgeLabel +
            '</span>' +
            '<span style="margin-left:10px;font-size:18px;font-weight:800;vertical-align:middle;">' +
              escapeHtml_(booking.jobId) +
            '</span>' +
          '</div>' +
          '<div style="margin-top:8px;font-size:22px;font-weight:800;color:#FFFFFF;">' +
            escapeHtml_(booking.quotedPriceDisplay) +
            ' <span style="font-size:14px;font-weight:500;color:#CBD5E1;">&mdash; ' +
              escapeHtml_(booking.customerName) + ' (' + escapeHtml_(booking.town) + ')' +
            '</span>' +
          '</div>' +
        '</div>' +

        // Content Body
        '<div style="padding:20px 24px;">' +
          noSaltBannerHtml +

          // Action Buttons (Satellite + SMS + Call)
          '<div style="margin-bottom:20px;">' +
            '<a href="' + escapeHtml_(booking.satelliteUrl) + '" target="_blank" ' +
              'style="display:inline-block;background-color:#2563EB;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:11px 16px;border-radius:6px;margin:0 8px 8px 0;">' +
              'Open Satellite View' +
            '</a>' +
            '<a href="sms:' + escapeHtml_(phoneHref) + '" ' +
              'style="display:inline-block;background-color:#16243E;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:11px 16px;border-radius:6px;margin:0 8px 8px 0;">' +
              'Text Customer' +
            '</a>' +
            '<a href="tel:' + escapeHtml_(phoneHref) + '" ' +
              'style="display:inline-block;background-color:#F1F5F9;color:#16243E;border:1px solid #CBD5E1;text-decoration:none;font-weight:700;font-size:14px;padding:10px 15px;border-radius:6px;margin:0 0 8px 0;">' +
              'Call ' + escapeHtml_(booking.phone) +
            '</a>' +
          '</div>' +

          // Details Table
          '<table style="width:100%;border-collapse:collapse;font-size:14px;">' +
            buildEmailRow_('Customer', escapeHtml_(booking.customerName)) +
            buildEmailRow_(
              'Phone',
              '<a href="tel:' + escapeHtml_(phoneHref) + '" style="color:#2563EB;font-weight:600;text-decoration:none;">' +
                escapeHtml_(booking.phone) + '</a> &nbsp;|&nbsp; ' +
              '<a href="sms:' + escapeHtml_(phoneHref) + '" style="color:#2563EB;font-weight:600;text-decoration:none;">Send Text</a>'
            ) +
            buildEmailRow_(
              'Address',
              '<strong>' + escapeHtml_(fullAddress) + '</strong><br>' +
              '<a href="' + escapeHtml_(booking.satelliteUrl) + '" target="_blank" style="color:#2563EB;font-size:12px;">' +
                escapeHtml_(booking.satelliteUrl) + '</a>'
            ) +
            buildEmailRow_('Driveway Tier', escapeHtml_(booking.drivewayTier)) +
            buildEmailRow_('Snow Condition', escapeHtml_(booking.snowCondition)) +
            buildEmailRow_('Salt Preference', saltValueHtml) +
            buildEmailRow_('Add-Ons', escapeHtml_(booking.addOnsDisplay)) +
            buildEmailRow_('Travel / Zone', escapeHtml_(travelLine)) +
            buildEmailRow_('Service Window', '<strong>' + escapeHtml_(booking.serviceWindow) + '</strong>') +
            buildEmailRow_('Quoted Price', '<strong style="font-size:15px;color:#16243E;">' + escapeHtml_(booking.quotedPriceDisplay) + '</strong>') +
            buildEmailRow_('Customer Notes', escapeHtml_(booking.notes || 'None')) +
            buildEmailRow_('Weather Snapshot', '<span style="color:#334E68;font-size:13px;">' + escapeHtml_(booking.weatherSummary) + '</span>') +
            buildEmailRow_('Submitted', '<span style="color:#64748B;font-size:13px;">' + escapeHtml_(booking.formattedTimestamp) + '</span>') +
          '</table>' +

          oversizedGuideHtml +

          // Footer link to Google Sheet
          '<div style="margin-top:20px;padding-top:14px;border-top:1px solid #E2E8F0;font-size:13px;color:#64748B;">' +
            (booking.sheetUrl
              ? '<a href="' + escapeHtml_(booking.sheetUrl) + '" target="_blank" style="color:#2563EB;font-weight:600;text-decoration:none;">Open Active Jobs in Google Sheets &rarr;</a>'
              : escapeHtml_(BUSINESS_NAME)) +
          '</div>' +
        '</div>' +
      '</div>' +
    '</body></html>';

  MailApp.sendEmail({
    to: ALERT_EMAIL,
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
    name: BUSINESS_NAME + ' Dispatch'
  });
}

// ============================================================================
// 4. BUILT-IN TEST HELPERS (RUN DIRECTLY FROM APPS SCRIPT EDITOR)
// ============================================================================

/**
 * Runs an end-to-end test of doPost() with a standard Oswego booking.
 * Inserts a test row into Active Jobs and emails ALERT_EMAIL.
 */
function testDoPost() {
  const samplePayload = {
    customerName: 'Alex Rivera (TEST)',
    phone: '(630) 555-0194',
    address: '124 Washington St',
    town: 'Oswego',
    zone: 'Core Zone (0-5 mi)',
    drivewayTier: '3–4 Car Driveway',
    drivewayKey: '3_4',
    isOversized: false,
    snowCondition: '2"–5" Standard',
    snowDepthKey: 'standard',
    wetSlush: false,
    skipSalt: false,
    saltPreference: 'Pet-Safe Ice Melt Included',
    addOns: ['Corner Lot (+$15)'],
    neighborBundle: false,
    serviceWindow: 'Before-You-Get-Home (1:30 PM – 5:00 PM)',
    quotedPrice: 80,
    quotedPriceDisplay: '$80',
    travelFee: 0,
    travelFeeWaived: false,
    weatherSummary: 'Live Oswego Conditions: 3.8" forecast • 26°F — Standard Snow Rates Active',
    notes: 'TEST BOOKING from Apps Script editor — safe to delete this row.'
  };

  const mockEvent = {
    postData: {
      contents: JSON.stringify(samplePayload),
      type: 'text/plain'
    }
  };

  const output = doPost(mockEvent);
  const text = output.getContent();
  Logger.log('testDoPost() response: %s', text);
  return JSON.parse(text);
}

/**
 * Runs an end-to-end test of an Oversized driveway + NO SALT booking
 * to verify the [CUSTOM SATELLITE QUOTE] + [NO SALT] alert banner and formatting.
 */
function testOversizedNoSaltPost() {
  const samplePayload = {
    customerName: 'Jordan Miller (TEST)',
    phone: '(630) 555-0142',
    address: '802 W Veterans Pkwy',
    town: 'Yorkville',
    zone: 'Extended Zone (5-10 mi)',
    drivewayTier: 'Oversized (6+ Cars / Circular / Long Estate)',
    drivewayKey: 'oversized',
    isOversized: true,
    snowCondition: '6"–9" Heavy (+35%)',
    snowDepthKey: 'heavy',
    wetSlush: true,
    skipSalt: true,
    saltPreference: 'NO SALT - NEW CONCRETE',
    addOns: ['Heavy City Plow Berm at Apron (+$15)'],
    neighborBundle: true,
    serviceWindow: 'Early-Bird Priority (Before 8:00 AM)',
    quotedPrice: null,
    quotedPriceDisplay: 'Custom Satellite Quote',
    travelFee: 0,
    travelFeeWaived: true,
    weatherSummary: 'Live Oswego Conditions: 7.4" forecast • 31°F — Heavy Wet Snow Active',
    notes: 'TEST OVERSIZED + NO SALT BOOKING — driveway poured last fall, please skip salt.'
  };

  const mockEvent = {
    postData: {
      contents: JSON.stringify(samplePayload),
      type: 'text/plain'
    }
  };

  const output = doPost(mockEvent);
  const text = output.getContent();
  Logger.log('testOversizedNoSaltPost() response: %s', text);
  return JSON.parse(text);
}

// ============================================================================
// 5. INTERNAL HELPER FUNCTIONS (HIDDEN FROM EDITOR RUN DROPDOWN)
// ============================================================================

function getOrCreateSheet_(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function ensureSheetCapacity_(sheet, minRows, minCols) {
  const currentRows = sheet.getMaxRows();
  if (currentRows < minRows) {
    sheet.insertRowsAfter(currentRows, minRows - currentRows);
  }
  const currentCols = sheet.getMaxColumns();
  if (currentCols < minCols) {
    sheet.insertColumnsAfter(currentCols, minCols - currentCols);
  }
}

function clearBandings_(sheet) {
  const bandings = sheet.getBandings();
  for (let i = 0; i < bandings.length; i++) {
    bandings[i].remove();
  }
}

function styleHeaderRange_(range) {
  range
    .setBackground(COLOR_NAVY)
    .setFontColor(COLOR_WHITE)
    .setFontFamily('Inter')
    .setFontSize(10)
    .setFontWeight('bold')
    .setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
}

function buildDropdownRule_(values, allowInvalid) {
  return SpreadsheetApp.newDataValidation()
    .requireValueInList(values, true)
    .setAllowInvalid(Boolean(allowInvalid))
    .build();
}

function applyColumnWidths_(sheet, widths) {
  for (let i = 0; i < widths.length; i++) {
    sheet.setColumnWidth(i + 1, widths[i]);
  }
}

function createJsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function parseIncomingPayload_(e) {
  if (!e) {
    throw new Error('Missing request event object.');
  }

  if (e.postData && typeof e.postData.contents === 'string' && e.postData.contents.trim() !== '') {
    try {
      const parsed = JSON.parse(e.postData.contents);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch (jsonErr) {
      // Fall through to form-encoded e.parameter fallback
    }
  }

  if (e.parameter && Object.keys(e.parameter).length > 0) {
    if (typeof e.parameter.payload === 'string' && e.parameter.payload.trim() !== '') {
      try {
        const parsedParam = JSON.parse(e.parameter.payload);
        if (parsedParam && typeof parsedParam === 'object') {
          return parsedParam;
        }
      } catch (paramErr) {
        // Fall through to returning raw parameter map
      }
    }
    return e.parameter;
  }

  throw new Error('Request body is empty or not valid JSON/form data.');
}

function generateUniqueJobId_(activeSheet) {
  const existingIds = {};
  const lastRow = activeSheet.getLastRow();
  if (lastRow >= 2) {
    const idValues = activeSheet.getRange(2, 2, lastRow - 1, 1).getValues();
    for (let i = 0; i < idValues.length; i++) {
      const val = String(idValues[i][0] || '').trim().toUpperCase();
      if (val) {
        existingIds[val] = true;
      }
    }
  }

  // Unambiguous uppercase alphabet (omits 0, O, 1, I, L for clean SMS reading)
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 50; attempt++) {
    let suffix = '';
    for (let j = 0; j < 4; j++) {
      suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const candidate = 'BG-' + suffix;
    if (!existingIds[candidate]) {
      return candidate;
    }
  }

  // Guaranteed fallback if random space somehow collides
  const fallback = String(Date.now()).slice(-4);
  return 'BG-' + fallback;
}

function cleanString_(value, fallback) {
  if (value === null || value === undefined) {
    return fallback;
  }
  const str = String(value).trim();
  return str === '' ? fallback : str;
}

function toBool_(value) {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return value !== 0;
  }
  if (typeof value === 'string') {
    const norm = value.trim().toLowerCase();
    return norm === 'true' || norm === 'yes' || norm === '1' || norm === 'on';
  }
  return false;
}

function parseNumericAmount_(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'number') {
    return isFinite(value) ? value : null;
  }
  const match = String(value).match(/^\s*\$?\s*(-?[0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*$/);
  if (!match) {
    return null;
  }
  const num = Number(match[1].replace(/,/g, ''));
  return isFinite(num) ? num : null;
}

function formatAddOns_(addOns, neighborBundle, travelFee, travelFeeWaived) {
  const items = [];

  if (Array.isArray(addOns)) {
    for (let i = 0; i < addOns.length; i++) {
      const entry = String(addOns[i] || '').trim();
      if (entry && entry.toLowerCase() !== 'none') {
        items.push(entry);
      }
    }
  } else if (typeof addOns === 'string' && addOns.trim() !== '' && addOns.trim().toLowerCase() !== 'none') {
    const parts = addOns.split(',');
    for (let j = 0; j < parts.length; j++) {
      const part = parts[j].trim();
      if (part) {
        items.push(part);
      }
    }
  }

  const joinedLower = items.join(' ').toLowerCase();
  if (neighborBundle && joinedLower.indexOf('neighbor') === -1) {
    items.push('Neighbor Bundle (Travel Waived)');
  } else if (travelFeeWaived && joinedLower.indexOf('waived') === -1 && joinedLower.indexOf('travel') === -1) {
    items.push('Extended Zone Travel Waived');
  } else if (travelFee && travelFee > 0 && joinedLower.indexOf('travel') === -1) {
    items.push('Extended Zone Travel (+$' + Math.round(travelFee) + ')');
  }

  return items.length > 0 ? items.join(', ') : 'None';
}

function mapDrivewayKeyLabel_(key) {
  switch (key) {
    case '1_2':
    case 'standard_1_2':
      return '1–2 Car Driveway';
    case '3_4':
    case 'standard_3_4':
      return '3–4 Car Driveway';
    case '5_6':
    case 'standard_5_6':
      return '5–6 Car Driveway';
    case 'oversized':
      return 'Oversized (6+ Cars / Circular / Long Estate)';
    default:
      return 'Standard Driveway';
  }
}

function mapSnowDepthLabel_(key) {
  switch (String(key || '').toLowerCase()) {
    case 'heavy':
      return '6"–9" Heavy (+35%)';
    case 'blizzard':
    case 'storm':
      return '10"+ Storm (+65%)';
    case 'standard':
    default:
      return '2"–5" Standard';
  }
}

/**
 * Neutralizes spreadsheet formula injection on user-supplied text fields.
 */
function sanitizeSheetText_(value) {
  const str = String(value === null || value === undefined ? '' : value);
  if (/^[=+\-@]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function extractPhoneHref_(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return '+1' + digits;
  }
  if (digits.length === 11 && digits.charAt(0) === '1') {
    return '+' + digits;
  }
  return digits || String(phone || '').trim();
}

function escapeHtml_(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailRow_(label, valueHtml) {
  return (
    '<tr>' +
      '<td style="padding:9px 10px 9px 0;border-bottom:1px solid #E2E8F0;color:#64748B;font-weight:600;width:36%;vertical-align:top;">' +
        escapeHtml_(label) +
      '</td>' +
      '<td style="padding:9px 0;border-bottom:1px solid #E2E8F0;color:#1E293B;vertical-align:top;">' +
        valueHtml +
      '</td>' +
    '</tr>'
  );
}
