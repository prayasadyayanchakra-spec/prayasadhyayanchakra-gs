/**
 * Google Apps Script writer for bank statement uploads.
 *
 * The master spreadsheet is created on the first upload. Unique credit
 * transactions with an account holder name are mirrored to the credit register.
 */
var CREDIT_SHEET_NAME = 'Credit';
var DEBIT_SHEET_NAME = 'Debit';
var DUPLICATE_SHEET_NAME = 'Duplicates';
var MASTER_SPREADSHEET_NAME = 'PRAYAS Bank Statement Transactions';
var MASTER_SPREADSHEET_ID_PROPERTY = 'PRAYAS_STATEMENT_MASTER_SPREADSHEET_ID';
var DESTINATION_SPREADSHEET_ID = '1yQbDh-M9JiAcyAa9edc4MlJqYg94QUx9y7JohAtRows';
var DESTINATION_SHEET_NAME = 'Statement Credits';
var DESTINATION_HEADERS = ['Account Holder Name', 'Reference / UTR', 'Date', 'Credit Amount'];
var DESTINATION_KEY_NOTE_PREFIX = 'PRAYAS_STATEMENT_TRANSACTION_KEY:';
var SCRIPT_VERSION = 'statement-admissions-v14-school-news';
var NEWS_SHEET_NAME = 'NEWS';
var LEGACY_NEWS_SHEET_NAME = 'NEWS FEED';
var NEWS_PREVIOUS_FEED_HEADERS = ['News_ID', 'Headline', 'Short_Description', 'Full_Description', 'Media_Type', 'Image_URL', 'YouTube_URL', 'Category', 'Topic', 'Author', 'Published_Date', 'External_Link', 'Status', 'Display_Order', 'Featured'];
var NEWS_FEED_HEADERS = NEWS_PREVIOUS_FEED_HEADERS.concat(['School_ID', 'School_Name']);
var LEGACY_NEWS_FEED_HEADERS = ['News ID', 'Published At', 'Title', 'Story', 'Image URL', 'Image File ID', 'Published By', 'YouTube Video ID'];
var NEWS_IMAGE_FOLDER_PROPERTY = 'PRAYAS_NEWS_IMAGE_FOLDER_ID';
var NEWS_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
var TRANSACTION_HEADERS = ['Transaction Date', 'Value Date', 'Description', 'Reference / UTR', 'Debit', 'Credit', 'Balance', 'Account Holder Name', 'School', 'Source File', 'Uploaded At', 'Uploaded By', 'Transaction Key', 'IFSC', 'Masked Account Number', 'UPI ID', 'Mode', 'Branch'];
var LEGACY_TRANSACTION_HEADERS = ['Transaction Date', 'Value Date', 'Description', 'Reference / UTR', 'Debit', 'Credit', 'Balance', 'Account Holder Name', 'School', 'Source File', 'Uploaded At', 'Uploaded By', 'Transaction Key'];
var PREVIOUS_TRANSACTION_HEADERS = ['Transaction Date', 'Value Date', 'Description', 'Reference / UTR', 'Debit', 'Credit', 'Balance', 'School', 'Source File', 'Uploaded At', 'Uploaded By', 'Transaction Key'];
var TRANSACTIONS_SHEET_NAME = 'TRANSACTIONS';
var TRANSACTIONS_HEADERS = [
  'Transaction Date', 'Value Date', 'Description / Narration', 'UTR / Reference Number',
  'Debit Amount', 'Credit Amount', 'Transaction Type', 'Closing Balance', 'School',
  'Bank Name', 'Source Statement ID', 'Source File', 'Uploaded At', 'Uploaded By',
  'Transaction Key', 'Transaction Time'
];
var STATEMENT_UPLOAD_HEADERS = [
  'Statement ID', 'Upload Date', 'School', 'Bank Name', 'File Name', 'Uploaded By',
  'Total Transactions', 'Imported', 'Duplicates', 'Failed', 'Processing Status', 'Errors'
];
var STATEMENT_ERROR_HEADERS = ['Statement ID', 'Row Number', 'Source Row', 'Error'];
var ADMISSIONS_SPREADSHEET_PROPERTY = 'PRAYAS_ADMISSIONS_SPREADSHEET_ID';
var ADMISSIONS_UPI_PROPERTY = 'PRAYAS_ADMISSIONS_UPI_IDS';
var PUBLICATIONS_UPI_ID_PROPERTY = 'PRAYAS_PUBLICATIONS_UPI_ID';
var ADMISSIONS_ADMINS_PROPERTY = 'PRAYAS_ADMISSIONS_ADMIN_USERS';
var ADMISSIONS_BOOTSTRAP_PROPERTY = 'PRAYAS_ADMISSIONS_BOOTSTRAP_TOKEN';
var ADMISSIONS_SESSION_TTL_SECONDS = 21600;
var ADMISSIONS_HEADERS = [
  'Application ID', 'Application Date', 'School Name', 'Student Full Name',
  "Father's Name", "Mother's Name", 'Date of Birth', 'Gender',
  'Aadhaar Number (Masked)', 'Caste', 'Admission Class', 'Phone Number',
  'Email', 'Address', 'Admission Fee', 'Payment Method', 'UTR Reference Number',
  'Payment Status', 'Application Status', 'Verification Date', 'Verified By',
  'Payment Reference', 'Idempotency Key', 'Transaction Matching Status',
  'Student ID', 'Roll Number'
];
var ADMISSIONS_AUDIT_HEADERS = ['Application ID', 'Timestamp', 'Admin User', 'Action', 'Field', 'Previous Value', 'New Value'];
var VERIFIED_STUDENT_HEADERS = [
  'Student ID', 'Roll Number', 'School Key', 'School Name', 'Student Full Name',
  "Father's Name", "Mother's Name", 'Date of Birth', 'Gender',
  'Aadhaar Number (Masked)', 'Caste', 'Class', 'Phone Number', 'Email',
  'Address', 'Admission Date', 'Application ID', 'Approved At', 'Approved By'
];
var PRAYAS_STUDENT_HEADERS = ['Student ID', 'School Key', 'Monthly Fee Exempt', 'Admission Fee Exempt', 'Approved By', 'Approved At'];
var FEE_PAYMENT_HEADERS = [
  'Payment ID', 'Submission ID', 'Submitted At', 'Student ID', 'Roll Number',
  'School Key', 'School Name', 'Class', 'Fee Period', 'Fee Type', 'Amount',
  'Payment Method', 'Payment Reference', 'UTR Reference Number', 'Payment Status',
  'Transaction Matching Status', 'Verification Date', 'Verified By', 'Receipt ID',
  'Monthly Base Fee', 'Late Fine'
];
var VERIFIED_PAYMENT_HEADERS = [
  'Payment ID', 'Receipt ID', 'Student ID', 'Roll Number', 'School Key',
  'School Name', 'Class', 'Fee Period', 'Fee Type', 'Amount', 'Payment Method',
  'UTR Reference Number', 'Paid Date', 'Verified By', 'Application ID'
];
var PAYMENT_AUDIT_HEADERS = [
  'Payment ID', 'Timestamp', 'Admin User', 'Action', 'Field', 'Previous Value', 'New Value'
];
var STUDENT_ROSTER_SOURCES = {
  bokakhat: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vS_sE3_xu9yygPS3kMtL8jxfoMxNBrgE9Jva8uPf3AJsvgR1nY1wd_GGVF-1dG4A7oQiJzr3J1VSfV2/pub?gid=913320722&single=true&output=csv',
  brahmaputra: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRnsSrQcl2zaBoUJmEMCt-nfXb9cOySewd8NJVOrx3T2LZmcXLIVjNeawXx60wjqMw6xH5pBwfGeMFE/pub?gid=1463196399&single=true&output=csv',
  mohuramukh: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vS0porGZNVIhGUQQgzSOmXvii8_hRA-PsWXJ5SiuL7i427xAK3qFglB9oZjpp12HgQlA1zOF2hwWCT2/pub?gid=0&single=true&output=csv'
};
var WEBSITE_REQUEST_HEADERS = [
  'Request ID', 'Submission Date', 'Request Type', 'Source', 'Item ID',
  'Item Name', 'Quantity', 'Class', 'Fee Type', 'Name', 'Phone Number',
  'Email', 'Address', 'Amount', 'Payment Method', 'Payment Reference',
  'UTR Reference Number', 'Payment Status', 'Request Status', 'Idempotency Key'
];
var SCHOOL_FEE_SOURCES = {
  bokakhat: {
    name: 'Bokakhat Jatiya Bidyalaya',
    upiKey: 'bokakhat',
    csv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vS_sE3_xu9yygPS3kMtL8jxfoMxNBrgE9Jva8uPf3AJsvgR1nY1wd_GGVF-1dG4A7oQiJzr3J1VSfV2/pub?gid=0&single=true&output=csv'
  },
  brahmaputra: {
    name: 'Brahmaputra Jatiya Bidyalaya',
    upiKey: 'brahmaputra',
    csv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRnsSrQcl2zaBoUJmEMCt-nfXb9cOySewd8NJVOrx3T2LZmcXLIVjNeawXx60wjqMw6xH5pBwfGeMFE/pub?gid=0&single=true&output=csv'
  },
  mohuramukh: {
    name: 'Mohuramukh Jatiya Bidyalaya',
    upiKey: 'mohuramukh',
    csv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vS0porGZNVIhGUQQgzSOmXvii8_hRA-PsWXJ5SiuL7i427xAK3qFglB9oZjpp12HgQlA1zOF2hwWCT2/pub?gid=562373769&single=true&output=csv'
  }
};
var NATIVE_FEE_SOURCES = {
  chitrakala: {
    name: 'Bokakhat Chitrakala Bidyalay',
    upiKey: 'bokakhat',
    csv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTQvEWGbxPuu0kLUlqMhJTxUca_XTEaGO_vtnADLBvbLrBvIzdJ9yzL2URnnWgl0j3mwPRfPD4PHAZQ/pub?gid=0&single=true&output=csv'
  },
  kabya: {
    name: 'Kabya Kanan',
    upiKey: 'bokakhat',
    csv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSvXyxA7qptLf4u2DbwQIkl58EkZNMz5bvUP5E1Y9zjfAly0xh5F_MApaLZfpy3LUsMq0SJQ2OxgxFg/pub?gid=0&single=true&output=csv'
  },
  sangeet: {
    name: 'Sangeet Kala Academy',
    upiKey: 'bokakhat',
    csv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSZNUjZAYo6L2LvkaesPOppT2X_X2gs_R6PcOIVHXq6b4-NDJD3GH64bDp6i5fO7wblttWOLLf3uZqN/pub?gid=0&single=true&output=csv'
  }
};
var NATIVE_ORDER_SOURCES = [
  'school-bookstore', 'book-rally', 'amar-pathar',
  'publications-prayas', 'publications-other'
];

function doPost(event) {
  var action = 'unknown';
  var startedAt = Date.now();
  try {
    var payload = JSON.parse((event && event.postData && event.postData.contents) || '{}');
    action = String(payload.action || 'unknown');
    if (payload.action === 'healthCheck') return jsonResponse({ ok: true, version: SCRIPT_VERSION });
    if (!payload.action) throw new Error('Use an authenticated admin action to upload bank statements.');
    var result = handleNativeAction_(payload);
    Logger.log('Native API request succeeded: action=' + action + ', durationMs=' + (Date.now() - startedAt));
    return jsonResponse(result);
  } catch (error) {
    Logger.log('Native API request failed: action=' + action + ', durationMs=' + (Date.now() - startedAt) + ', error=' + String(error && error.message || error));
    return jsonResponse({ ok: false, error: String(error && error.message || error) });
  }
}

function getMasterSpreadsheet() {
  var properties = PropertiesService.getScriptProperties();
  var spreadsheetId = properties.getProperty(MASTER_SPREADSHEET_ID_PROPERTY);
  if (spreadsheetId) return SpreadsheetApp.openById(spreadsheetId);

  var spreadsheet = SpreadsheetApp.create(MASTER_SPREADSHEET_NAME);
  var defaultSheets = spreadsheet.getSheets();
  if (defaultSheets.length === 1 && defaultSheets[0].getLastRow() === 0 && defaultSheets[0].getLastColumn() === 0) {
    defaultSheets[0].setName(CREDIT_SHEET_NAME);
  }
  properties.setProperty(MASTER_SPREADSHEET_ID_PROPERTY, spreadsheet.getId());
  return spreadsheet;
}

function getOrCreateTransactionSheet(spreadsheet, sheetName) {
  var sheet = spreadsheet.getSheetByName(sheetName) || spreadsheet.insertSheet(sheetName);
  var currentHeaders = sheet.getLastColumn() > 0 ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] : [];
  var valid = TRANSACTION_HEADERS.every(function (header, index) { return String(currentHeaders[index] || '').trim() === header; });
  var legacyLayout = LEGACY_TRANSACTION_HEADERS.every(function (header, index) { return String(currentHeaders[index] || '').trim() === header; });
  var previousLayout = PREVIOUS_TRANSACTION_HEADERS.every(function (header, index) { return String(currentHeaders[index] || '').trim() === header; });
  if (!valid && previousLayout) {
    sheet.insertColumnAfter(7);
    sheet.getRange(1, 8).setValue('Account Holder Name');
    currentHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    legacyLayout = LEGACY_TRANSACTION_HEADERS.every(function (header, index) { return String(currentHeaders[index] || '').trim() === header; });
  }
  if (!valid && legacyLayout) {
    sheet.getRange(1, LEGACY_TRANSACTION_HEADERS.length + 1, 1, TRANSACTION_HEADERS.length - LEGACY_TRANSACTION_HEADERS.length)
      .setValues([TRANSACTION_HEADERS.slice(LEGACY_TRANSACTION_HEADERS.length)]);
    valid = true;
  }
  if (!valid) {
    if (sheet.getLastRow() > 0 || sheet.getLastColumn() > 0) {
      var legacyName = sheetName + ' Legacy ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
      sheet.setName(legacyName);
      sheet = spreadsheet.insertSheet(sheetName);
    }
    sheet.getRange(1, 1, 1, TRANSACTION_HEADERS.length).setValues([TRANSACTION_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, TRANSACTION_HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

function syncCreditTransactions(creditSheet) {
  var destinationSpreadsheet = SpreadsheetApp.openById(DESTINATION_SPREADSHEET_ID);
  var destinationSheet = getOrCreateDestinationSheet(destinationSpreadsheet);
  var existingSourceKeys = {};
  var existingSourceRows = {};
  var existingLegacyKeys = {};

  if (destinationSheet.getLastRow() > 1) {
    var existingCount = destinationSheet.getLastRow() - 1;
    var existingRows = destinationSheet.getRange(2, 1, existingCount, DESTINATION_HEADERS.length).getValues();
    var existingNotes = destinationSheet.getRange(2, 1, existingCount, 1).getNotes();
    existingRows.forEach(function (row, index) {
      var note = String(existingNotes[index][0] || '');
      if (note.indexOf(DESTINATION_KEY_NOTE_PREFIX) === 0) {
        var transactionKey = note.slice(DESTINATION_KEY_NOTE_PREFIX.length);
        existingSourceKeys[transactionKey] = true;
        existingSourceRows[transactionKey] = { rowNumber: index + 2, values: row };
      } else {
        existingLegacyKeys[normalizeExportKey(row)] = true;
      }
    });
  }

  var creditRows = creditSheet.getLastRow() > 1
    ? creditSheet.getRange(2, 1, creditSheet.getLastRow() - 1, TRANSACTION_HEADERS.length).getValues()
    : [];
  var accountHolderIndex = TRANSACTION_HEADERS.indexOf('Account Holder Name');
  var referenceIndex = TRANSACTION_HEADERS.indexOf('Reference / UTR');
  var transactionDateIndex = TRANSACTION_HEADERS.indexOf('Transaction Date');
  var valueDateIndex = TRANSACTION_HEADERS.indexOf('Value Date');
  var creditIndex = TRANSACTION_HEADERS.indexOf('Credit');
  var transactionKeyIndex = TRANSACTION_HEADERS.indexOf('Transaction Key');
  var rowsToAppend = [];
  creditRows.forEach(function (row) {
    var accountHolderName = String(row[accountHolderIndex] || '').trim();
    var creditAmount = numberValue(row[creditIndex]);
    if (!accountHolderName || !creditAmount) return;

    var exportRow = [
      accountHolderName,
      String(row[referenceIndex] || '').trim(),
      String(row[transactionDateIndex] || row[valueDateIndex] || '').trim(),
      creditAmount
    ];
    var transactionKey = String(row[transactionKeyIndex] || '').trim();
    var legacyKey = normalizeExportKey(exportRow);
    var existingExport = transactionKey && existingSourceRows[transactionKey];
    if (existingExport) {
      if (exportRow[0] && String(existingExport.values[0] || '').trim() !== exportRow[0]) {
        destinationSheet.getRange(existingExport.rowNumber, 1).setValue(exportRow[0]);
        existingExport.values[0] = exportRow[0];
      }
      if (exportRow[1] && String(existingExport.values[1] || '').trim() !== exportRow[1]) {
        destinationSheet.getRange(existingExport.rowNumber, 2).setValue(exportRow[1]);
        existingExport.values[1] = exportRow[1];
      }
      return;
    }
    if ((transactionKey && existingSourceKeys[transactionKey]) || existingLegacyKeys[legacyKey]) return;
    if (transactionKey) existingSourceKeys[transactionKey] = true;
    rowsToAppend.push({ values: exportRow, key: transactionKey });
  });

  if (rowsToAppend.length) {
    var firstRow = destinationSheet.getLastRow() + 1;
    destinationSheet.getRange(firstRow, 1, rowsToAppend.length, DESTINATION_HEADERS.length)
      .setValues(rowsToAppend.map(function (row) { return row.values; }));
    destinationSheet.getRange(firstRow, 1, rowsToAppend.length, 1)
      .setNotes(rowsToAppend.map(function (row) { return [row.key ? DESTINATION_KEY_NOTE_PREFIX + row.key : '']; }));
  }
  return rowsToAppend.length;
}

function indexTransactionsByFingerprint(sheets) {
  var transactions = {};
  var schoolIndex = TRANSACTION_HEADERS.indexOf('School');
  var transactionDateIndex = TRANSACTION_HEADERS.indexOf('Transaction Date');
  var valueDateIndex = TRANSACTION_HEADERS.indexOf('Value Date');
  var descriptionIndex = TRANSACTION_HEADERS.indexOf('Description');
  var debitIndex = TRANSACTION_HEADERS.indexOf('Debit');
  var creditIndex = TRANSACTION_HEADERS.indexOf('Credit');
  var balanceIndex = TRANSACTION_HEADERS.indexOf('Balance');

  sheets.forEach(function (sheet) {
    if (sheet.getLastRow() < 2) return;
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, TRANSACTION_HEADERS.length).getValues();
    rows.forEach(function (row, index) {
      var fingerprint = transactionFingerprint(row[schoolIndex], row[transactionDateIndex], row[valueDateIndex], row[descriptionIndex], row[debitIndex], row[creditIndex], row[balanceIndex]);
      if (!transactions[fingerprint]) transactions[fingerprint] = { sheet: sheet, rowNumber: index + 2 };
    });
  });
  return transactions;
}

function enrichExistingTransaction(sheet, rowNumber, transaction) {
  var existing = sheet.getRange(rowNumber, 1, 1, TRANSACTION_HEADERS.length).getValues()[0];
  var schoolIndex = TRANSACTION_HEADERS.indexOf('School');
  var payeeIndex = TRANSACTION_HEADERS.indexOf('Account Holder Name');
  var fields = [
    { header: 'Reference / UTR', value: transaction.reference, replace: false },
    { header: 'Account Holder Name', value: transaction.accountHolderName, replace: normalizeKey(existing[payeeIndex]) === normalizeKey(existing[schoolIndex]) },
    { header: 'Value Date', value: transaction.valueDate },
    { header: 'IFSC', value: transaction.ifsc },
    { header: 'Masked Account Number', value: transaction.maskedAccountNumber },
    { header: 'UPI ID', value: transaction.upiId },
    { header: 'Mode', value: transaction.mode },
    { header: 'Branch', value: transaction.branch }
  ];
  fields.forEach(function (field) {
    if (!field.value) return;
    var column = TRANSACTION_HEADERS.indexOf(field.header);
    var current = String(existing[column] || '').trim();
    if (!current || (field.replace && current !== field.value)) {
      sheet.getRange(rowNumber, column + 1).setValue(field.value);
      existing[column] = field.value;
    }
  });
}

function transactionFingerprint(school, transactionDate, valueDate, description, debit, credit, balance) {
  return [school, transactionDate, valueDate, description, debit, credit, balance].map(normalizeKey).join('|');
}

function getOrCreateDestinationSheet(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(DESTINATION_SHEET_NAME) || spreadsheet.insertSheet(DESTINATION_SHEET_NAME);
  var currentHeaders = sheet.getLastColumn() > 0
    ? sheet.getRange(1, 1, 1, DESTINATION_HEADERS.length).getValues()[0]
    : [];
  var valid = DESTINATION_HEADERS.every(function (header, index) { return String(currentHeaders[index] || '').trim() === header; });
  if (!valid) {
    if (sheet.getLastRow() > 0 || sheet.getLastColumn() > 0) {
      throw new Error('The destination tab "' + DESTINATION_SHEET_NAME + '" already has different headers. Rename or clear that tab before exporting.');
    }
    sheet.getRange(1, 1, 1, DESTINATION_HEADERS.length).setValues([DESTINATION_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, DESTINATION_HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

function normalizeExportKey(row) {
  return row.map(normalizeKey).join('|');
}

function readExistingKeys(sheet) {
  if (sheet.getLastRow() < 2) return [];
  var keyColumn = TRANSACTION_HEADERS.indexOf('Transaction Key') + 1;
  return sheet.getRange(2, keyColumn, sheet.getLastRow() - 1, 1).getValues().map(function (row) { return normalizeStoredKey(row[0]); }).filter(Boolean);
}

function appendRows(sheet, rows) {
  if (!rows.length) return;
  var columnCount = rows[0].length;
  if (!columnCount || rows.some(function (row) { return !row || row.length !== columnCount; })) {
    throw new Error('Rows must all contain the same number of columns.');
  }
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, columnCount).setValues(rows);
}

function normalizeTransaction(row, columns, payload, uploadedAt) {
  var transactionDate = cell(row, columns.transactionDate);
  var valueDate = cell(row, columns.valueDate);
  var description = cell(row, columns.description);
  var reference = cell(row, columns.reference);
  var accountHolderName = cell(row, columns.accountHolderName);
  var ifsc = cell(row, columns.ifsc);
  var maskedAccountNumber = cell(row, columns.maskedAccountNumber);
  var upiId = cell(row, columns.upiId);
  var mode = cell(row, columns.mode);
  var branch = cell(row, columns.branch);
  var debit = numberValue(cell(row, columns.debit));
  var credit = numberValue(cell(row, columns.credit));
  var amount = numberValue(cell(row, columns.amount));
  var balance = cell(row, columns.balance);
  var typeValue = cell(row, columns.type).toLowerCase();

  if (!debit && !credit && amount) {
    if (typeValue.indexOf('debit') >= 0 || typeValue === 'dr' || typeValue === 'withdrawal') debit = amount;
    else credit = amount;
  }
  if (!debit && !credit) return null;

  var type = debit ? 'debit' : 'credit';
  var keyParts = [payload.school, reference, transactionDate, valueDate, description, debit, credit, balance];
  var key = 'ROW|' + keyParts.map(normalizeKey).join('|');
  var legacyRowParts = [reference, transactionDate || valueDate, description, debit, credit, balance];
  var legacyKey = normalizeKey(reference) ? 'REF|' + normalizeKey(reference) : 'ROW|' + legacyRowParts.map(normalizeKey).join('|');
  return {
    type: type,
    valueDate: valueDate,
    reference: reference,
    accountHolderName: accountHolderName,
    ifsc: ifsc,
    maskedAccountNumber: maskedAccountNumber,
    upiId: upiId,
    mode: mode,
    branch: branch,
    key: key,
    legacyKey: legacyKey,
    fingerprint: transactionFingerprint(payload.school, transactionDate, valueDate, description, debit || '', credit || '', balance),
    fingerprintWithoutValueDate: transactionFingerprint(payload.school, transactionDate, '', description, debit || '', credit || '', balance),
    values: [transactionDate, valueDate, description, reference, debit || '', credit || '', balance, accountHolderName, String(payload.school || ''), String(payload.fileName || 'uploaded-statement.csv'), uploadedAt, String(payload.admin || ''), key, ifsc, maskedAccountNumber, upiId, mode, branch]
  };
}

function mapColumns(headers) {
  var normalized = headers.map(normalizeHeader);
  return {
    transactionDate: findColumn(normalized, ['TRANSACTIONDATE', 'DATE', 'TXNDATE', 'POSTINGDATE']),
    transactionTime: findExactColumn_(normalized, ['TRANSACTIONTIME', 'TXNTIME', 'POSTINGTIME', 'TIME']),
    valueDate: findColumn(normalized, ['VALUEDATE', 'VALUEDT']),
    description: findColumn(normalized, ['DESCRIPTION', 'NARRATION', 'PARTICULARS', 'DETAILS']),
    reference: findColumn(normalized, ['UTR', 'UTRNUMBER', 'REFERENCENUMBER', 'REFERENCENO', 'TRANSACTIONID', 'TRANSACTIONREFERENCE', 'CHEQUENUMBER']),
    debit: findColumn(normalized, ['DEBIT', 'WITHDRAWAL', 'DEBITAMOUNT', 'WITHDRAWALAMOUNT']),
    credit: findColumn(normalized, ['CREDIT', 'DEPOSIT', 'CREDITAMOUNT', 'DEPOSITAMOUNT']),
    amount: findColumn(normalized, ['AMOUNT', 'TRANSACTIONAMOUNT']),
    balance: findColumn(normalized, ['BALANCE', 'CLOSINGBALANCE', 'RUNNINGBALANCE']),
    accountHolderName: findColumn(normalized, ['ACCOUNTHOLDERNAME', 'PAYEENAME', 'ACCOUNTHOLDER', 'ACCOUNTNAME', 'CUSTOMERNAME', 'NAME']),
    ifsc: findColumn(normalized, ['IFSC', 'IFSCCODE', 'BANKIFSC']),
    maskedAccountNumber: findColumn(normalized, ['MASKEDACCOUNTNUMBER']),
    upiId: findColumn(normalized, ['UPIID', 'VPA', 'VIRTUALPAYMENTADDRESS']),
    mode: findColumn(normalized, ['MODE', 'TRANSACTIONMODE', 'PAYMENTMODE']),
    branch: findColumn(normalized, ['BRANCH']),
    type: findColumn(normalized, ['TYPE', 'TRANSACTIONTYPE', 'DRCR', 'DEBITCREDIT'])
  };
}

function transactionHeaderIndexes_(headers) {
  var normalized = headers.map(normalizeHeader);
  return {
    transactionDate: findColumn(normalized, ['TRANSACTIONDATE', 'DATE', 'TXNDATE', 'POSTINGDATE']),
    transactionTime: findExactColumn_(normalized, ['TRANSACTIONTIME', 'TXNTIME', 'POSTINGTIME', 'TIME']),
    valueDate: findColumn(normalized, ['VALUEDATE', 'VALUEDT']),
    description: findColumn(normalized, ['DESCRIPTION', 'DESCRIPTIONNARRATION', 'NARRATION', 'PARTICULARS', 'DETAILS']),
    reference: findColumn(normalized, ['UTRREFERENCENUMBER', 'REFERENCENOUTR', 'UTR', 'UTRNUMBER', 'REFERENCENUMBER', 'REFERENCENO', 'TRANSACTIONID', 'TRANSACTIONREFERENCE', 'CHEQUENUMBER']),
    debit: findColumn(normalized, ['DEBITAMOUNT', 'DEBIT', 'WITHDRAWAL', 'WITHDRAWALAMOUNT']),
    credit: findColumn(normalized, ['CREDITAMOUNT', 'CREDIT', 'DEPOSIT', 'DEPOSITAMOUNT']),
    amount: findColumn(normalized, ['TRANSACTIONAMOUNT', 'AMOUNT']),
    type: findColumn(normalized, ['TRANSACTIONTYPE', 'TYPE', 'DRCR', 'DEBITCREDIT']),
    balance: findColumn(normalized, ['CLOSINGBALANCE', 'BALANCE', 'RUNNINGBALANCE']),
    school: findColumn(normalized, ['SCHOOL', 'SCHOOLNAME']),
    bankName: findColumn(normalized, ['BANKNAME', 'BANK', 'INSTITUTION']),
    statementId: findColumn(normalized, ['SOURCESTATEMENTID', 'STATEMENTID', 'UPLOADID']),
    fileName: findColumn(normalized, ['SOURCEFILE', 'FILENAME', 'STATEMENTFILE']),
    uploadedAt: findColumn(normalized, ['UPLOADEDAT', 'UPLOADDATE']),
    uploadedBy: findColumn(normalized, ['UPLOADEDBY', 'ADMIN', 'ADMINUSER']),
    transactionKey: findColumn(normalized, ['TRANSACTIONKEY', 'DUPLICATEKEY', 'FINGERPRINT'])
  };
}

function getTransactionsSheet_(spreadsheet) {
  spreadsheet = spreadsheet || getAdmissionSpreadsheet_();
  var sheet = spreadsheet.getSheetByName(TRANSACTIONS_SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(TRANSACTIONS_SHEET_NAME);
  if (sheet.getLastRow() === 0 && sheet.getLastColumn() === 0) {
    sheet.getRange(1, 1, 1, TRANSACTIONS_HEADERS.length).setValues([TRANSACTIONS_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, TRANSACTIONS_HEADERS.length).setFontWeight('bold');
  }
  if (sheet.getLastColumn() < 1) throw new Error('The TRANSACTIONS tab needs a header row.');

  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  if (!headers.some(function (header) { return String(header || '').trim(); })) {
    throw new Error('The TRANSACTIONS tab needs a header row.');
  }
  var indexes = transactionHeaderIndexes_(headers);
  var requiredColumns = [
    ['transactionDate', 'Transaction Date'], ['valueDate', 'Value Date'],
    ['description', 'Description / Narration'], ['reference', 'UTR / Reference Number'],
    ['debit', 'Debit Amount'], ['credit', 'Credit Amount'],
    ['type', 'Transaction Type'], ['balance', 'Closing Balance'],
    ['school', 'School'], ['bankName', 'Bank Name'],
    ['statementId', 'Source Statement ID'], ['fileName', 'Source File'],
    ['uploadedAt', 'Uploaded At'], ['uploadedBy', 'Uploaded By'],
    ['transactionKey', 'Transaction Key'], ['transactionTime', 'Transaction Time']
  ];
  requiredColumns.forEach(function (item) {
    if (indexes[item[0]] >= 0) return;
    var column = sheet.getLastColumn() + 1;
    sheet.getRange(1, column).setValue(item[1]);
    headers.push(item[1]);
    indexes = transactionHeaderIndexes_(headers);
  });
  return { sheet: sheet, headers: headers, indexes: indexes };
}

function transactionAmountFromRow_(row, indexes) {
  var credit = indexes.credit >= 0 ? numberValue(row[indexes.credit]) : 0;
  if (!credit && indexes.amount >= 0) {
    var type = indexes.type >= 0 ? String(row[indexes.type] || '').toLowerCase() : '';
    if (type.indexOf('credit') >= 0 || type === 'cr' || type === 'deposit') credit = numberValue(row[indexes.amount]);
  }
  return credit;
}

function transactionTypeFromRow_(row, indexes) {
  var type = indexes.type >= 0 ? String(row[indexes.type] || '').toLowerCase() : '';
  if (type.indexOf('debit') >= 0 || type === 'dr' || type === 'withdrawal') return 'debit';
  if (type.indexOf('credit') >= 0 || type === 'cr' || type === 'deposit') return 'credit';
  if (indexes.credit >= 0 && numberValue(row[indexes.credit]) > 0) return 'credit';
  if (indexes.debit >= 0 && numberValue(row[indexes.debit]) > 0) return 'debit';
  return '';
}

function normalizeTransactionDate_(value) {
  var text = String(value || '').trim();
  if (/^\d{5}(?:\.\d+)?$/.test(text) && Number(text) >= 20000 && Number(text) <= 80000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(text) * 86400000)).toISOString().slice(0, 10);
  }
  var match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (match) return match[1] + '-' + ('0' + match[2]).slice(-2) + '-' + ('0' + match[3]).slice(-2);

  match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (match) {
    var year = Number(match[3]);
    if (year < 100) year += year < 50 ? 2000 : 1900;
    return year + '-' + ('0' + match[2]).slice(-2) + '-' + ('0' + match[1]).slice(-2);
  }

  match = text.match(/^(\d{1,2})[-\s]([A-Za-z]{3,})[-\s](\d{2,4})/);
  if (match) {
    var months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    var month = months[match[2].slice(0, 3).toLowerCase()];
    var monthYear = Number(match[3]);
    if (month) {
      if (monthYear < 100) monthYear += monthYear < 50 ? 2000 : 1900;
      return monthYear + '-' + ('0' + month).slice(-2) + '-' + ('0' + Number(match[1])).slice(-2);
    }
  }
  return normalizeKey(text);
}

function transactionImportKey_(reference, date, description, amount, type) {
  var ref = normalizeUtrValue_(reference);
  var pieces = ref
    ? [ref, Number(amount).toFixed(2), normalizeTransactionDate_(date), type]
    : [normalizeTransactionDate_(date), normalizeKey(description), Number(amount).toFixed(2), type];
  return pieces.map(normalizeKey).join('|');
}

function normalizeTransactionTime_(date, time) {
  var text = String(time || '').trim();
  if (!text) {
    var dateText = String(date || '').trim();
    var serial = Number(dateText);
    if (/^\d{5}\.\d+$/.test(dateText) && serial >= 20000 && serial <= 80000) {
      var seconds = Math.round((serial - Math.floor(serial)) * 86400) % 86400;
      return ('0' + Math.floor(seconds / 3600)).slice(-2) + ':' +
        ('0' + Math.floor(seconds % 3600 / 60)).slice(-2) + ':' + ('0' + seconds % 60).slice(-2);
    }
    var embedded = dateText.match(/[T\s](\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)(?:\s|$|Z|[+-]\d{2}:?\d{2})/i);
    text = embedded ? embedded[1].trim() : '';
  }
  if (!text) return '';
  if (/^(?:0(?:\.\d+)?|\.\d+)$/.test(text)) {
    var totalSeconds = Math.round(Number(text) * 86400) % 86400;
    return ('0' + Math.floor(totalSeconds / 3600)).slice(-2) + ':' +
      ('0' + Math.floor(totalSeconds % 3600 / 60)).slice(-2) + ':' + ('0' + totalSeconds % 60).slice(-2);
  }
  var match = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) throw new Error('Unsupported transaction time: ' + text);
  var hour = Number(match[1]);
  var minute = Number(match[2]);
  var second = Number(match[3] || 0);
  var period = String(match[4] || '').toUpperCase();
  if (minute > 59 || second > 59 || (period ? hour < 1 || hour > 12 : hour > 23)) {
    throw new Error('Invalid transaction time: ' + text);
  }
  if (period) hour = hour % 12 + (period === 'PM' ? 12 : 0);
  return ('0' + hour).slice(-2) + ':' + ('0' + minute).slice(-2) + ':' + ('0' + second).slice(-2);
}

function isDuplicateTransaction_(index, key, time) {
  var existing = index[key];
  return Boolean(existing && (!time || existing.withoutTime || existing.times[time]));
}

function indexTransaction_(index, key, time) {
  if (!index[key]) index[key] = { withoutTime: false, times: {} };
  if (time) index[key].times[time] = true;
  else index[key].withoutTime = true;
}

function transactionRowForSheet_(transaction, columns, context) {
  var row = new Array(columns.headers.length);
  for (var index = 0; index < row.length; index += 1) row[index] = '';
  var values = {
    transactionDate: transaction.values[0],
    valueDate: transaction.valueDate,
    description: transaction.values[2],
    reference: transaction.reference,
    debit: transaction.values[4],
    credit: transaction.values[5],
    type: transaction.type.toUpperCase(),
    balance: transaction.values[6],
    school: context.schoolName,
    bankName: context.bankName,
    statementId: context.statementId,
    fileName: context.fileName,
    uploadedAt: context.uploadedAt,
    uploadedBy: context.adminUser,
    transactionKey: transaction.importKey,
    transactionTime: transaction.importTime
  };
  Object.keys(values).forEach(function (key) {
    var column = columns.indexes[key];
    if (column >= 0) row[column] = key === 'description' || key === 'reference' || key === 'school' ||
      key === 'bankName' || key === 'fileName' || key === 'uploadedBy'
      ? safeSheetText_(values[key])
      : values[key];
  });
  return row;
}

function uploadBankStatement_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var schoolKey = String(payload.school || '').trim().toLowerCase();
  var isPublications = schoolKey === 'publications';
  var school = isPublications ? { name: 'Prayas Publications' } : SCHOOL_FEE_SOURCES[schoolKey];
  if (!school) throw new Error('Choose a valid school for this statement.');
  if (isPublications && admin.role !== 'superadmin' &&
      (admin.role !== 'publications-admin' || admin.school !== 'publications')) {
    throw new Error('Only Publications Admins can upload Publications statements.');
  }
  if (!isPublications && admin.role !== 'superadmin' && admin.school !== schoolKey) {
    throw new Error('You can only upload statements for your authorised school.');
  }
  var spreadsheet = isPublications
    ? institutionWorkbook_(PUBLICATIONS_CONFIG.property, PUBLICATIONS_CONFIG.label)
    : getAdmissionSpreadsheet_();
  var bankName = requiredText_(payload.bankName, 'Bank name', 120);
  var fileName = requiredText_(payload.fileName, 'Statement file name', 180);
  if (!/\.(?:pdf|csv|xls|xlsx)$/i.test(fileName)) throw new Error('Upload a PDF, CSV, XLS, or XLSX bank statement.');
  var statementId = requiredText_(payload.statementId, 'Statement upload ID', 80);
  if (!/^[A-Za-z0-9-]{20,80}$/.test(statementId)) throw new Error('The statement upload could not be identified. Choose the file again.');
  var csvText = String(payload.statementCsv || '');
  if (!csvText || csvText.length > 7000000) throw new Error('The extracted statement is empty or exceeds the 7 MB processing limit.');
  var csvRows = parseCsv(csvText);
  if (csvRows.length < 2) throw new Error('The uploaded statement has no transaction rows.');
  var columns = mapColumns(csvRows[0]);
  if (columns.transactionDate < 0 || (columns.debit < 0 && columns.credit < 0 && columns.amount < 0)) {
    throw new Error('Include a transaction date and debit/credit or amount column in the statement.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var history = getStatementUploadSheet_(spreadsheet);
    var previousRow = findCellRow_(history, 1, statementId);
    if (previousRow) {
      var previous = history.getRange(previousRow, 1, 1, STATEMENT_UPLOAD_HEADERS.length).getDisplayValues()[0];
      return {
        ok: true, duplicateUpload: true, statementId: statementId,
        total: Number(previous[6]) || 0, imported: Number(previous[7]) || 0,
        duplicates: Number(previous[8]) || 0, failed: Number(previous[9]) || 0,
        status: previous[10], spreadsheetUrl: spreadsheet.getUrl()
      };
    }

    var transactions = getTransactionsSheet_(spreadsheet);
    var statementErrors = getStatementErrorSheet_(spreadsheet);
    var existingKeys = {};
    if (transactions.sheet.getLastRow() > 1) {
      var existingRows = transactions.sheet.getRange(2, 1, transactions.sheet.getLastRow() - 1, transactions.headers.length).getDisplayValues();
      existingRows.forEach(function (row) {
        var type = transactionTypeFromRow_(row, transactions.indexes);
        var amount = type === 'debit' && transactions.indexes.debit >= 0
          ? numberValue(row[transactions.indexes.debit])
          : transactionAmountFromRow_(row, transactions.indexes);
        if (!amount && type === 'debit' && transactions.indexes.amount >= 0) amount = numberValue(row[transactions.indexes.amount]);
        var reference = transactions.indexes.reference >= 0 ? row[transactions.indexes.reference] : '';
        var date = transactions.indexes.transactionDate >= 0 ? row[transactions.indexes.transactionDate] : '';
        var time = transactions.indexes.transactionTime >= 0 ? row[transactions.indexes.transactionTime] : '';
        var description = transactions.indexes.description >= 0 ? row[transactions.indexes.description] : '';
        if (amount > 0 && type) {
          indexTransaction_(existingKeys, transactionImportKey_(reference, date, description, amount, type), normalizeTransactionTime_(date, time));
        }
      });
    }

    var uploadedAt = getTimestamp();
    var normalizedPayload = { school: school.name, fileName: fileName, admin: admin.username };
    var importedRows = [];
    var errors = [];
    var duplicateCount = 0;
    var dataRows = csvRows.slice(1);
    if (dataRows.length > 20000) throw new Error('A statement can contain at most 20,000 transaction rows.');
    dataRows.forEach(function (sourceRow, index) {
      if (!sourceRow.some(function (value) { return String(value || '').trim(); })) return;
      var transaction = normalizeTransaction(sourceRow, columns, normalizedPayload, new Date());
      if (!transaction) {
        errors.push([statementId, index + 2, '', 'Transaction date or debit/credit amount is missing.']);
        return;
      }
      var amount = transaction.type === 'credit' ? Number(transaction.values[5]) : Number(transaction.values[4]);
      var importKey = transactionImportKey_(transaction.reference, transaction.values[0], transaction.values[2], amount, transaction.type);
      var time;
      try {
        time = normalizeTransactionTime_(transaction.values[0], cell(sourceRow, columns.transactionTime));
      } catch (error) {
        errors.push([statementId, index + 2, '', String(error.message || error)]);
        return;
      }
      if (isDuplicateTransaction_(existingKeys, importKey, time)) {
        duplicateCount += 1;
        return;
      }
      indexTransaction_(existingKeys, importKey, time);
      transaction.importKey = importKey + (time ? '|TIME:' + time : '');
      transaction.importTime = time;
      importedRows.push(transactionRowForSheet_(transaction, transactions, {
        schoolName: school.name,
        bankName: bankName,
        statementId: statementId,
        fileName: fileName,
        uploadedAt: uploadedAt,
        adminUser: admin.username
      }));
    });

    if (importedRows.length) {
      var firstRow = transactions.sheet.getLastRow() + 1;
      transactions.sheet.getRange(firstRow, transactions.indexes.transactionDate + 1, importedRows.length, 1).setNumberFormat('@');
      transactions.sheet.getRange(firstRow, transactions.indexes.transactionTime + 1, importedRows.length, 1).setNumberFormat('@');
      transactions.sheet.getRange(firstRow, 1, importedRows.length, transactions.headers.length)
        .setValues(importedRows);
    }
    if (errors.length) {
      statementErrors.getRange(statementErrors.getLastRow() + 1, 1, errors.length, STATEMENT_ERROR_HEADERS.length).setValues(errors);
    }
    if (isPublications) {
      var publicationOrders = tradingSheet_(PUBLICATIONS_CONFIG, 'ORDERS', WEBSITE_REQUEST_HEADERS);
      var publicationRows = institutionRows_(publicationOrders);
      refreshPublicationsPaymentStatuses_(publicationOrders, publicationRows);
    }
    var totalRows = dataRows.filter(function (row) { return row.some(function (value) { return String(value || '').trim(); }); }).length;
    var status = errors.length ? 'COMPLETED WITH ERRORS' : 'COMPLETED';
    history.appendRow([
      safeSheetText_(statementId), uploadedAt, safeSheetText_(school.name), safeSheetText_(bankName),
      safeSheetText_(fileName), safeSheetText_(admin.username), totalRows, importedRows.length,
      duplicateCount, errors.length, status, errors.slice(0, 10).map(function (row) { return 'Row ' + row[1] + ': ' + row[3]; }).join(' | ')
    ]);
    return {
      ok: true, duplicateUpload: false, statementId: statementId, total: totalRows,
      imported: importedRows.length, duplicates: duplicateCount, failed: errors.length,
      errors: errors.slice(0, 50).map(function (row) { return { rowNumber: row[1], message: row[3] }; }),
      status: status, spreadsheetUrl: spreadsheet.getUrl()
    };
  } finally {
    lock.releaseLock();
  }
}

function listStatementUploads_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var schoolKey = String(payload.school || '').trim().toLowerCase();
  if (admin.role === 'publications-admin') schoolKey = 'publications';
  else if (admin.role !== 'superadmin') schoolKey = admin.school;
  var isPublications = schoolKey === 'publications';
  if (isPublications && admin.role !== 'superadmin' &&
      (admin.role !== 'publications-admin' || admin.school !== 'publications')) {
    throw new Error('Only Publications Admins can view Publications statement uploads.');
  }
  var school = isPublications ? { name: 'Prayas Publications' } : SCHOOL_FEE_SOURCES[schoolKey];
  if (schoolKey && !school) throw new Error('Admin school access is not configured.');
  var spreadsheet = isPublications
    ? institutionWorkbook_(PUBLICATIONS_CONFIG.property, PUBLICATIONS_CONFIG.label)
    : getAdmissionSpreadsheet_();
  var sheet = getStatementUploadSheet_(spreadsheet);
  var records = sheet.getLastRow() > 1
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, STATEMENT_UPLOAD_HEADERS.length).getDisplayValues()
    : [];
  if (admin.role !== 'superadmin') {
    records = records.filter(function (row) { return row[2] === school.name; });
  } else if (schoolKey) {
    records = records.filter(function (row) { return row[2] === school.name; });
  }
  return {
    ok: true,
    uploads: records.slice(-100).reverse().map(function (row) {
      var record = {};
      STATEMENT_UPLOAD_HEADERS.forEach(function (header, index) { record[header] = row[index] || ''; });
      return record;
    })
  };
}

function listStatementErrors_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var statementId = requiredText_(payload.statementId, 'Statement ID', 80);
  var schoolKey = String(payload.school || '').trim().toLowerCase();
  if (admin.role === 'publications-admin') schoolKey = 'publications';
  else if (admin.role !== 'superadmin') schoolKey = admin.school;
  var isPublications = schoolKey === 'publications';
  if (isPublications && admin.role !== 'superadmin' &&
      (admin.role !== 'publications-admin' || admin.school !== 'publications')) {
    throw new Error('Only Publications Admins can view Publications statement errors.');
  }
  var school = isPublications ? { name: 'Prayas Publications' } : SCHOOL_FEE_SOURCES[schoolKey];
  if (!school && admin.role !== 'superadmin') throw new Error('Admin school access is not configured.');
  var spreadsheet = isPublications
    ? institutionWorkbook_(PUBLICATIONS_CONFIG.property, PUBLICATIONS_CONFIG.label)
    : getAdmissionSpreadsheet_();
  var uploads = getStatementUploadSheet_(spreadsheet);
  var uploadRow = findCellRow_(uploads, 1, statementId);
  if (!uploadRow) throw new Error('Statement upload not found.');
  var upload = uploads.getRange(uploadRow, 1, 1, STATEMENT_UPLOAD_HEADERS.length).getDisplayValues()[0];
  if (admin.role !== 'superadmin') {
    if (upload[2] !== school.name) throw new Error('You can only view statement errors for your authorised school.');
  } else if (isPublications && upload[2] !== school.name) {
    throw new Error('This statement upload does not belong to Publications.');
  }
  var sheet = getStatementErrorSheet_(spreadsheet);
  var errors = sheet.getLastRow() > 1
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, STATEMENT_ERROR_HEADERS.length).getDisplayValues()
      .filter(function (row) { return row[0] === statementId; })
    : [];
  return {
    ok: true,
    errors: errors.map(function (row) { return { rowNumber: row[1], message: row[3] }; })
  };
}

function normalizeHeader(value) { return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); }

function findExactColumn_(headers, aliases) {
  for (var i = 0; i < aliases.length; i += 1) {
    var index = headers.indexOf(aliases[i]);
    if (index >= 0) return index;
  }
  return -1;
}

function findColumn(headers, aliases) {
  for (var i = 0; i < aliases.length; i += 1) {
    var exact = headers.indexOf(aliases[i]);
    if (exact >= 0) return exact;
  }
  for (var j = 0; j < headers.length; j += 1) {
    for (var k = 0; k < aliases.length; k += 1) {
      if (headers[j].indexOf(aliases[k]) >= 0) return j;
    }
  }
  return -1;
}

function cell(row, index) { return index >= 0 ? String(row[index] || '').trim() : ''; }

function numberValue(value) {
  var cleaned = String(value || '').replace(/[^0-9.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return 0;
  var parsed = Number(cleaned);
  return isFinite(parsed) ? Math.abs(parsed) : 0;
}

function normalizeKey(value) { return String(value || '').trim().toUpperCase().replace(/\s+/g, ' ').replace(/[^A-Z0-9 .:/_-]/g, ''); }
function normalizeStoredKey(value) { return String(value || '').trim().toUpperCase().replace(/\s+/g, ' '); }

function parseCsv(text) {
  var rows = [], row = [], value = '', quoted = false;
  for (var i = 0; i < text.length; i += 1) {
    var character = text[i], next = text[i + 1];
    if (character === '"') {
      if (quoted && next === '"') { value += '"'; i += 1; } else quoted = !quoted;
    } else if (character === ',' && !quoted) { row.push(value); value = ''; }
    else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && next === '\n') i += 1;
      row.push(value);
      if (row.some(function (cellValue) { return String(cellValue).trim(); })) rows.push(row);
      row = []; value = '';
    } else value += character;
  }
  row.push(value);
  if (row.some(function (cellValue) { return String(cellValue).trim(); })) rows.push(row);
  return rows;
}

function handleNativeAction_(payload) {
  switch (payload.action) {
    case 'admissionOptions':
      return admissionOptions_(payload.school);
    case 'nativeFeeOptions':
      return nativeFeeOptions_(payload.source);
    case 'createPaymentIntent':
      return createNativePaymentIntent_(payload);
    case 'bookRallyOrderQuote':
      return bookRallyOrderQuote_(payload.itemId, payload.quantity);
    case 'createBookRallyOrderPaymentIntent':
      return createBookRallyOrderPaymentIntent_(payload);
    case 'publicationsOrderQuote':
      return publicationsOrderQuote_(payload.itemId, payload.quantity, payload.source);
    case 'createPublicationsOrderPaymentIntent':
      return createPublicationsOrderPaymentIntent_(payload);
    case 'bookRallyCatalogue':
      return bookRallyCatalogue_();
    case 'submitAdmission':
      return submitAdmissionApplication_(payload);
    case 'submitWebsiteRequest':
      return submitWebsiteRequest_(payload);
    case 'studentFeeDashboard':
      return studentFeeDashboard_(payload);
    case 'createStudentFeePaymentIntent':
      return createStudentFeePaymentIntent_(payload);
    case 'submitStudentFeePayment':
      return submitStudentFeePayment_(payload);
    case 'uploadBankStatement':
      return uploadBankStatement_(payload);
    case 'adminState':
      return admissionAdminState_();
    case 'adminBootstrap':
      return bootstrapAdmissionAdmin_(payload);
    case 'adminLogin':
      return loginAdmissionAdmin_(payload);
    case 'adminSession':
      return { ok: true, user: admissionAdminForToken_(payload.token) };
    case 'adminLogout':
      return logoutAdmissionAdmin_(payload);
    case 'newsFeedList':
      return newsFeedList_();
    case 'newsFeedPublish':
      return newsFeedPublish_(payload);
    case 'createSchoolAdmin':
      return createSchoolAdmin_(payload);
    case 'chitrakalaFees':
      return chitrakalaFees_();
    case 'chitrakalaSubmitAdmission':
      return chitrakalaSubmitAdmission_(payload);
    case 'chitrakalaStudentDashboard':
      return chitrakalaStudentDashboard_(payload);
    case 'chitrakalaSubmitPayment':
      return chitrakalaSubmitPayment_(payload);
    case 'chitrakalaAdminRecords':
      return chitrakalaAdminRecords_(payload);
    case 'chitrakalaReview':
      return chitrakalaReview_(payload);
    case 'bookRallyRecords':
      return tradingRecords_(payload, BOOK_RALLY_CONFIG);
    case 'bookRallySaveBook':
      return tradingSaveBook_(payload, BOOK_RALLY_CONFIG);
    case 'bookRallyRecordEntry':
      return tradingRecordEntry_(payload, BOOK_RALLY_CONFIG);
    case 'bookRallyUpdateOrder':
      return tradingUpdateOrder_(payload, BOOK_RALLY_CONFIG);
    case 'publicationsRecords':
      return tradingRecords_(payload, PUBLICATIONS_CONFIG);
    case 'publicationsCatalogue':
      return publicationsCatalogue_();
    case 'submitPublicationPrintRequest':
      return submitPublicationPrintRequest_(payload);
    case 'publicationsReviewPrintRequest':
      return publicationsReviewPrintRequest_(payload);
    case 'publicationsSaveBook':
      return tradingSaveBook_(payload, PUBLICATIONS_CONFIG);
    case 'publicationsRecordEntry':
      return tradingRecordEntry_(payload, PUBLICATIONS_CONFIG);
    case 'publicationsUpdateOrder':
      return tradingUpdateOrder_(payload, PUBLICATIONS_CONFIG);
    case 'amarPatharCatalogue':
      return amarPatharCatalogue_();
    case 'amarPatharRecords':
      return tradingRecords_(payload, AMAR_PATHAR_CONFIG);
    case 'amarPatharSaveBook':
      return tradingSaveBook_(payload, AMAR_PATHAR_CONFIG);
    case 'amarPatharRecordEntry':
      return tradingRecordEntry_(payload, AMAR_PATHAR_CONFIG);
    case 'amarPatharUpdateOrder':
      return tradingUpdateOrder_(payload, AMAR_PATHAR_CONFIG);
    case 'computerCourses':
      return cashCourses_(COMPUTER_CASH_CONFIG);
    case 'computerSubmitAdmission':
      return cashSubmitAdmission_(payload, COMPUTER_CASH_CONFIG);
    case 'computerAdminRecords':
      return cashAdminRecords_(payload, COMPUTER_CASH_CONFIG);
    case 'computerReviewAdmission':
      return cashReviewAdmission_(payload, COMPUTER_CASH_CONFIG);
    case 'computerRecordPayment':
      return cashRecordPayment_(payload, COMPUTER_CASH_CONFIG);
    case 'sangeetCourses':
      return cashCourses_(SANGEET_CASH_CONFIG);
    case 'sangeetSubmitAdmission':
      return sangeetSubmitAdmission_(payload);
    case 'sangeetAdminRecords':
      return sangeetAdminRecords_(payload);
    case 'sangeetReviewAdmission':
      return sangeetReviewAdmission_(payload);
    case 'sangeetRecordPayment':
      return sangeetSubmitPayment_(payload);
    case 'sangeetFindStudent':
      return sangeetFindStudent_(payload);
    case 'sangeetReviewPayment':
      return sangeetReviewPayment_(payload);
    case 'sangeetSaveClass':
      return cashSaveClass_(payload, SANGEET_CASH_CONFIG);
    case 'kabyaCourses':
      return cashCourses_(KABYA_CASH_CONFIG);
    case 'kabyaSubmitAdmission':
      return cashSubmitAdmission_(payload, KABYA_CASH_CONFIG);
    case 'kabyaAdminRecords':
      return cashAdminRecords_(payload, KABYA_CASH_CONFIG);
    case 'kabyaReviewAdmission':
      return cashReviewAdmission_(payload, KABYA_CASH_CONFIG);
    case 'kabyaRecordPayment':
      return cashRecordPayment_(payload, KABYA_CASH_CONFIG);
    case 'kabyaSaveClass':
      return cashSaveClass_(payload, KABYA_CASH_CONFIG);
    case 'listApplications':
      return listAdmissionApplications_(payload);
    case 'listStatementUploads':
      return listStatementUploads_(payload);
    case 'listStatementErrors':
      return listStatementErrors_(payload);
    case 'listFeePayments':
      return listFeePayments_(payload);
    case 'listStudents':
      return listStudents_(payload);
    case 'updateStudentFeeExemptions':
      return updateStudentFeeExemptions_(payload);
    case 'applicationHistory':
      return admissionApplicationHistory_(payload);
    case 'feePaymentHistory':
      return feePaymentHistory_(payload);
    case 'updateApplication':
      return updateAdmissionApplication_(payload);
    case 'updateFeePayment':
      return updateFeePayment_(payload);
    case 'tmsSubmitTeacher':
      return tmsSubmitTeacher_(payload);
    case 'tmsTeacherRequests':
      return tmsTeacherRequests_(payload);
    case 'tmsCreateStudentAccount':
      return tmsCreateStudentAccount_(payload);
    case 'tmsReviewTeacher':
      return tmsReviewTeacher_(payload);
    case 'tmsAssignTeacher':
      return tmsAssignTeacher_(payload);
    case 'tmsClassSubjects':
      return tmsClassSubjects_(payload);
    case 'tmsSaveClassSubjects':
      return tmsSaveClassSubjects_(payload);
    case 'tmsRemoveTeacherAssignment':
      return tmsRemoveTeacherAssignment_(payload);
    case 'tmsSchoolAttendanceReport':
      return tmsSchoolAttendanceReport_(payload);
    case 'tmsLoginTeacher':
      return tmsLoginTeacher_(payload);
    case 'tmsTeacherContext':
      return tmsTeacherContext_(payload);
    case 'tmsStudentsForClass':
      return tmsStudentsForClass_(payload);
    case 'tmsSaveAttendance':
      return tmsSaveAttendance_(payload);
    case 'tmsAttendanceHistory':
      return tmsAttendanceHistory_(payload);
    case 'tmsLoginStudent':
      return tmsLoginStudent_(payload);
    case 'tmsStudentContext':
      return tmsStudentContext_(payload);
    default:
      throw new Error('Unsupported request.');
  }
}

var TMS_TEACHER_HEADERS = ['Teacher ID', 'School ID', 'Name', 'Phone', 'Email', 'Qualifications', 'Subjects', 'Temp Password Hash', 'Password Salt', 'Status', 'Submitted At', 'Reviewed At', 'Reviewed By'];
var TMS_ASSIGNMENT_HEADERS = ['Assignment ID', 'Teacher ID', 'School ID', 'Subject', 'Class', 'Section', 'Weekly Periods', 'Updated At', 'Updated By', 'Weekday', 'Period ID', 'Period Time', 'Class ID', 'Section ID', 'Subject ID'];
var TMS_CLASS_SUBJECT_HEADERS = ['School ID', 'Class', 'Subject', 'Updated At', 'Updated By'];
var TMS_ATTENDANCE_HEADERS = ['Submission ID', 'Teacher ID', 'School ID', 'Class', 'Section', 'Subject', 'Attendance Date', 'Student ID', 'Student Name', 'Roll Number', 'Status', 'Submitted At'];
var TMS_STUDENT_HEADERS = ['User ID', 'Student ID', 'School ID', 'Name', 'Class', 'Section', 'Password Hash', 'Password Salt', 'Status', 'Created At', 'Created By'];

function listStudents_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var requestedSchool = String(payload.school || '').trim().toLowerCase();
  var schools = admin.role === 'superadmin' && !requestedSchool ? Object.keys(STUDENT_ROSTER_SOURCES) : [admin.role === 'superadmin' ? requestedSchool : admin.school];
  schools = schools.filter(function (school) { return STUDENT_ROSTER_SOURCES[school]; });
  if (!schools.length) throw new Error('Choose an authorised school.');
  if (admin.role !== 'superadmin' && schools[0] !== admin.school) throw new Error('You can only view your authorised school.');
  var verifiedSheet = getVerifiedStudentSheet_();
  var verified = verifiedSheet.getLastRow() > 1 ? verifiedSheet.getRange(2, 1, verifiedSheet.getLastRow() - 1, VERIFIED_STUDENT_HEADERS.length).getDisplayValues() : [];
  var prayas = prayasStudentMap_();
  var students = [], warnings = [];
  schools.forEach(function (schoolKey) {
    var source = STUDENT_ROSTER_SOURCES[schoolKey];
    try {
      var response = UrlFetchApp.fetch(source, { muteHttpExceptions: true });
      if (response.getResponseCode() >= 400) throw new Error('HTTP ' + response.getResponseCode());
      var rows = parseCsv(response.getContentText()), headers = (rows.shift() || []).map(normalizeHeader);
      var classIndex = findColumn(headers, ['CLASS', 'ADMISSIONCLASS']), sectionIndex = findColumn(headers, ['SECTION']), nameIndex = findColumn(headers, ['STUDENTFULLNAME', 'NAME', 'STUDENTNAME']), fatherIndex = findColumn(headers, ['FATHERNAME', 'FATHERSNAME']), dobIndex = findColumn(headers, ['DATEOFBIRTH', 'DOB']), rollIndex = findColumn(headers, ['ROLLNUMBER', 'ROLLNO', 'ROLL']), idIndex = findColumn(headers, ['STUDENTID', 'ID']);
      rows.forEach(function (row) {
        var name = cell(row, nameIndex); if (!name) return;
        var studentId = cell(row, idIndex), fatherName = cell(row, fatherIndex), dateOfBirth = cell(row, dobIndex);
        var match = verified.find(function (item) { return (studentId && String(item[0]) === studentId) || (!studentId && String(item[2]) === schoolKey && normalizeKey(item[4]) === normalizeKey(name) && normalizeKey(item[5]) === normalizeKey(fatherName) && normalizeKey(item[7]) === normalizeKey(dateOfBirth)); });
        var resolvedStudentId = studentId || (match ? match[0] : ''), approval = prayas[resolvedStudentId] || {};
        students.push({ studentKey: studentId || schoolKey + '::' + name + '::' + dateOfBirth, studentId: resolvedStudentId, schoolKey: schoolKey, schoolName: source.name, name: name, fatherName: fatherName, dateOfBirth: dateOfBirth, className: cell(row, classIndex) || (match ? match[11] : ''), section: cell(row, sectionIndex), rollNumber: cell(row, rollIndex) || (match ? match[1] : ''), source: match ? 'verified' : 'roster', isPrayasStudent: Boolean(approval.monthlyFeeExempt || approval.admissionFeeExempt), monthlyFeeExempt: Boolean(approval.monthlyFeeExempt), admissionFeeExempt: Boolean(approval.admissionFeeExempt) });
      });
    } catch (error) { warnings.push(source.name + ': ' + error.message); }
  });
  return { ok: true, students: students, warnings: warnings };
}

function tmsSheet_(name, headers) {
  if (name === 'ASSIGNMENTS') return tmsAssignmentSheet_(headers);
  return getOrCreateConfiguredSheet_('TMS ' + name, headers);
}

function tmsAssignmentSheet_(headers) {
  var spreadsheet = getAdmissionSpreadsheet_();
  var sheet = spreadsheet.getSheetByName('TMS ASSIGNMENTS');
  if (!sheet) return getOrCreateConfiguredSheet_('TMS ASSIGNMENTS', headers, spreadsheet);

  // Migrate the original assignment sheet in place so existing records are preserved.
  var legacyHeaders = headers.slice(0, 9);
  var columnCount = Math.max(sheet.getLastColumn(), legacyHeaders.length);
  var actualHeaders = sheet.getRange(1, 1, 1, columnCount).getDisplayValues()[0];
  var isLegacyAssignmentSheet = legacyHeaders.every(function(header, index) {
    return String(actualHeaders[index] || '').trim() === header;
  });

  if (isLegacyAssignmentSheet && headers.length > legacyHeaders.length) {
    sheet.getRange(1, legacyHeaders.length + 1, 1, headers.length - legacyHeaders.length)
      .setValues([headers.slice(legacyHeaders.length)]);
    return sheet;
  }

  return getOrCreateConfiguredSheet_('TMS ASSIGNMENTS', headers, spreadsheet);
}
function tmsAdmin_(payload, roles) {
  var actor = admissionAdminForToken_(payload.token);
  if (roles.indexOf(actor.role) < 0) throw new Error('You are not authorised for this TMS action.');
  return actor;
}
function tmsId_(prefix) { return prefix + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16).toUpperCase(); }
function tmsValue_(value, label, max) { return requiredText_(value, label, max || 160); }
function tmsRows_(sheet) { return sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues(); }
function tmsRecord_(headers, row) { var out = {}; headers.forEach(function(h, i) { out[h] = row[i] === undefined ? '' : row[i]; }); return out; }
function tmsAllowedSchool_(actor, school) { return actor.role === 'superadmin' || String(actor.school) === String(school); }

function tmsSubmitTeacher_(payload) {
  var actor = tmsAdmin_(payload, ['school-admin']);
  var school = actor.school;
  var name = tmsValue_(payload.name, 'Teacher name', 120), email = tmsValue_(payload.email, 'Email', 160).toLowerCase();
  var password = tmsValue_(payload.password, 'Temporary password', 128);
  if (password.length < 8) throw new Error('Temporary password must be at least 8 characters.');
  var sheet = tmsSheet_('TEACHERS', TMS_TEACHER_HEADERS), rows = tmsRows_(sheet);
  if (rows.some(function(r) { return String(r[4]).toLowerCase() === email && String(r[9]) !== 'REJECTED'; })) throw new Error('A teacher with this email is already registered.');
  var salt = Utilities.getUuid(), id = tmsId_('TCH');
  sheet.appendRow([id, school, name, tmsValue_(payload.phone, 'Phone', 40), email, tmsValue_(payload.qualifications, 'Qualifications', 240), tmsValue_(payload.subjects, 'Subjects', 240), admissionPasswordHash_(password, salt), salt, 'PENDING', getTimestamp(), '', '']);
  return { ok: true, teacherId: id, status: 'PENDING' };
}

function tmsTeacherRequests_(payload) {
  var actor = tmsAdmin_(payload, ['superadmin', 'school-admin']);
  var teachers = tmsRows_(tmsSheet_('TEACHERS', TMS_TEACHER_HEADERS)).map(function(r) { return tmsRecord_(TMS_TEACHER_HEADERS, r); });
  if (actor.role !== 'superadmin') teachers = teachers.filter(function(t) { return String(t['School ID']) === String(actor.school); });
  var assignments = tmsRows_(tmsSheet_('ASSIGNMENTS', TMS_ASSIGNMENT_HEADERS)).map(function(r) { return tmsRecord_(TMS_ASSIGNMENT_HEADERS, r); });
  teachers.forEach(function(t) { t.assignments = assignments.filter(function(a) { return String(a['Teacher ID']) === String(t['Teacher ID']); }); delete t['Temp Password Hash']; delete t['Password Salt']; });
  return { ok: true, teachers: teachers };
}

function tmsCreateStudentAccount_(payload) {
  var actor = tmsAdmin_(payload, ['school-admin']);
  var userId = tmsValue_(payload.userId, 'Student User ID', 80).toUpperCase();
  var studentId = tmsValue_(payload.studentId, 'Student ID', 80);
  var name = tmsValue_(payload.name, 'Student name', 160);
  var className = tmsValue_(payload.className, 'Class', 80);
  var section = tmsValue_(payload.section, 'Section', 40);
  var password = tmsValue_(payload.password, 'Password', 128);
  if (password.length < 8) throw new Error('Student password must be at least 8 characters.');
  var sheet = tmsSheet_('STUDENT ACCOUNTS', TMS_STUDENT_HEADERS), rows = tmsRows_(sheet);
  if (rows.some(function (row) { return String(row[0]).toUpperCase() === userId; })) throw new Error('This Student User ID already exists.');
  var salt = Utilities.getUuid();
  sheet.appendRow([userId, studentId, actor.school, name, className, section, admissionPasswordHash_(password, salt), salt, 'ACTIVE', getTimestamp(), actor.username]);
  return { ok: true, userId: userId, studentId: studentId };
}

function tmsClassSubjects_(payload) {
  var actor = tmsAdmin_(payload, ['superadmin', 'school-admin']);
  var school = actor.role === 'superadmin' ? String(payload.school || '').trim() : String(actor.school);
  if (!school) throw new Error('Choose an authorised school.');
  var rows = tmsRows_(tmsSheet_('CLASS SUBJECTS', TMS_CLASS_SUBJECT_HEADERS)).filter(function (row) { return String(row[0]) === school; });
  var grouped = {};
  rows.forEach(function (row) {
    var className = String(row[1] || '').trim(), subject = String(row[2] || '').trim();
    if (!className || !subject) return;
    if (!grouped[className]) grouped[className] = [];
    if (grouped[className].indexOf(subject) < 0) grouped[className].push(subject);
  });
  return { ok: true, school: school, classes: Object.keys(grouped).sort().map(function (className) { return { className: className, subjects: grouped[className] }; }) };
}

function tmsSaveClassSubjects_(payload) {
  var actor = tmsAdmin_(payload, ['school-admin']);
  var className = tmsValue_(payload.className, 'Class', 80);
  var rawSubjects = Array.isArray(payload.subjects) ? payload.subjects.join('\n') : String(payload.subjects || '');
  var subjects = rawSubjects.split(/[\n,;]+/).map(function (subject) { return subject.trim(); }).filter(Boolean).filter(function (subject, index, list) { return list.indexOf(subject) === index; });
  if (!subjects.length) throw new Error('Add at least one subject for this class.');
  if (subjects.length > 40) throw new Error('A class can have at most 40 subjects.');
  var sheet = tmsSheet_('CLASS SUBJECTS', TMS_CLASS_SUBJECT_HEADERS), rows = tmsRows_(sheet);
  for (var index = rows.length - 1; index >= 0; index -= 1) {
    if (String(rows[index][0]) === String(actor.school) && String(rows[index][1]).trim().toLowerCase() === className.toLowerCase()) sheet.deleteRow(index + 2);
  }
  appendRows(sheet, subjects.map(function (subject) { return [actor.school, className, tmsValue_(subject, 'Subject', 100), getTimestamp(), actor.username]; }));
  return { ok: true, school: actor.school, className: className, subjects: subjects };
}

function tmsReviewTeacher_(payload) {
  var actor = tmsAdmin_(payload, ['superadmin']);
  var decision = String(payload.decision || '').toUpperCase(); if (['APPROVED', 'REJECTED'].indexOf(decision) < 0) throw new Error('Choose approve or reject.');
  var sheet = tmsSheet_('TEACHERS', TMS_TEACHER_HEADERS), rowNo = findCellRow_(sheet, 1, payload.teacherId); if (!rowNo) throw new Error('Teacher request not found.');
  var teacherRow = sheet.getRange(rowNo, 1, 1, TMS_TEACHER_HEADERS.length).getValues()[0];
  sheet.getRange(rowNo, 10, 1, 4).setValues([[decision, teacherRow[10], getTimestamp(), actor.username]]);
  return { ok: true, teacherId: payload.teacherId, status: decision };
}

function tmsAssignTeacher_(payload) {
  var actor = tmsAdmin_(payload, ['school-admin']);
  var teachers = tmsRows_(tmsSheet_('TEACHERS', TMS_TEACHER_HEADERS));
  var teacher = teachers.find(function(r) { return String(r[0]) === String(payload.teacherId); });
  if (!teacher || String(teacher[1]) !== String(actor.school) || String(teacher[9]) !== 'APPROVED') throw new Error('Only approved teachers from your school can be assigned.');
  var subject = tmsValue_(payload.subject, 'Subject', 100), className = tmsValue_(payload.className, 'Class', 80), section = tmsValue_(payload.section, 'Section', 40), periods = Number(payload.weeklyPeriods), weekday = String(payload.weekday || 'Monday').trim(), periodId = String(payload.periodId || 'P1').trim();
  if (['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(weekday) < 0) throw new Error('Choose a weekday from Monday to Saturday.');
  if (!/^P[1-9][0-9]*$/.test(periodId)) throw new Error('Choose a valid period.');
  if (!Number.isInteger(periods) || periods < 1 || periods > 50) throw new Error('Weekly periods must be between 1 and 50.');
  var sheet = tmsSheet_('ASSIGNMENTS', TMS_ASSIGNMENT_HEADERS), id = tmsId_('ASN');
  var rows = tmsRows_(sheet), conflict = rows.some(function(r) { return String(r[2]) === String(actor.school) && String(r[9]) === weekday && String(r[10]) === periodId && String(r[4]) === className && String(r[5]) === section && String(r[0]) !== String(payload.assignmentId || ''); });
  if (conflict) throw new Error('This class and section already has an assignment for that weekday and period.');
  var teacherConflict = rows.some(function(r) { return String(r[2]) === String(actor.school) && String(r[9]) === weekday && String(r[10]) === periodId && String(r[1]) === String(payload.teacherId) && String(r[0]) !== String(payload.assignmentId || ''); });
  if (teacherConflict) throw new Error('This teacher already has an assignment in that period on the selected weekday.');
  var values = [payload.assignmentId || id, payload.teacherId, actor.school, subject, className, section, periods, getTimestamp(), actor.username, weekday, periodId, String(payload.periodTime || '').trim(), String(payload.classId || className), String(payload.sectionId || section), String(payload.subjectId || subject)];
  if (payload.assignmentId) { var rowNo = findCellRow_(sheet, 1, payload.assignmentId); if (!rowNo) throw new Error('Assignment not found.'); sheet.getRange(rowNo, 1, 1, TMS_ASSIGNMENT_HEADERS.length).setValues([values]); } else sheet.appendRow(values);
  return { ok: true, assignmentId: payload.assignmentId || id };
}

function tmsRemoveTeacherAssignment_(payload) {
  var actor = tmsAdmin_(payload, ['school-admin']);
  var sheet = tmsSheet_('ASSIGNMENTS', TMS_ASSIGNMENT_HEADERS), rowNo = findCellRow_(sheet, 1, payload.assignmentId);
  if (!rowNo) throw new Error('Assignment not found.');
  if (String(sheet.getRange(rowNo, 3).getValue()) !== String(actor.school)) throw new Error('You can only remove assignments for your school.');
  sheet.deleteRow(rowNo); return { ok: true, assignmentId: payload.assignmentId };
}

function tmsLoginTeacher_(payload) {
  var email = String(payload.email || '').trim().toLowerCase(), password = String(payload.password || '');
  var rows = tmsRows_(tmsSheet_('TEACHERS', TMS_TEACHER_HEADERS)), teacher = rows.find(function(r) { return String(r[4]).toLowerCase() === email; });
  if (!teacher || String(teacher[9]) !== 'APPROVED' || !secureStringEquals_(admissionPasswordHash_(password, teacher[8]), teacher[7])) throw new Error('Invalid credentials or teacher approval is still pending.');
  var safe = { teacherId: teacher[0], schoolId: teacher[1], name: teacher[2], email: teacher[4] }, token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('tms-teacher-session:' + token, JSON.stringify(safe), ADMISSIONS_SESSION_TTL_SECONDS);
  return { ok: true, token: token, teacher: safe };
}

function tmsTeacherContext_(payload) {
  var raw = CacheService.getScriptCache().get('tms-teacher-session:' + payload.teacherToken); if (!raw) throw new Error('Teacher session expired. Sign in again.');
  var teacher = JSON.parse(raw), assignments = tmsRows_(tmsSheet_('ASSIGNMENTS', TMS_ASSIGNMENT_HEADERS)).filter(function(r) { return String(r[1]) === String(teacher.teacherId) && String(r[2]) === String(teacher.schoolId); }).map(function(r) { return tmsRecord_(TMS_ASSIGNMENT_HEADERS, r); });
  return { ok: true, teacher: teacher, assignments: assignments };
}

function tmsTeacherFromToken_(token) { var raw = CacheService.getScriptCache().get('tms-teacher-session:' + token); if (!raw) throw new Error('Teacher session expired. Sign in again.'); return JSON.parse(raw); }
function tmsStudentsForClass_(payload) {
  var teacher = tmsTeacherFromToken_(payload.teacherToken), assignments = tmsRows_(tmsSheet_('ASSIGNMENTS', TMS_ASSIGNMENT_HEADERS));
  var allowed = assignments.some(function(r) { return String(r[1]) === String(teacher.teacherId) && String(r[2]) === String(teacher.schoolId) && String(r[4]) === String(payload.className) && String(r[5]) === String(payload.section) && String(r[3]) === String(payload.subject); });
  if (!allowed) throw new Error('This class, section, and subject are not assigned to you.');
  var source = STUDENT_ROSTER_SOURCES[teacher.schoolId]; if (!source) return { ok: true, students: [] };
  var response = UrlFetchApp.fetch(source, { muteHttpExceptions: true }); if (response.getResponseCode() >= 400) throw new Error('Student register is unavailable.');
  var rows = parseCsv(response.getContentText()), headers = rows.shift() || [], find = function(names) { return headers.findIndex(function(h) { return names.indexOf(normalizeKey(h)) >= 0; }); };
  var classIndex = find(['CLASS', 'ADMISSION CLASS']), sectionIndex = find(['SECTION']), nameIndex = find(['STUDENT FULL NAME', 'NAME', 'STUDENT NAME']), rollIndex = find(['ROLL NUMBER', 'ROLL']), idIndex = find(['STUDENT ID', 'ID']);
  return { ok: true, students: rows.map(function(r) { return { studentId: cell(r, idIndex), name: cell(r, nameIndex), rollNumber: cell(r, rollIndex), className: cell(r, classIndex), section: cell(r, sectionIndex) }; }).filter(function(s) { return s.name && (!s.className || s.className === String(payload.className)) && (!s.section || s.section === String(payload.section)); }) };
}

function tmsSaveAttendance_(payload) {
  var teacher = tmsTeacherFromToken_(payload.teacherToken), students = payload.students || [], date = tmsValue_(payload.date, 'Attendance date', 20), subject = tmsValue_(payload.subject, 'Subject', 100), className = tmsValue_(payload.className, 'Class', 80), section = tmsValue_(payload.section, 'Section', 40);
  if (!students.length) throw new Error('Select at least one student.');
  var assignmentRows = tmsRows_(tmsSheet_('ASSIGNMENTS', TMS_ASSIGNMENT_HEADERS));
  if (!assignmentRows.some(function(r) { return String(r[1]) === String(teacher.teacherId) && String(r[2]) === String(teacher.schoolId) && String(r[3]) === subject && String(r[4]) === className && String(r[5]) === section; })) throw new Error('This class is not assigned to you.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sheet = tmsSheet_('ATTENDANCE', TMS_ATTENDANCE_HEADERS), existing = tmsRows_(sheet);
    if (existing.some(function(r) { return String(r[2]) === String(teacher.schoolId) && String(r[3]) === className && String(r[4]) === section && String(r[5]) === subject && String(r[6]) === date; })) throw new Error('Attendance has already been submitted for this class, section, subject, and date.');
    var submission = tmsId_('ATT'), rows = students.map(function(s) { var status = String(s.status || '').toUpperCase(); if (['PRESENT', 'ABSENT'].indexOf(status) < 0) throw new Error('Each student must be marked Present or Absent.'); return [submission, teacher.teacherId, teacher.schoolId, className, section, subject, date, s.studentId || '', tmsValue_(s.name, 'Student name', 160), s.rollNumber || '', status, getTimestamp()]; });
    appendRows(sheet, rows); return { ok: true, submissionId: submission, count: rows.length };
  } finally { lock.releaseLock(); }
}

function tmsAttendanceHistory_(payload) { var teacher = tmsTeacherFromToken_(payload.teacherToken); return { ok: true, records: tmsRows_(tmsSheet_('ATTENDANCE', TMS_ATTENDANCE_HEADERS)).filter(function(r) { return String(r[1]) === String(teacher.teacherId) && String(r[2]) === String(teacher.schoolId); }).map(function(r) { return tmsRecord_(TMS_ATTENDANCE_HEADERS, r); }) }; }
function tmsLoginStudent_(payload) {
  var userId = tmsValue_(payload.userId, 'Student User ID', 80).toUpperCase(), password = tmsValue_(payload.password, 'Password', 128);
  var rows = tmsRows_(tmsSheet_('STUDENT ACCOUNTS', TMS_STUDENT_HEADERS)), row = rows.find(function (item) { return String(item[0]).toUpperCase() === userId; });
  if (!row || String(row[8]).toUpperCase() !== 'ACTIVE' || !secureStringEquals_(admissionPasswordHash_(password, row[7]), row[6])) throw new Error('Invalid student credentials or account is inactive.');
  var safe = { userId: row[0], studentId: row[1], schoolId: row[2], name: row[3], className: row[4], section: row[5] }, token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('tms-student-session:' + token, JSON.stringify(safe), ADMISSIONS_SESSION_TTL_SECONDS);
  return { ok: true, token: token, student: safe };
}
function tmsStudentContext_(payload) {
  var raw = CacheService.getScriptCache().get('tms-student-session:' + payload.studentToken); if (!raw) throw new Error('Student session expired. Sign in again.');
  var student = JSON.parse(raw), records = tmsRows_(tmsSheet_('ATTENDANCE', TMS_ATTENDANCE_HEADERS)).filter(function (row) { return String(row[2]) === String(student.schoolId) && String(row[7]) === String(student.studentId); });
  return { ok: true, student: student, attendance: { total: records.length, present: records.filter(function (row) { return String(row[10]).toUpperCase() === 'PRESENT'; }).length, absent: records.filter(function (row) { return String(row[10]).toUpperCase() === 'ABSENT'; }).length } };
}
function tmsSchoolAttendanceReport_(payload) { var actor = tmsAdmin_(payload, ['superadmin', 'school-admin']), rows = tmsRows_(tmsSheet_('ATTENDANCE', TMS_ATTENDANCE_HEADERS)); if (actor.role !== 'superadmin') rows = rows.filter(function(r) { return String(r[2]) === String(actor.school); }); return { ok: true, records: rows.map(function(r) { return tmsRecord_(TMS_ATTENDANCE_HEADERS, r); }) }; }

function getAdmissionSpreadsheet_() {
  var id = PropertiesService.getScriptProperties().getProperty(ADMISSIONS_SPREADSHEET_PROPERTY);
  if (!id || !/^[A-Za-z0-9_-]{20,}$/.test(id)) {
    throw new Error('Admissions storage is not configured in Apps Script properties.');
  }
  return SpreadsheetApp.openById(id);
}

function getOrCreateConfiguredSheet_(name, headers, spreadsheet) {
  spreadsheet = spreadsheet || getAdmissionSpreadsheet_();
  var sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    return sheet;
  }
  var actual = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
  if (headers.some(function (header, index) { return String(actual[index] || '').trim() !== header; })) {
    throw new Error('The ' + name + ' tab exists with unexpected columns. Rename it or correct its header row before submitting.');
  }
  return sheet;
}

function newsFeedSheet_() {
  var spreadsheet = getAdmissionSpreadsheet_();
  var sheet = spreadsheet.getSheetByName(NEWS_SHEET_NAME);
  var legacySheet = spreadsheet.getSheetByName(LEGACY_NEWS_SHEET_NAME);
  var isLegacySheet = false;
  if (sheet && legacySheet) {
    throw new Error('Both NEWS and NEWS FEED tabs exist. Merge the news rows into NEWS and remove the duplicate tab.');
  }
  if (!sheet && legacySheet) {
    sheet = legacySheet;
    isLegacySheet = true;
  }
  if (!sheet) sheet = spreadsheet.insertSheet(NEWS_SHEET_NAME);

  var lastRow = sheet.getLastRow();
  if (lastRow === 0) {
    sheet.getRange(1, 1, 1, NEWS_FEED_HEADERS.length).setValues([NEWS_FEED_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, NEWS_FEED_HEADERS.length).setFontWeight('bold');
    if (isLegacySheet) sheet.setName(NEWS_SHEET_NAME);
    return sheet;
  }

  var lastColumn = sheet.getLastColumn();
  if (lastColumn > NEWS_FEED_HEADERS.length) {
    throw new Error('The NEWS tab has unexpected columns beyond the supported news schema.');
  }
  var headers = sheet.getRange(1, 1, 1, NEWS_FEED_HEADERS.length).getDisplayValues()[0].map(function (value) {
    return String(value || '').trim();
  });
  if (NEWS_FEED_HEADERS.every(function (header, index) { return headers[index] === header; })) {
    if (isLegacySheet) sheet.setName(NEWS_SHEET_NAME);
    return sheet;
  }

  var previousNewsHeadersMatch = NEWS_PREVIOUS_FEED_HEADERS.every(function (header, index) {
    return headers[index] === header;
  });
  var extensionHeadersMatch = lastColumn >= NEWS_PREVIOUS_FEED_HEADERS.length &&
    lastColumn <= NEWS_FEED_HEADERS.length &&
    NEWS_FEED_HEADERS.slice(NEWS_PREVIOUS_FEED_HEADERS.length, lastColumn).every(function (header, index) {
      return headers[NEWS_PREVIOUS_FEED_HEADERS.length + index] === header;
    });
  if (previousNewsHeadersMatch && extensionHeadersMatch) {
    if (lastColumn < NEWS_FEED_HEADERS.length) {
      sheet.getRange(1, lastColumn + 1, 1, NEWS_FEED_HEADERS.length - lastColumn)
        .setValues([NEWS_FEED_HEADERS.slice(lastColumn)]);
    }
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, NEWS_FEED_HEADERS.length).setFontWeight('bold');
    if (isLegacySheet) sheet.setName(NEWS_SHEET_NAME);
    return sheet;
  }

  var legacyHeadersMatch = LEGACY_NEWS_FEED_HEADERS.every(function (header, index) {
    return headers[index] === header;
  });
  if (!legacyHeadersMatch || lastColumn > LEGACY_NEWS_FEED_HEADERS.length) {
    throw new Error('The NEWS tab has unexpected columns. Correct its header row before using the news feed.');
  }

  var legacyRows = lastRow < 2 ? [] : sheet.getRange(2, 1, lastRow - 1, LEGACY_NEWS_FEED_HEADERS.length).getDisplayValues();
  var migratedRows = [NEWS_FEED_HEADERS];
  legacyRows.forEach(function (row) {
    var videoId = String(row[7] || '').trim();
    var imageUrl = String(row[4] || '').trim();
    var mediaType = videoId ? 'YOUTUBE' : imageUrl ? 'IMAGE' : 'TEXT';
    migratedRows.push([
      row[0],
      row[2],
      row[3],
      row[3],
      mediaType,
      imageUrl,
      videoId ? 'https://www.youtube.com/watch?v=' + videoId : '',
      '',
      '',
      row[6],
      row[1],
      '',
      'PUBLISHED',
      '0',
      'FALSE',
      '',
      ''
    ]);
  });
  sheet.getRange(1, 1, migratedRows.length, NEWS_FEED_HEADERS.length).setValues(migratedRows);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, NEWS_FEED_HEADERS.length).setFontWeight('bold');
  if (isLegacySheet) sheet.setName(NEWS_SHEET_NAME);
  return sheet;
}

function newsFeedList_() {
  var sheet = newsFeedSheet_();
  var lastRow = sheet.getLastRow();
  var rows = lastRow < 2 ? [] : sheet.getRange(2, 1, lastRow - 1, NEWS_FEED_HEADERS.length).getDisplayValues();
  var news = rows.map(newsFeedRecord_).filter(function (item) {
    return item.status === 'PUBLISHED';
  });
  news.sort(function (left, right) {
    if (left.featured !== right.featured) return left.featured ? -1 : 1;
    if (left.displayOrder !== right.displayOrder) return left.displayOrder - right.displayOrder;
    return String(right.publishedDate).localeCompare(String(left.publishedDate));
  });
  return {
    ok: true,
    news: news.slice(0, 30),
    schools: Object.keys(SCHOOL_FEE_SOURCES).map(function (schoolId) {
      return { id: schoolId, name: SCHOOL_FEE_SOURCES[schoolId].name };
    })
  };
}

function newsFeedPublish_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  if (admin.role !== 'superadmin' && admin.role !== 'school-admin') {
    throw new Error('Only Super Admins and school admins can publish news.');
  }
  var schoolId = '';
  var schoolName = '';
  if (admin.role === 'school-admin') {
    schoolId = String(admin.school || '').trim().toLowerCase();
    var schoolSource = newsSchoolForId_(schoolId);
    if (!schoolSource) throw new Error('Your school news access is not configured.');
    schoolName = schoolSource.name;
  }

  var submissionId = requiredText_(payload.submissionId, 'Submission ID', 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) {
    throw new Error('The news submission could not be identified. Please try again.');
  }
  var headline = requiredText_(payload.headline || payload.title, 'News headline', 160);
  var fullDescription = requiredText_(payload.description || payload.fullDescription || payload.story, 'News description', 10000);
  var shortDescription = newsOptionalText_(payload.shortDescription, 'Short description', 240) || newsShortDescription_(fullDescription);
  var category = newsOptionalText_(payload.category || payload.topic, 'Topic or category', 120);
  var status = String(payload.status || 'PUBLISHED').trim().toUpperCase();
  if (status !== 'PUBLISHED' && status !== 'DRAFT') throw new Error('Choose PUBLISHED or DRAFT for the news status.');
  var imageUrl = newsImageUrl_(payload.imageUrl);
  var youtubeUrl = newsYoutubeUrl_(payload.youtubeUrl);
  var imageBase64 = String(payload.imageBase64 || '').trim();
  var imageType = String(payload.imageType || '').trim().toLowerCase();
  var hasImageUpload = Boolean(imageBase64 || imageType);
  var mediaType = String(payload.mediaType || '').trim().toUpperCase();
  var hasExplicitMediaType = Boolean(mediaType);
  if (mediaType && ['IMAGE', 'YOUTUBE', 'TEXT'].indexOf(mediaType) < 0) {
    throw new Error('Choose IMAGE, YOUTUBE, or TEXT as the media type.');
  }
  if (hasImageUpload && imageUrl) throw new Error('Choose either an image URL or an uploaded image, not both.');
  if (!mediaType) mediaType = youtubeUrl ? 'YOUTUBE' : (imageUrl || hasImageUpload) ? 'IMAGE' : 'TEXT';
  if (mediaType === 'IMAGE' && !imageUrl && !hasImageUpload) throw new Error('An image URL is required for IMAGE news.');
  if (mediaType === 'YOUTUBE' && !youtubeUrl) throw new Error('A YouTube URL is required for YOUTUBE news.');
  if (mediaType === 'TEXT' && (imageUrl || youtubeUrl || hasImageUpload)) throw new Error('TEXT news cannot include an image or YouTube URL.');
  if (hasExplicitMediaType &&
      ((mediaType === 'IMAGE' && youtubeUrl) || (mediaType === 'YOUTUBE' && (imageUrl || hasImageUpload)))) {
    throw new Error('The selected media type must match the media URL you provide.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = newsFeedSheet_();
    var existingRow = findCellRow_(sheet, 1, submissionId);
    if (existingRow) {
      var existing = sheet.getRange(existingRow, 1, 1, NEWS_FEED_HEADERS.length).getDisplayValues()[0];
      return {
        ok: true,
        duplicate: true,
        news: newsFeedRecord_(existing)
      };
    }

    if (hasImageUpload) {
      var uploadedImage = saveNewsImage_(imageBase64, imageType);
      imageUrl = newsImageUrl_(uploadedImage.url);
    }
    var publishedAt = getTimestamp();
    var row = [
      submissionId,
      safeSheetText_(headline),
      safeSheetText_(shortDescription),
      safeSheetText_(fullDescription),
      mediaType,
      imageUrl,
      youtubeUrl,
      safeSheetText_(category),
      safeSheetText_(category),
      safeSheetText_(admin.username),
      publishedAt,
      newsExternalUrl_(payload.externalLink),
      status,
      '0',
      'FALSE',
      schoolId,
      schoolName
    ];
    sheet.appendRow(row);
    return {
      ok: true,
      news: newsFeedRecord_(row)
    };
  } finally {
    lock.releaseLock();
  }
}

function newsFeedRecord_(row) {
  var mediaType = String(row[4] || 'TEXT').trim().toUpperCase();
  var mediaError = '';
  if (['IMAGE', 'YOUTUBE', 'TEXT'].indexOf(mediaType) < 0) {
    mediaError = 'This news item has an unsupported media type.';
    mediaType = 'TEXT';
  }
  var imageUrl = '';
  if (row[5]) {
    try {
      imageUrl = newsImageUrl_(row[5]);
    } catch (error) {
      if (mediaType === 'IMAGE') mediaError = 'The image URL is invalid or must use HTTPS.';
    }
  } else if (mediaType === 'IMAGE') {
    mediaError = 'An image URL is missing from this news item.';
  }
  var youtubeUrl = '';
  var youtubeVideoId = '';
  if (row[6]) {
    try {
      youtubeVideoId = newsYoutubeVideoId_(row[6]);
      youtubeUrl = 'https://www.youtube.com/watch?v=' + youtubeVideoId;
    } catch (error) {
      if (mediaType === 'YOUTUBE') mediaError = 'The YouTube URL is invalid or unsupported.';
    }
  } else if (mediaType === 'YOUTUBE') {
    mediaError = 'A YouTube URL is missing from this news item.';
  }
  var externalLink = '';
  if (row[11]) {
    try {
      externalLink = newsExternalUrl_(row[11]);
    } catch (error) {
      mediaError = mediaError || 'The external link is invalid or must use HTTPS.';
    }
  }
  var displayOrder = Number(row[13]);
  var schoolId = String(row[15] || '').trim().toLowerCase();
  var schoolSource = newsSchoolForId_(schoolId);
  var schoolName = String(row[16] || '').trim() ||
    (schoolSource ? schoolSource.name : '');
  return {
    id: String(row[0] || ''),
    headline: String(row[1] || ''),
    shortDescription: String(row[2] || ''),
    fullDescription: String(row[3] || row[2] || ''),
    mediaType: mediaType,
    imageUrl: imageUrl,
    youtubeUrl: youtubeUrl,
    youtubeVideoId: youtubeVideoId,
    category: String(row[7] || ''),
    topic: String(row[8] || ''),
    author: String(row[9] || ''),
    publishedDate: String(row[10] || ''),
    externalLink: externalLink,
    status: String(row[12] || '').trim().toUpperCase(),
    displayOrder: isFinite(displayOrder) ? displayOrder : 0,
    featured: String(row[14] || '').trim().toUpperCase() === 'TRUE',
    schoolId: schoolId,
    schoolName: schoolName,
    mediaError: mediaError
  };
}

function newsSchoolForId_(schoolId) {
  return Object.prototype.hasOwnProperty.call(SCHOOL_FEE_SOURCES, schoolId)
    ? SCHOOL_FEE_SOURCES[schoolId]
    : null;
}

function newsShortDescription_(description) {
  var text = String(description || '').trim();
  if (text.length <= 180) return text;
  return text.slice(0, 177).replace(/\s+$/, '') + '...';
}

function newsOptionalText_(value, label, maxLength) {
  return safeSheetText_(optionalText_(value, label, maxLength));
}

function newsImageUrl_(value) {
  var raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.length > 2048) throw new Error('The image URL must be 2048 characters or fewer.');
  var parts = raw.match(/^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i);
  if (!parts || /[\s@]/.test(parts[1])) throw new Error('Enter a valid HTTPS image URL.');
  if (parts[1].toLowerCase() !== 'drive.google.com') return raw;

  var path = parts[2] || '/';
  var query = parts[3] || '';
  var fileMatch = path.match(/^\/file\/d\/([A-Za-z0-9_-]{10,})/);
  var fileId = fileMatch ? fileMatch[1] : '';
  if (!fileId) {
    var queryMatch = query.match(/(?:^|&)id=([^&]+)/);
    if (queryMatch) {
      try {
        fileId = decodeURIComponent(queryMatch[1]);
      } catch (error) {
        throw new Error('The Google Drive image URL is invalid.');
      }
    }
  }
  if (!/^[A-Za-z0-9_-]{10,}$/.test(fileId)) throw new Error('Enter a valid Google Drive image link.');
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fileId) + '&sz=w1200';
}

function newsExternalUrl_(value) {
  var raw = String(value || '').trim();
  if (!raw) return '';
  var parts = raw.match(/^https:\/\/([^/?#]+)(?:\/[^?#]*)?(?:\?[^#]*)?(?:#.*)?$/i);
  if (raw.length > 2048 || !parts || /[\s@]/.test(parts[1])) {
    throw new Error('Enter a valid HTTPS external link.');
  }
  return raw;
}

function newsYoutubeVideoId_(value) {
  var raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.length > 2048) throw new Error('The YouTube link must be 2048 characters or fewer.');

  var parts = raw.match(/^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i);
  if (!parts) throw new Error('Enter a valid HTTPS YouTube video link.');

  var host = parts[1].toLowerCase();
  var path = parts[2] || '/';
  var query = parts[3] || '';
  var videoId = '';
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    var shortLink = path.match(/^\/([A-Za-z0-9_-]{11})\/?$/);
    if (shortLink) videoId = shortLink[1];
  } else if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com' || host === 'www.youtube-nocookie.com') {
    if (path === '/watch') {
      var queryParts = query.split('&');
      for (var index = 0; index < queryParts.length; index += 1) {
        var pair = queryParts[index].split('=');
        if (pair[0] === 'v') {
          videoId = pair.slice(1).join('=');
          break;
        }
      }
    } else {
      var embeddedLink = path.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})\/?$/);
      if (embeddedLink) videoId = embeddedLink[1];
    }
  }

  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    throw new Error('Enter a valid YouTube video link from youtube.com or youtu.be.');
  }
  return videoId;
}

function newsYoutubeUrl_(value) {
  var videoId = newsYoutubeVideoId_(value);
  return videoId ? 'https://www.youtube.com/watch?v=' + videoId : '';
}

function saveNewsImage_(imageBase64, imageType) {
  var extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!extensions[imageType]) throw new Error('Upload a JPEG, PNG, or WebP image.');
  var maxEncodedLength = Math.ceil(NEWS_IMAGE_MAX_BYTES / 3) * 4;
  if (!imageBase64 || imageBase64.length > maxEncodedLength || !/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64) || imageBase64.length % 4 !== 0) {
    throw new Error('The image data is invalid or exceeds the 5 MB limit.');
  }
  var bytes = Utilities.base64Decode(imageBase64);
  if (!bytes.length || bytes.length > NEWS_IMAGE_MAX_BYTES) throw new Error('The image must be smaller than 5 MB.');
  if (!newsImageMatchesType_(bytes, imageType)) throw new Error('The image contents do not match the selected file type.');

  var folder = newsImageFolder_();
  var file = folder.createFile(Utilities.newBlob(bytes, imageType, 'news-' + Utilities.getUuid() + '.' + extensions[imageType]));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return {
    url: 'https://drive.google.com/uc?export=view&id=' + encodeURIComponent(file.getId()),
    fileId: file.getId()
  };
}

function newsImageMatchesType_(bytes, imageType) {
  function byteAt(index) { return bytes[index] & 255; }
  if (imageType === 'image/jpeg') return bytes.length >= 3 && byteAt(0) === 0xff && byteAt(1) === 0xd8 && byteAt(2) === 0xff;
  if (imageType === 'image/png') {
    var pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return bytes.length >= pngSignature.length && pngSignature.every(function (value, index) { return byteAt(index) === value; });
  }
  return imageType === 'image/webp' && bytes.length >= 12 &&
    byteAt(0) === 0x52 && byteAt(1) === 0x49 && byteAt(2) === 0x46 && byteAt(3) === 0x46 &&
    byteAt(8) === 0x57 && byteAt(9) === 0x45 && byteAt(10) === 0x42 && byteAt(11) === 0x50;
}

function newsImageFolder_() {
  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty(NEWS_IMAGE_FOLDER_PROPERTY);
  if (folderId) return DriveApp.getFolderById(folderId);

  var folder = DriveApp.createFolder('Prayas News Feed Images');
  properties.setProperty(NEWS_IMAGE_FOLDER_PROPERTY, folder.getId());
  return folder;
}

function authorizeNewsImageStorage() {
  var folder = newsImageFolder_();
  return 'News image storage is ready: ' + folder.getName();
}

function getAdmissionSheet_() {
  var legacyHeaderCount = 23;
  var sheet = getOrCreateConfiguredSheet_('APPLIED STUDENTS', ADMISSIONS_HEADERS.slice(0, legacyHeaderCount));
  for (var index = legacyHeaderCount; index < ADMISSIONS_HEADERS.length; index += 1) {
    var column = index + 1;
    var current = String(sheet.getRange(1, column).getDisplayValue() || '').trim();
    if (!current) sheet.getRange(1, column).setValue(ADMISSIONS_HEADERS[index]);
    else if (current !== ADMISSIONS_HEADERS[index]) {
      throw new Error('The APPLIED STUDENTS tab has unexpected columns after its existing headers.');
    }
  }
  return sheet;
}

function getAdmissionAuditSheet_() {
  return getOrCreateConfiguredSheet_('ADMISSION AUDIT', ADMISSIONS_AUDIT_HEADERS);
}

function getWebsiteRequestsSheet_() {
  return getOrCreateConfiguredSheet_('WEBSITE REQUESTS', WEBSITE_REQUEST_HEADERS);
}

function getVerifiedStudentSheet_() {
  return getOrCreateConfiguredSheet_('VERIFIED STUDENTS', VERIFIED_STUDENT_HEADERS);
}

function getPrayasStudentSheet_() {
  return getOrCreateConfiguredSheet_('PRAYAS STUDENTS', PRAYAS_STUDENT_HEADERS);
}

function booleanSheetValue_(value) {
  return /^(true|yes|1|approved)$/i.test(String(value || '').trim());
}

function prayasStudentMap_() {
  var sheet = getPrayasStudentSheet_(), map = {};
  if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, PRAYAS_STUDENT_HEADERS.length).getDisplayValues().forEach(function (row) {
    if (row[0]) map[String(row[0])] = { monthlyFeeExempt: booleanSheetValue_(row[2]), admissionFeeExempt: booleanSheetValue_(row[3]) };
  });
  return map;
}

function updateStudentFeeExemptions_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  if (admin.role !== 'superadmin') throw new Error('Only the Super Admin can approve Prayas Student fee exemptions.');
  var studentId = requiredText_(payload.studentId, 'Student ID', 80), school = String(payload.school || '').trim().toLowerCase();
  if (!SCHOOL_FEE_SOURCES[school]) throw new Error('Choose a valid school.');
  var verified = getVerifiedStudentSheet_(), studentRow = findCellRow_(verified, 1, studentId);
  if (!studentRow) throw new Error('The verified student record was not found.');
  var verifiedRow = verified.getRange(studentRow, 1, 1, VERIFIED_STUDENT_HEADERS.length).getDisplayValues()[0];
  if (verifiedRow[2] !== school) throw new Error('The student does not belong to the selected school.');
  var sheet = getPrayasStudentSheet_(), rowNumber = findCellRow_(sheet, 1, studentId), values = [studentId, school, Boolean(payload.monthlyFeeExempt), Boolean(payload.admissionFeeExempt), admin.username, getTimestamp()];
  if (rowNumber) sheet.getRange(rowNumber, 1, 1, PRAYAS_STUDENT_HEADERS.length).setValues([values]);
  else sheet.appendRow(values);
  return { ok: true, studentId: studentId, isPrayasStudent: values[2] || values[3], monthlyFeeExempt: values[2], admissionFeeExempt: values[3] };
}

function getFeePaymentSheet_() {
  var legacyCount = 19;
  var sheet = getOrCreateConfiguredSheet_('FEE PAYMENTS', FEE_PAYMENT_HEADERS.slice(0, legacyCount));
  if (sheet.getMaxColumns() < FEE_PAYMENT_HEADERS.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), FEE_PAYMENT_HEADERS.length - sheet.getMaxColumns());
  }
  for (var index = legacyCount; index < FEE_PAYMENT_HEADERS.length; index += 1) {
    var column = index + 1;
    var current = String(sheet.getRange(1, column).getDisplayValue() || '').trim();
    if (!current) {
      if (sheet.getLastRow() > 1 && sheet.getRange(2, column, sheet.getLastRow() - 1, 1).getDisplayValues().some(function (row) { return String(row[0]).trim() !== ''; })) {
        throw new Error('The FEE PAYMENTS tab has data in an unnamed column needed for the monthly fine.');
      }
      sheet.getRange(1, column).setValue(FEE_PAYMENT_HEADERS[index]);
    }
    else if (current !== FEE_PAYMENT_HEADERS[index]) throw new Error('The FEE PAYMENTS tab has unexpected columns after its existing headers.');
  }
  return sheet;
}

function getVerifiedPaymentSheet_() {
  return getOrCreateConfiguredSheet_('VERIFIED PAYMENTS', VERIFIED_PAYMENT_HEADERS);
}

function getPaymentAuditSheet_() {
  return getOrCreateConfiguredSheet_('PAYMENT AUDIT', PAYMENT_AUDIT_HEADERS);
}

function getStatementUploadSheet_(spreadsheet) {
  return getOrCreateConfiguredSheet_('STATEMENT UPLOADS', STATEMENT_UPLOAD_HEADERS, spreadsheet);
}

function getStatementErrorSheet_(spreadsheet) {
  return getOrCreateConfiguredSheet_('STATEMENT IMPORT ERRORS', STATEMENT_ERROR_HEADERS, spreadsheet);
}

function safeSheetText_(value) {
  var text = String(value == null ? '' : value).trim();
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function admissionHeaderKey_(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function getFeeSource_(sourceKey) {
  var key = String(sourceKey || '').trim().toLowerCase();
  if (key.indexOf('school-') === 0) key = key.slice(7);
  var school = SCHOOL_FEE_SOURCES[key];
  if (school) return { key: key, source: school };
  var other = NATIVE_FEE_SOURCES[key];
  if (other) return { key: key, source: other };
  throw new Error('Choose a valid school or fee programme.');
}

function fetchFeeRows_(source) {
  var response = UrlFetchApp.fetch(source.csv, { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) throw new Error(source.name + ' fee structure could not be loaded.');
  var rows = Utilities.parseCsv(response.getContentText());
  if (rows.length < 2) throw new Error(source.name + ' fee structure has no class data.');
  return rows;
}

function feeColumnIndexes_(headers) {
  var indexes = {};
  headers.forEach(function (header, index) { indexes[admissionHeaderKey_(header)] = index; });
  var classIndex = indexes.CLASS;
  if (classIndex == null) classIndex = 0;
  var monthlyIndex = indexes.MONTHLYFEE;
  var yearlyIndex = indexes.YEARLYFEE;
  var admissionIndex = indexes.ADMISSIONFEE;
  if (yearlyIndex == null) yearlyIndex = indexes.ANNUALFEE;
  if (admissionIndex == null) admissionIndex = yearlyIndex;
  if (yearlyIndex == null) yearlyIndex = admissionIndex;
  if (monthlyIndex == null && headers.length > 1) monthlyIndex = 1;
  if (yearlyIndex == null && headers.length > 2) yearlyIndex = 2;
  if (admissionIndex == null) admissionIndex = yearlyIndex;
  return { classIndex: classIndex, monthlyIndex: monthlyIndex, yearlyIndex: yearlyIndex, admissionIndex: admissionIndex };
}

function feeNumber_(value) {
  var cleaned = String(value || '').replace(/[^0-9.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  var amount = Number(cleaned);
  return isFinite(amount) && amount >= 0 ? Math.round(amount * 100) / 100 : null;
}

function feeOptionsForSource_(source) {
  var rows = fetchFeeRows_(source);
  var indexes = feeColumnIndexes_(rows[0]);
  var seen = {};
  var options = [];
  rows.slice(1).forEach(function (row) {
    var className = String(row[indexes.classIndex] || '').trim();
    if (!className || seen[className.toLowerCase()]) return;
    seen[className.toLowerCase()] = true;
    options.push({
      className: className,
      monthlyFee: indexes.monthlyIndex == null ? null : feeNumber_(row[indexes.monthlyIndex]),
      yearlyFee: indexes.yearlyIndex == null ? null : feeNumber_(row[indexes.yearlyIndex]),
      admissionFee: indexes.admissionIndex == null ? null : feeNumber_(row[indexes.admissionIndex])
    });
  });
  if (!options.length) throw new Error(source.name + ' fee structure has no available classes.');
  return options;
}

function admissionOptions_(schoolKey) {
  var sourceInfo = getFeeSource_(schoolKey);
  if (!SCHOOL_FEE_SOURCES[sourceInfo.key]) throw new Error('Choose one of the three PRAYAS schools.');
  var options = feeOptionsForSource_(sourceInfo.source).filter(function (option) {
    return option.admissionFee != null && option.admissionFee > 0;
  });
  if (!options.length) throw new Error(sourceInfo.source.name + ' has no admission fees configured.');
  return {
    ok: true,
    school: sourceInfo.key,
    schoolName: sourceInfo.source.name,
    classes: options
  };
}

function nativeFeeOptions_(sourceKey) {
  var sourceInfo = getFeeSource_(sourceKey);
  return {
    ok: true,
    source: sourceInfo.key,
    sourceName: sourceInfo.source.name,
    classes: feeOptionsForSource_(sourceInfo.source)
  };
}

function quoteNativeFee_(sourceKey, className, feeType) {
  var sourceInfo = getFeeSource_(sourceKey);
  var selectedClass = String(className || '').trim();
  var selectedFeeType = String(feeType || '').trim().toLowerCase();
  if (['monthly', 'yearly', 'admission'].indexOf(selectedFeeType) < 0) {
    throw new Error('Choose a valid fee type.');
  }
  var options = feeOptionsForSource_(sourceInfo.source);
  var option = options.find(function (item) { return item.className.toLowerCase() === selectedClass.toLowerCase(); });
  if (!option) throw new Error('The selected class is not available for this school or programme.');
  var amount = selectedFeeType === 'monthly'
    ? option.monthlyFee
    : selectedFeeType === 'admission'
      ? option.admissionFee
      : option.yearlyFee;
  if (amount == null || amount <= 0) throw new Error('A valid fee is not configured for this class.');
  return { sourceKey: sourceInfo.key, source: sourceInfo.source, className: option.className, feeType: selectedFeeType, amount: amount };
}

function readUpiIds_() {
  var raw = PropertiesService.getScriptProperties().getProperty(ADMISSIONS_UPI_PROPERTY);
  if (!raw) throw new Error('UPI payment accounts are not configured in Apps Script properties.');
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error('UPI payment configuration is invalid.');
  }
}

function createNativePaymentIntent_(payload) {
  if (String(payload.source || '').trim().toLowerCase().replace(/^school-/, '') === 'chitrakala') throw new Error('Chitrakala accepts cash only.');
  if (String(payload.source || '').trim().toLowerCase().replace(/^school-/, '') === 'sangeet') throw new Error('Sangeet accepts cash only.');
  if (String(payload.source || '').trim().toLowerCase().replace(/^school-/, '') === 'kabya') throw new Error('Kabya Kanan accepts cash only.');
  var method = String(payload.paymentMethod || '').trim();
  if (['Google Pay', 'PhonePe', 'Paytm'].indexOf(method) < 0) {
    throw new Error('Choose Google Pay, PhonePe, or Paytm for a UPI payment.');
  }
  var quote = quoteNativeFee_(payload.source, payload.className, payload.feeType);
  var ids = readUpiIds_();
  var upiId = String(ids[quote.source.upiKey] || '').trim();
  if (!/^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$/.test(upiId)) {
    throw new Error('The UPI ID for ' + quote.source.name + ' is not configured correctly.');
  }
  var paymentReference = 'PAC-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
  CacheService.getScriptCache().put('native-payment-intent:' + paymentReference, JSON.stringify({
    source: quote.sourceKey,
    className: quote.className,
    feeType: quote.feeType,
    amount: quote.amount,
    paymentMethod: method
  }), ADMISSIONS_SESSION_TTL_SECONDS);
  return {
    ok: true,
    source: quote.sourceKey,
    sourceName: quote.source.name,
    className: quote.className,
    feeType: quote.feeType,
    amount: quote.amount,
    paymentMethod: method,
    upiId: upiId,
    paymentReference: paymentReference
  };
}

function validateNativePaymentIntent_(paymentReference, quote, paymentMethod) {
  var raw = CacheService.getScriptCache().get('native-payment-intent:' + paymentReference);
  if (!raw) throw new Error('The payment request has expired. Create a new payment request before submitting.');
  var intent = JSON.parse(raw);
  if (
    intent.source !== quote.sourceKey ||
    intent.className !== quote.className ||
    intent.feeType !== quote.feeType ||
    Number(intent.amount) !== Number(quote.amount) ||
    intent.paymentMethod !== paymentMethod
  ) {
    throw new Error('The payment request does not match the selected school, class, fee, or payment method.');
  }
}

function requiredText_(value, label, maxLength) {
  var text = String(value == null ? '' : value).trim();
  if (!text) throw new Error(label + ' is required.');
  if (text.length > maxLength) throw new Error(label + ' is too long.');
  return text;
}

function optionalText_(value, label, maxLength) {
  var text = String(value == null ? '' : value).trim();
  if (text.length > maxLength) throw new Error(label + ' is too long.');
  return text;
}

function normalizeUtrValue_(value) {
  return String(value || '').toUpperCase().replace(/[\s-]/g, '');
}

function validateUtr_(value) {
  var utr = requiredText_(value, 'UTR / UPI transaction reference', 30);
  if (!/^[A-Za-z0-9-]{8,30}$/.test(utr)) {
    throw new Error('Enter a valid UTR / UPI transaction reference (8–30 letters or digits).');
  }
  return utr;
}

function ensureUniqueUtr_(utr, excludeApplicationRow) {
  var key = normalizeUtrValue_(utr);
  if (!key) return;
  var applicationSheet = getAdmissionSheet_();
  var applicationLast = applicationSheet.getLastRow();
  if (applicationLast > 1) {
    var applicationUtrs = applicationSheet.getRange(2, 17, applicationLast - 1, 1).getDisplayValues();
    for (var i = 0; i < applicationUtrs.length; i += 1) {
      if (i + 2 !== excludeApplicationRow && normalizeUtrValue_(applicationUtrs[i][0]) === key) {
        throw new Error('This UTR has already been submitted.');
      }
    }
  }
  var requestSheet = getWebsiteRequestsSheet_();
  var requestLast = requestSheet.getLastRow();
  if (requestLast > 1) {
    var requestUtrs = requestSheet.getRange(2, 17, requestLast - 1, 1).getDisplayValues();
    if (requestUtrs.some(function (row) { return normalizeUtrValue_(row[0]) === key; })) {
      throw new Error('This UTR has already been submitted.');
    }
  }
  var verifiedPayments = getVerifiedPaymentSheet_();
  if (verifiedPayments.getLastRow() > 1) {
    var verifiedUtrs = verifiedPayments.getRange(2, 12, verifiedPayments.getLastRow() - 1, 1).getDisplayValues();
    if (verifiedUtrs.some(function (row) { return normalizeUtrValue_(row[0]) === key; })) {
      throw new Error('This UTR has already been verified.');
    }
  }
  var feeSheet = getFeePaymentSheet_();
  if (feeSheet.getLastRow() > 1) {
    var feeUtrs = feeSheet.getRange(2, 14, feeSheet.getLastRow() - 1, 1).getDisplayValues();
    if (feeUtrs.some(function (row) { return normalizeUtrValue_(row[0]) === key; })) {
      throw new Error('This UTR has already been submitted.');
    }
  }
  if (PropertiesService.getScriptProperties().getProperty(BOOK_RALLY_WORKBOOK_PROPERTY)) {
    var bookRallyOrders = tradingSheet_(BOOK_RALLY_CONFIG, 'ORDERS', WEBSITE_REQUEST_HEADERS);
    if (bookRallyOrders.getLastRow() > 1) {
      var bookRallyUtrs = bookRallyOrders.getRange(2, 17, bookRallyOrders.getLastRow() - 1, 1).getDisplayValues();
      if (bookRallyUtrs.some(function (row) { return normalizeUtrValue_(row[0]) === key; })) {
        throw new Error('This UTR has already been submitted for a Book Rally order.');
      }
    }
  }
  if (PropertiesService.getScriptProperties().getProperty(PUBLICATIONS_CONFIG.property) ||
      PropertiesService.getScriptProperties().getProperty('PRAYAS_PUBLICATIONS_ID')) {
    var publicationsOrders = tradingSheet_(PUBLICATIONS_CONFIG, 'ORDERS', WEBSITE_REQUEST_HEADERS);
    if (publicationsOrders.getLastRow() > 1) {
      var publicationsUtrs = publicationsOrders.getRange(2, 17, publicationsOrders.getLastRow() - 1, 1).getDisplayValues();
      if (publicationsUtrs.some(function (row) { return normalizeUtrValue_(row[0]) === key; })) {
        throw new Error('This UTR has already been submitted for a Publications order.');
      }
    }
  }
}

function findCellRow_(sheet, column, value) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  var rows = sheet.getRange(2, column, lastRow - 1, 1).getDisplayValues();
  for (var i = 0; i < rows.length; i += 1) {
    if (String(rows[i][0]) === String(value)) return i + 2;
  }
  return 0;
}

function getTimestamp() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}

function newApplicationId_() {
  var date = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
  return 'ADM-' + date + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
}

function newRequestId_() {
  return 'REQ-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
}

function appendAdmissionAudit_(applicationId, adminUser, action, field, previousValue, newValue) {
  getAdmissionAuditSheet_().appendRow([
    safeSheetText_(applicationId),
    getTimestamp(),
    safeSheetText_(adminUser || 'PUBLIC'),
    safeSheetText_(action),
    safeSheetText_(field || ''),
    safeSheetText_(previousValue || ''),
    safeSheetText_(newValue || '')
  ]);
}

function getTransactionMatchContext_() {
  var transactionSheet = getTransactionsSheet_();
  var byUtr = {};
  if (transactionSheet.sheet.getLastRow() > 1) {
    var transactionRows = transactionSheet.sheet.getRange(2, 1, transactionSheet.sheet.getLastRow() - 1, transactionSheet.headers.length).getDisplayValues();
    transactionRows.forEach(function (row) {
      var utr = transactionSheet.indexes.reference >= 0 ? normalizeUtrValue_(row[transactionSheet.indexes.reference]) : '';
      var amount = transactionAmountFromRow_(row, transactionSheet.indexes);
      if (!utr) return;
      if (!byUtr[utr]) byUtr[utr] = [];
      byUtr[utr].push({
        amount: Math.round(amount * 100),
        type: transactionTypeFromRow_(row, transactionSheet.indexes),
        school: transactionSheet.indexes.school >= 0 ? String(row[transactionSheet.indexes.school] || '') : '',
        date: transactionSheet.indexes.transactionDate >= 0 ? normalizeTransactionDate_(row[transactionSheet.indexes.transactionDate]) : ''
      });
    });
  }

  var claimed = {};
  function claim(utr, owner) {
    var key = normalizeUtrValue_(utr);
    if (!key) return;
    if (!claimed[key]) claimed[key] = [];
    claimed[key].push(String(owner || ''));
  }
  var applicationSheet = getAdmissionSheet_();
  if (applicationSheet.getLastRow() > 1) {
    applicationSheet.getRange(2, 1, applicationSheet.getLastRow() - 1, ADMISSIONS_HEADERS.length).getDisplayValues().forEach(function (row) {
      if (row[17] === 'VERIFIED / PAID' || row[18] === 'APPROVED') claim(row[16], row[0]);
    });
  }
  var verifiedSheet = getVerifiedPaymentSheet_();
  if (verifiedSheet.getLastRow() > 1) {
    verifiedSheet.getRange(2, 1, verifiedSheet.getLastRow() - 1, VERIFIED_PAYMENT_HEADERS.length).getDisplayValues().forEach(function (row) {
      claim(row[11], row[14] || row[0]);
    });
  }
  return { byUtr: byUtr, claimed: claimed };
}

function getPublicationsTransactionMatchContext_() {
  var spreadsheet = institutionWorkbook_(PUBLICATIONS_CONFIG.property, PUBLICATIONS_CONFIG.label);
  var transactionSheet = getTransactionsSheet_(spreadsheet);
  var byUtr = {};
  if (transactionSheet.sheet.getLastRow() > 1) {
    var transactionRows = transactionSheet.sheet.getRange(2, 1, transactionSheet.sheet.getLastRow() - 1, transactionSheet.headers.length).getDisplayValues();
    transactionRows.forEach(function (row) {
      var utr = transactionSheet.indexes.reference >= 0 ? normalizeUtrValue_(row[transactionSheet.indexes.reference]) : '';
      var amount = transactionAmountFromRow_(row, transactionSheet.indexes);
      if (!utr) return;
      if (!byUtr[utr]) byUtr[utr] = [];
      byUtr[utr].push({
        amount: Math.round(amount * 100),
        type: transactionTypeFromRow_(row, transactionSheet.indexes),
        school: transactionSheet.indexes.school >= 0 ? String(row[transactionSheet.indexes.school] || '') : '',
        date: transactionSheet.indexes.transactionDate >= 0 ? normalizeTransactionDate_(row[transactionSheet.indexes.transactionDate]) : ''
      });
    });
  }
  var claimed = {};
  var orderSheet = tradingSheet_(PUBLICATIONS_CONFIG, 'ORDERS', WEBSITE_REQUEST_HEADERS);
  if (orderSheet.getLastRow() > 1) {
    orderSheet.getRange(2, 1, orderSheet.getLastRow() - 1, WEBSITE_REQUEST_HEADERS.length).getDisplayValues().forEach(function (row) {
      var key = normalizeUtrValue_(row[16]);
      if (!key) return;
      if (!claimed[key]) claimed[key] = [];
      claimed[key].push(String(row[0] || ''));
    });
  }
  return { byUtr: byUtr, claimed: claimed };
}

function transactionSchoolMatches_(transactionSchool, schoolKey) {
  if (!transactionSchool || !schoolKey) return true;
  var source = schoolKey === 'publications' ? { name: 'Prayas Publications' } : SCHOOL_FEE_SOURCES[schoolKey];
  if (!source) return false;
  var actual = normalizeKey(transactionSchool);
  return actual.indexOf(normalizeKey(schoolKey)) >= 0 || actual.indexOf(normalizeKey(source.name)) >= 0;
}

function transactionMatchStatus_(utr, amount, context, ownerId, schoolKey) {
  var key = normalizeUtrValue_(utr);
  if (!key) return 'PENDING VERIFICATION';
  var matches = context.byUtr[key] || [];
  if (!matches.length) return 'PENDING VERIFICATION';
  var amountInPaise = Math.round(Number(amount) * 100);
  var schoolMatches = matches.filter(function (match) { return transactionSchoolMatches_(match.school, schoolKey); });
  if (!schoolMatches.length) return 'NOT MATCHED';
  var exact = schoolMatches.filter(function (match) { return match.type === 'credit' && match.amount === amountInPaise; });
  if (!exact.length) return 'NOT MATCHED';
  if (exact.length > 1) return 'DUPLICATE TRANSACTION';
  var usedBy = context.claimed[key] || [];
  if (usedBy.some(function (owner) { return owner && owner !== String(ownerId || ''); })) {
    return 'DUPLICATE TRANSACTION';
  }
  return 'MATCHED';
}

function createTransactionMatcher_() {
  var context;
  return function (method, utr, amount, ownerId, schoolKey) {
    if (method === 'Cash') return 'NOT APPLICABLE';
    if (!context) context = getTransactionMatchContext_();
    return transactionMatchStatus_(utr, amount, context, ownerId, schoolKey);
  };
}

function classKey_(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function numericRollValue_(value) {
  var match = String(value || '').trim().match(/^\d+/);
  return match ? Number(match[0]) : 0;
}

function nextClassRollNumber_(schoolKey, className) {
  var highest = 0;
  var verified = getVerifiedStudentSheet_();
  if (verified.getLastRow() > 1) {
    verified.getRange(2, 1, verified.getLastRow() - 1, VERIFIED_STUDENT_HEADERS.length).getDisplayValues().forEach(function (row) {
      if (row[2] === schoolKey && classKey_(row[11]) === classKey_(className)) {
        highest = Math.max(highest, numericRollValue_(row[1]));
      }
    });
  }

  var rosterUrl = STUDENT_ROSTER_SOURCES[schoolKey];
  if (!rosterUrl) throw new Error('The student roster is not configured for this school.');
  var response = UrlFetchApp.fetch(rosterUrl, { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) throw new Error('The existing student roster could not be loaded; approval was not completed.');
  var rows = Utilities.parseCsv(response.getContentText());
  if (rows.length < 1) throw new Error('The existing student roster is empty or unavailable; approval was not completed.');
  var headers = rows[0].map(normalizeHeader);
  var classIndex = findColumn(headers, ['CLASS', 'CLASSNAME']);
  var rollIndex = findColumn(headers, ['ROLLNUMBER', 'ROLLNO', 'ROLL']);
  if (classIndex < 0 || rollIndex < 0) {
    throw new Error('The existing student roster must include Class and Roll Number columns before approving students.');
  }
  rows.slice(1).forEach(function (row) {
    if (classKey_(row[classIndex]) === classKey_(className)) {
      highest = Math.max(highest, numericRollValue_(row[rollIndex]));
    }
  });
  return String(highest + 1);
}

function newStudentId_(schoolKey) {
  var prefix = schoolKey === 'brahmaputra' ? 'BRA' : schoolKey === 'mohuramukh' ? 'MOH' : 'BOK';
  var id = '';
  var sheet = getVerifiedStudentSheet_();
  var prayas = prayasStudentMap_();
  do {
    id = 'PAC-' + prefix + '-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy') + '-' +
      Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  } while (findCellRow_(sheet, 1, id));
  return id;
}

function schoolYearLabel_(date) {
  var year = Number(Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy'));
  var month = Number(Utilities.formatDate(date, Session.getScriptTimeZone(), 'M'));
  var startYear = month >= 12 ? year : year - 1;
  return startYear + '-' + (startYear + 1);
}

function recordAdmissionPayment_(row, studentId, rollNumber, admin) {
  var sheet = getVerifiedPaymentSheet_();
  var applicationId = String(row[0] || '');
  var paymentId = 'ADM-PAY-' + applicationId;
  if (findCellRow_(sheet, 1, paymentId)) return;
  var schoolKey = Object.keys(SCHOOL_FEE_SOURCES).find(function (key) {
    return SCHOOL_FEE_SOURCES[key].name === String(row[2] || '');
  });
  var receiptId = 'RCP-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
  var admission = yearMonth_(row[1]);
  var admissionYear = admission && admission.year * 12 + admission.month >= 2027 * 12 + 3
    ? studentAdmissionYearStart_({ admissionDate: row[1] }) : null;
  sheet.appendRow([
    paymentId, receiptId, studentId, rollNumber, schoolKey || '',
    row[2], row[10], admissionYear == null ? schoolYearLabel_(new Date()) : admissionYear + '-' + (admissionYear + 1), 'admission', Number(row[14]) || 0,
    row[15], row[16], getTimestamp(), admin.username, applicationId
  ]);
}

function submitAdmissionApplication_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getAdmissionSheet_();
    getAdmissionAuditSheet_();
    var submissionId = requiredText_(payload.submissionId, 'Submission ID', 80);
    if (!/^[A-Za-z0-9-]{20,80}$/.test(submissionId)) throw new Error('The submission could not be identified. Reload the form and try again.');
    var existingRow = findCellRow_(sheet, 23, submissionId);
    if (existingRow) {
      return {
        ok: true,
        duplicate: true,
        applicationId: String(sheet.getRange(existingRow, 1).getDisplayValue()),
        studentName: String(sheet.getRange(existingRow, 4).getDisplayValue()),
        paymentStatus: String(sheet.getRange(existingRow, 18).getDisplayValue()),
        applicationStatus: String(sheet.getRange(existingRow, 19).getDisplayValue())
      };
    }

    var schoolKey = String(payload.school || '').trim().toLowerCase();
    var school = SCHOOL_FEE_SOURCES[schoolKey];
    if (!school) throw new Error('Choose a valid PRAYAS school.');
    var fullName = requiredText_(payload.fullName, 'Full name', 120);
    var fatherName = requiredText_(payload.fatherName, "Father's name", 120);
    var motherName = requiredText_(payload.motherName, "Mother's name", 120);
    var dob = requiredText_(payload.dateOfBirth, 'Date of birth', 10);
    var dobDate = new Date(dob + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || isNaN(dobDate.getTime()) || dobDate.toISOString().slice(0, 10) !== dob || dob > Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd')) {
      throw new Error('Enter a valid date of birth that is not in the future.');
    }
    var gender = requiredText_(payload.gender, 'Gender', 40);
    if (['Male', 'Female', 'Other', 'Prefer not to say'].indexOf(gender) < 0) throw new Error('Choose a valid gender.');
    var aadhaar = requiredText_(payload.aadhaar, 'Aadhaar number', 12);
    if (!/^\d{12}$/.test(aadhaar)) throw new Error('Enter a valid 12-digit Aadhaar number.');
    var caste = requiredText_(payload.caste, 'Caste', 40);
    if (['General', 'SC', 'ST', 'OBC', 'MOBC', 'Other'].indexOf(caste) < 0) throw new Error('Choose a valid caste category.');
    var className = requiredText_(payload.className, 'Admission class', 80);
    var phone = requiredText_(payload.phone, 'Phone number', 16).replace(/[\s()-]/g, '');
    if (!/^(?:\+91)?[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid Indian phone number.');
    var email = optionalText_(payload.email, 'Email', 254).toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
    var address = requiredText_(payload.address, 'Address', 500);
    var quote = quoteNativeFee_(schoolKey, className, 'admission');
    var paymentMethod = requiredText_(payload.paymentMethod, 'Payment method', 30);
    var paymentReference = '';
    var utr = '';
    var paymentStatus;
    if (paymentMethod === 'Cash') {
      paymentStatus = 'CASH – PENDING COLLECTION';
    } else {
      if (['Google Pay', 'PhonePe', 'Paytm'].indexOf(paymentMethod) < 0) throw new Error('Choose a valid payment method.');
      paymentReference = requiredText_(payload.paymentReference, 'Payment reference', 40);
      if (!/^PAC-[A-F0-9]{32}$/.test(paymentReference)) throw new Error('Start a new payment request before submitting.');
      validateNativePaymentIntent_(paymentReference, quote, paymentMethod);
      utr = validateUtr_(payload.utr);
      ensureUniqueUtr_(utr, 0);
      paymentStatus = 'PENDING VERIFICATION';
    }

    var applicationId = newApplicationId_();
    var submittedAt = getTimestamp();
    var values = [
      applicationId, submittedAt, safeSheetText_(school.name), safeSheetText_(fullName),
      safeSheetText_(fatherName), safeSheetText_(motherName), dob, safeSheetText_(gender),
      'XXXX-XXXX-' + aadhaar.slice(-4), safeSheetText_(caste), safeSheetText_(quote.className),
      safeSheetText_(phone), safeSheetText_(email), safeSheetText_(address), quote.amount,
      safeSheetText_(paymentMethod), safeSheetText_(utr), paymentStatus, 'SUBMITTED', '', '',
      safeSheetText_(paymentReference), safeSheetText_(submissionId), paymentMethod === 'Cash' ? 'NOT APPLICABLE' : 'PENDING VERIFICATION', '', ''
    ];
    sheet.appendRow(values);
    appendAdmissionAudit_(applicationId, 'PUBLIC', 'APPLICATION_SUBMITTED', 'Application Status', '', 'SUBMITTED');
    return {
      ok: true,
      duplicate: false,
      applicationId: applicationId,
      submittedAt: submittedAt,
      schoolName: school.name,
      studentName: fullName,
      className: quote.className,
      amount: quote.amount,
      paymentStatus: paymentStatus,
      applicationStatus: 'SUBMITTED'
    };
  } finally {
    lock.releaseLock();
  }
}

function submitWebsiteRequest_(payload) {
  if (String(payload.source || '').trim().toLowerCase().replace(/^school-/, '') === 'chitrakala') {
    throw new Error('Use the Chitrakala cash admission or student payment form.');
  }
  if (String(payload.source || '').trim().toLowerCase().replace(/^school-/, '') === 'sangeet') {
    throw new Error('Use the Sangeet cash admission form or contact the academy for fee payments.');
  }
  if (String(payload.source || '').trim().toLowerCase().replace(/^school-/, '') === 'kabya') {
    throw new Error('Use the Kabya Kanan admission form or contact the academy for cash fee payments.');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var orderSource = String(payload.source || '').trim().toLowerCase();
    var isOrder = String(payload.requestType || '').trim().toLowerCase() === 'order';
    var tradingConfig = isOrder && orderSource === 'book-rally' ? BOOK_RALLY_CONFIG :
      isOrder && ['publications-prayas', 'publications-other'].indexOf(orderSource) >= 0 ? PUBLICATIONS_CONFIG :
      isOrder && orderSource === 'amar-pathar' ? AMAR_PATHAR_CONFIG : null;
    var sheet = tradingConfig ? tradingSheet_(tradingConfig, 'ORDERS', WEBSITE_REQUEST_HEADERS) : getWebsiteRequestsSheet_();
    var submissionId = requiredText_(payload.submissionId, 'Submission ID', 80);
    if (!/^[A-Za-z0-9-]{20,80}$/.test(submissionId)) throw new Error('Reload the form and try again.');
    var existingRow = findCellRow_(sheet, 20, submissionId);
    if (existingRow) {
      var existingValues = sheet.getRange(existingRow, 1, 1, WEBSITE_REQUEST_HEADERS.length).getDisplayValues()[0];
      return { ok: true, duplicate: true, requestId: existingValues[0], paymentStatus: existingValues[17] };
    }
    var type = String(payload.requestType || '').trim().toLowerCase();
    if (type !== 'order' && type !== 'fee') throw new Error('Choose a valid request type.');
    var fullName = requiredText_(payload.fullName, 'Name', 120);
    var phone = requiredText_(payload.phone, 'Phone number', 16).replace(/[\s()-]/g, '');
    if (!/^(?:\+91)?[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid Indian phone number.');
    var email = optionalText_(payload.email, 'Email', 254).toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
    var address = optionalText_(payload.address, 'Address', 500);
    var source = String(payload.source || '').trim().toLowerCase();
    var itemId = optionalText_(payload.itemId, 'Item ID', 100);
    var itemName = optionalText_(payload.itemName, 'Item name', 160);
    var className = '';
    var feeType = '';
    var amount = '';
    var paymentMethod = '';
    var paymentReference = '';
    var utr = '';
    var paymentStatus = 'NOT APPLICABLE';
    var quantity = Number(payload.quantity || 1);
    if (!isFinite(quantity) || quantity < 1 || quantity > 50 || Math.floor(quantity) !== quantity) {
      throw new Error('Quantity must be between 1 and 50.');
    }
    if (type === 'order') {
      if (NATIVE_ORDER_SOURCES.indexOf(source) < 0 || !itemId || !itemName) {
        throw new Error('The selected item is invalid. Return to the catalogue and select it again.');
      }
      if (!address) throw new Error('Delivery address is required.');
      if (source === 'book-rally') {
        var bookQuote = bookRallyOrderQuote_(itemId, quantity);
        itemId = bookQuote.itemId;
        itemName = bookQuote.itemName;
        amount = bookQuote.amount;
        paymentMethod = requiredText_(payload.paymentMethod, 'Payment method', 30);
        paymentReference = requiredText_(payload.paymentReference, 'Payment reference', 40);
        validateBookRallyOrderPaymentIntent_(paymentReference, bookQuote, paymentMethod);
        utr = validateUtr_(payload.utr);
        ensureUniqueUtr_(utr, 0);
        var matchingStatus = transactionMatchStatus_(utr, amount, getTransactionMatchContext_(), '', 'bokakhat');
        paymentStatus = bookRallyPaymentStatus_(matchingStatus);
      }
      if (source === 'publications-prayas' || source === 'publications-other') {
        var publicationQuote = publicationsOrderQuote_(itemId, quantity, source);
        itemId = publicationQuote.itemId;
        itemName = publicationQuote.itemName;
        quantity = publicationQuote.quantity;
        amount = publicationQuote.amount;
        paymentMethod = requiredText_(payload.paymentMethod, 'Payment method', 30);
        if (paymentMethod !== 'UPI QR') throw new Error('Publications orders must be paid by QR code.');
        paymentReference = requiredText_(payload.paymentReference, 'Payment reference', 40);
        validatePublicationsOrderPaymentIntent_(paymentReference, publicationQuote);
        utr = validateUtr_(payload.utr);
        ensureUniqueUtr_(utr, 0);
        paymentStatus = publicationsPaymentStatus_(
          transactionMatchStatus_(utr, amount, getPublicationsTransactionMatchContext_(), '', 'publications')
        );
      }
      if (source === 'amar-pathar') {
        var matches = institutionRows_(tradingSheet_(AMAR_PATHAR_CONFIG, 'CATALOGUE', AMAR_PATHAR_CONFIG.catalogue))
          .filter(function (row) { return String(row[0]).trim().toLowerCase() === itemId.toLowerCase(); });
        if (matches.length !== 1) throw new Error('This item is no longer available. Return to the catalogue.');
        var stock = Number(matches[0][5]);
        if (!/^\d+$/.test(String(matches[0][5]).trim()) || !isFinite(stock) || stock < quantity) throw new Error('The requested quantity is not available.');
        itemId = matches[0][0];
        itemName = matches[0][1];
      }
    } else {
      className = requiredText_(payload.className, 'Class', 80);
      feeType = requiredText_(payload.feeType, 'Fee type', 20).toLowerCase();
      var quote = quoteNativeFee_(source, className, feeType);
      amount = quote.amount;
      source = quote.sourceKey;
      className = quote.className;
      paymentMethod = requiredText_(payload.paymentMethod, 'Payment method', 30);
      if (paymentMethod === 'Cash') {
        paymentStatus = 'CASH – PENDING COLLECTION';
      } else {
        if (['Google Pay', 'PhonePe', 'Paytm'].indexOf(paymentMethod) < 0) throw new Error('Choose a valid payment method.');
        paymentReference = requiredText_(payload.paymentReference, 'Payment reference', 40);
        if (!/^PAC-[A-F0-9]{32}$/.test(paymentReference)) throw new Error('Start a new payment request before submitting.');
        validateNativePaymentIntent_(paymentReference, quote, paymentMethod);
        utr = validateUtr_(payload.utr);
        ensureUniqueUtr_(utr, 0);
        paymentStatus = 'PENDING VERIFICATION';
      }
    }
    var requestId = newRequestId_();
    sheet.appendRow([
      requestId, getTimestamp(), type.toUpperCase(), safeSheetText_(source),
      safeSheetText_(itemId), safeSheetText_(itemName), quantity,
      safeSheetText_(className), safeSheetText_(feeType), safeSheetText_(fullName),
      safeSheetText_(phone), safeSheetText_(email), safeSheetText_(address), amount,
      safeSheetText_(paymentMethod), safeSheetText_(paymentReference), safeSheetText_(utr),
      safeSheetText_(paymentStatus), 'SUBMITTED', safeSheetText_(submissionId)
    ]);
    if (source === 'publications-prayas' || source === 'publications-other') {
      CacheService.getScriptCache().remove('publications-order-intent:' + paymentReference);
    }
    return { ok: true, duplicate: false, requestId: requestId, paymentStatus: paymentStatus };
  } finally {
    lock.releaseLock();
  }
}

function findVerifiedStudentByRoll_(rollNumber, schoolKey, className, studentId) {
  var roll = String(rollNumber || '').trim().toUpperCase();
  var requestedSchool = String(schoolKey || '').trim().toLowerCase();
  var requestedClass = classKey_(className);
  if (!roll) throw new Error('Enter your roll number.');
  if (requestedSchool && !SCHOOL_FEE_SOURCES[requestedSchool]) throw new Error('Choose a valid school.');
  var sheet = getVerifiedStudentSheet_();
  var rows = sheet.getLastRow() > 1
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, VERIFIED_STUDENT_HEADERS.length).getDisplayValues()
    : [];
  var matches = rows.filter(function (row) {
    return String(row[1] || '').trim().toUpperCase() === roll &&
      (!requestedSchool || row[2] === requestedSchool) &&
      (!requestedClass || classKey_(row[11]) === requestedClass);
  }).map(function (row) {
    return {
      studentId: row[0],
      rollNumber: row[1],
      schoolKey: row[2],
      schoolName: row[3],
      fullName: row[4],
      className: row[11],
      admissionDate: row[15],
      monthlyFeeExempt: Boolean(prayas[row[0]] && prayas[row[0]].monthlyFeeExempt),
      admissionFeeExempt: Boolean(prayas[row[0]] && prayas[row[0]].admissionFeeExempt),
      isPrayasStudent: Boolean(prayas[row[0]] && (prayas[row[0]].monthlyFeeExempt || prayas[row[0]].admissionFeeExempt))
    };
  });
  if (matches.length > 1) {
    var schools = {};
    matches.forEach(function (student) { schools[student.schoolKey] = student.schoolName; });
    var schoolKeys = Object.keys(schools);
    if (schoolKeys.length > 1) {
      return { ambiguousSchools: schoolKeys.map(function (key) { return { schoolKey: key, schoolName: schools[key] }; }) };
    }
    if (!requestedClass) return { ambiguousClasses: true };
    throw new Error('Multiple verified students have the same school, class, and roll number. Contact your school.');
  }
  if (matches.length && studentId && String(studentId).trim() !== String(matches[0].studentId).trim()) {
    throw new Error('The student record has changed. Look up the student again before paying.');
  }
  return { student: matches[0] || null };
}

function currentSchoolYearStart_() {
  var year = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'));
  var month = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'M'));
  return month >= 12 ? year : year - 1;
}

function yearMonth_(value) {
  var match = String(value || '').match(/^(\d{4})-(\d{2})/);
  if (!match) return null;
  var year = Number(match[1]);
  var month = Number(match[2]);
  return month >= 1 && month <= 12 ? { year: year, month: month } : null;
}

function monthPeriod_(year, month) {
  return year + '-' + ('0' + month).slice(-2);
}

function studentAdmissionYearStart_(student) {
  var admitted = yearMonth_(student.admissionDate);
  if (!admitted) return studentFeeDueYearStart_();
  if (admitted.year * 12 + admitted.month >= 2027 * 12 + 3) {
    return admitted.month >= 3 ? admitted.year : admitted.year - 1;
  }
  return admitted.month >= 12 ? admitted.year : admitted.year - 1;
}

function studentFeeDueYearStart_() {
  var year = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'));
  var month = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'M'));
  if (year * 12 + month >= 2027 * 12 + 3) return month >= 3 ? year : year - 1;
  return currentSchoolYearStart_();
}

function studentMonthlyStart_(student, fallbackYear) {
  var admitted = yearMonth_(student.admissionDate) || { year: fallbackYear, month: fallbackYear >= 2027 ? 4 : 12 };
  var start = admitted.year * 12 + admitted.month;
  if (admitted.month === 3 && admitted.year >= 2027) start += 1;
  return Math.max(start, 2027 * 12 + 4);
}

function studentFeeDate_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function studentMonthlyFine_(period, dateText) {
  var periodMatch = /^(\d{4})-(\d{2})$/.exec(String(period || ''));
  var dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText || ''));
  if (!periodMatch || !dateMatch) throw new Error('A valid fee period and payment date are required to calculate the fine.');
  var year = Number(periodMatch[1]);
  var month = Number(periodMatch[2]);
  var date = new Date(Date.UTC(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3])));
  if (month < 1 || month > 12 || !isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dateText) throw new Error('The bank transaction date is invalid.');
  if (year * 12 + month < 2027 * 12 + 4) return 0;
  var firstLateDay = Date.UTC(year, month, 1);
  return Math.max(0, Math.floor((date.getTime() - firstLateDay) / 86400000) + 1) * 5;
}

function studentMonthlyBankAmount_(utr, period, baseAmount, schoolKey, context) {
  var key = normalizeUtrValue_(utr);
  var candidates = (context.byUtr[key] || []).filter(function (transaction) {
    return transaction.type === 'credit' && transactionSchoolMatches_(transaction.school, schoolKey);
  });
  if (!candidates.length) throw new Error('The bank transaction is not available yet. Ask the school to import the statement, then submit the UTR again.');
  if (candidates.length !== 1) throw new Error('The bank transaction is ambiguous. Contact the school before paying again.');
  var transaction = candidates[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transaction.date || '') || transaction.date > studentFeeDate_()) {
    throw new Error('The bank transaction date is missing or invalid. Contact the school before paying again.');
  }
  var fine = studentMonthlyFine_(period, transaction.date);
  var total = Math.round((Number(baseAmount) + fine) * 100) / 100;
  if (transaction.amount !== Math.round(total * 100)) throw new Error('The bank amount does not match the fee and fine for its payment date. Contact the school before paying again.');
  if (transactionMatchStatus_(utr, total, context, '', schoolKey) !== 'MATCHED') {
    throw new Error('The bank transaction is already used or cannot be matched. Contact the school before paying again.');
  }
  return { amount: total, fine: fine };
}

function studentMonthlyEnd_() {
  var year = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'));
  var month = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'M'));
  if (year * 12 + month >= 2027 * 12 + 3) {
    var sessionStart = month >= 3 ? year : year - 1;
    return (sessionStart + 1) * 12 + 3;
  }
  return (currentSchoolYearStart_() + 1) * 12 + 11;
}

function admissionCoversFirstStudentSession_(student, schoolYearStart) {
  var admitted = yearMonth_(student.admissionDate);
  return Boolean(admitted && admitted.year * 12 + admitted.month >= 2027 * 12 + 3 &&
    schoolYearStart === studentAdmissionYearStart_(student));
}

function studentPeriodExists_(student, feeType, period) {
  var verified = getVerifiedPaymentSheet_();
  if (verified.getLastRow() > 1) {
    var paidRows = verified.getRange(2, 1, verified.getLastRow() - 1, VERIFIED_PAYMENT_HEADERS.length).getDisplayValues();
    var hasPaid = paidRows.some(function (row) {
      if (row[2] !== student.studentId || row[7] !== period) return false;
      return feeType === 'yearly'
        ? row[8] === 'yearly' || row[8] === 'admission'
        : row[8] === feeType;
    });
    if (hasPaid) return true;
  }
  var pending = getFeePaymentSheet_();
  if (pending.getLastRow() > 1) {
    var pendingRows = pending.getRange(2, 1, pending.getLastRow() - 1, FEE_PAYMENT_HEADERS.length).getDisplayValues();
    return pendingRows.some(function (row) {
      if (row[3] !== student.studentId || row[8] !== period) return false;
      if (feeType === 'yearly' && row[9] !== 'yearly') return false;
      if (feeType === 'monthly' && row[9] !== 'monthly') return false;
      return ['REJECTED', 'REFUNDED'].indexOf(row[14]) < 0;
    });
  }
  return false;
}

function validateStudentFeePeriod_(student, feeType, period) {
  var nowYear = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'));
  var nowMonth = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'M'));
  var currentStart = studentFeeDueYearStart_();
  var firstYear = studentAdmissionYearStart_(student);
  if (feeType === 'monthly') {
    var month = yearMonth_(period);
    if (!month || month.year < 2000 || month.year > nowYear + 1) throw new Error('Choose a valid monthly fee period.');
    var periodNumber = month.year * 12 + month.month;
    var admissionNumber = studentMonthlyStart_(student, firstYear);
    var endNumber = studentMonthlyEnd_();
    if (periodNumber < admissionNumber || periodNumber > endNumber) {
      throw new Error('That monthly fee period is outside the student’s current fee cycle.');
    }
    if (periodNumber > nowYear * 12 + nowMonth && month.year > currentStart + 1) {
      throw new Error('That monthly fee period is too far in the future.');
    }
    return;
  }
  if (feeType === 'yearly') {
    var match = String(period || '').match(/^(\d{4})-(\d{4})$/);
    if (!match || Number(match[2]) !== Number(match[1]) + 1) throw new Error('Choose a valid yearly fee period.');
    var startYear = Number(match[1]);
    if (startYear < firstYear || startYear > currentStart) throw new Error('That yearly fee period is not currently payable.');
    if (admissionCoversFirstStudentSession_(student, startYear)) throw new Error('The admission fee covers the first session; no yearly fee is due.');
    return;
  }
  throw new Error('Choose a monthly or yearly fee period.');
}

function feeDashboardForStudent_(student) {
  var feeOptions = feeOptionsForSource_(SCHOOL_FEE_SOURCES[student.schoolKey]);
  var classFee = feeOptions.find(function (option) { return classKey_(option.className) === classKey_(student.className); });
  if (!classFee) throw new Error('The student’s class is not configured in the school fee structure.');
  var currentStart = studentFeeDueYearStart_();
  var nowYear = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'));
  var nowMonth = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'M'));
  var currentMonthNumber = nowYear * 12 + nowMonth;
  var admission = yearMonth_(student.admissionDate);
  var firstPeriod = admission ? admission.year * 12 + admission.month : studentMonthlyStart_(student, currentStart);
  var lastPeriod = studentMonthlyEnd_();
  var verifiedRows = getVerifiedPaymentSheet_().getLastRow() > 1
    ? getVerifiedPaymentSheet_().getRange(2, 1, getVerifiedPaymentSheet_().getLastRow() - 1, VERIFIED_PAYMENT_HEADERS.length).getDisplayValues()
    : [];
  var paymentRows = getFeePaymentSheet_().getLastRow() > 1
    ? getFeePaymentSheet_().getRange(2, 1, getFeePaymentSheet_().getLastRow() - 1, FEE_PAYMENT_HEADERS.length).getDisplayValues()
    : [];
  var paid = {};
  verifiedRows.forEach(function (row) {
    if (row[2] === student.studentId) paid[row[8] + '|' + row[7]] = row;
  });
  var matchTransaction = createTransactionMatcher_();
  var pending = {};
  var paymentDetails = {};
  paymentRows.forEach(function (row) {
    if (row[3] === student.studentId && row[0]) paymentDetails[row[0]] = row;
    if (row[3] !== student.studentId || ['REJECTED', 'REFUNDED'].indexOf(row[14]) >= 0) return;
    if (row[14] !== 'VERIFIED / PAID') {
      pending[row[9] + '|' + row[8]] = {
        status: row[14], amount: row[10], baseFee: row[19], fine: row[20],
        matchingStatus: matchTransaction(row[11], row[13], row[10], row[0], row[5])
      };
    }
  });
  if (!admission) {
    verifiedRows.forEach(function (row) {
      var period = row[2] === student.studentId && row[8] === 'monthly' ? yearMonth_(row[7]) : null;
      if (period && period.year >= 2000) firstPeriod = Math.min(firstPeriod, period.year * 12 + period.month);
    });
    paymentRows.forEach(function (row) {
      var period = row[3] === student.studentId && row[9] === 'monthly' &&
        ['REJECTED', 'REFUNDED'].indexOf(row[14]) < 0 ? yearMonth_(row[8]) : null;
      if (period && period.year >= 2000) firstPeriod = Math.min(firstPeriod, period.year * 12 + period.month);
    });
  }

  var monthlyDues = [];
  var today = studentFeeDate_();
  for (var periodNumber = firstPeriod; !student.monthlyFeeExempt && classFee.monthlyFee != null && classFee.monthlyFee > 0 && periodNumber <= lastPeriod; periodNumber += 1) {
    var year = Math.floor((periodNumber - 1) / 12);
    var month = ((periodNumber - 1) % 12) + 1;
    var period = monthPeriod_(year, month);
    var key = 'monthly|' + period;
    var isPaid = Boolean(paid['monthly|' + period]);
    var pendingPayment = pending[key];
    if (periodNumber < studentMonthlyStart_(student, currentStart) && !isPaid && !pendingPayment) continue;
    var paidRow = paid['monthly|' + period];
    var paidPayment = paidRow && paymentDetails[paidRow[0]];
    var recordedBase = paidPayment ? paidPayment[19] : pendingPayment ? pendingPayment.baseFee : '';
    var recordedFine = paidPayment ? paidPayment[20] : pendingPayment ? pendingPayment.fine : '';
    var baseFee = isPaid || pendingPayment ? (recordedBase === '' || recordedBase == null ? null : Number(recordedBase)) : classFee.monthlyFee;
    var fine = isPaid || pendingPayment ? (recordedFine === '' || recordedFine == null ? null : Number(recordedFine)) : studentMonthlyFine_(period, today);
    monthlyDues.push({
      period: period,
      feeType: 'monthly',
      amount: isPaid ? Number(paidRow[9]) || 0 : pendingPayment ? Number(pendingPayment.amount) || 0 : Math.round((Number(baseFee) + fine) * 100) / 100,
      baseFee: baseFee,
      lateFine: fine,
      lateDays: fine == null ? null : fine / 5,
      status: isPaid ? 'PAID' : pendingPayment ? pendingPayment.status : periodNumber > currentMonthNumber ? 'UPCOMING' : 'DUE',
      matchingStatus: pendingPayment ? pendingPayment.matchingStatus : ''
    });
  }

  var yearlyDues = [];
  if (classFee.yearlyFee != null && classFee.yearlyFee > 0) {
    var firstYear = studentAdmissionYearStart_(student);
    for (var schoolYearStart = firstYear; schoolYearStart <= currentStart + 1; schoolYearStart += 1) {
      var schoolYear = schoolYearStart + '-' + (schoolYearStart + 1);
      var annualKey = 'yearly|' + schoolYear;
      var admissionKey = 'admission|' + schoolYear;
      var admissionPayment = paid[admissionKey];
      var admissionCoversYearly = admissionPayment && Math.round((Number(admissionPayment[9]) || 0) * 100) === Math.round(classFee.yearlyFee * 100);
      var isAnnualPaid = Boolean(paid[annualKey] || admissionCoversYearly);
      var annualPending = pending[annualKey];
      if (admissionCoversFirstStudentSession_(student, schoolYearStart) && !paid[annualKey] && !annualPending) continue;
      yearlyDues.push({
        period: schoolYear,
        feeType: 'yearly',
        amount: classFee.yearlyFee,
        status: isAnnualPaid ? 'PAID' : annualPending ? annualPending.status : schoolYearStart > currentStart ? 'UPCOMING' : 'DUE',
        matchingStatus: annualPending ? annualPending.matchingStatus : ''
      });
    }
  }
  var history = verifiedRows.filter(function (row) { return row[2] === student.studentId; }).reverse().map(function (row) {
    return {
      period: row[7],
      feeType: row[8],
      amount: Number(row[9]) || 0,
      method: row[10],
      paidDate: row[12],
      receiptId: row[1]
    };
  });
  var outstanding = monthlyDues.concat(yearlyDues).filter(function (due) {
    return due.status !== 'PAID' && due.status !== 'UPCOMING';
  }).reduce(function (sum, due) { return sum + Number(due.amount || 0); }, 0);
  return {
    ok: true,
    student: {
      studentId: student.studentId,
      rollNumber: student.rollNumber,
      schoolKey: student.schoolKey,
      schoolName: student.schoolName,
      fullName: student.fullName,
      className: student.className,
      isPrayasStudent: Boolean(student.isPrayasStudent),
      monthlyFeeExempt: Boolean(student.monthlyFeeExempt),
      admissionFeeExempt: Boolean(student.admissionFeeExempt)
    },
    monthlyDues: monthlyDues,
    yearlyDues: yearlyDues,
    paymentHistory: history,
    outstandingAmount: Math.round(outstanding * 100) / 100
  };
}

function studentFeeDashboard_(payload) {
  var match = findVerifiedStudentByRoll_(payload.rollNumber, payload.school, payload.className);
  if (match.ambiguousSchools) return { ok: true, ambiguousSchools: match.ambiguousSchools };
  if (match.ambiguousClasses) return { ok: true, ambiguousClasses: true };
  if (!match.student) return { ok: true, found: false, message: 'Student not found or not yet verified.' };
  var result = feeDashboardForStudent_(match.student);
  result.found = true;
  return result;
}

function createStudentFeePaymentIntent_(payload) {
  var studentResult = findVerifiedStudentByRoll_(payload.rollNumber, payload.school, payload.className, payload.studentId);
  if (studentResult.ambiguousSchools || studentResult.ambiguousClasses) throw new Error('Select your school and class to distinguish students with the same roll number.');
  var student = studentResult.student;
  if (!student) throw new Error('Student not found or not yet verified.');
  var feeType = String(payload.feeType || '').trim().toLowerCase();
  if (feeType === 'monthly' && student.monthlyFeeExempt) throw new Error('This student is approved as a Prayas Student and does not have a monthly fee due.');
  var period = requiredText_(payload.period, 'Fee period', 16);
  validateStudentFeePeriod_(student, feeType, period);
  if (studentPeriodExists_(student, feeType, period)) throw new Error('A payment is already recorded or pending for this fee period.');
  var method = String(payload.paymentMethod || '').trim();
  if (['Google Pay', 'PhonePe', 'Paytm', 'UPI'].indexOf(method) < 0) throw new Error('Choose a valid UPI payment method.');
  var quote = quoteNativeFee_(student.schoolKey, student.className, feeType);
  var baseFee = quote.amount;
  var fine = feeType === 'monthly' ? studentMonthlyFine_(period, studentFeeDate_()) : 0;
  quote.amount = Math.round((Number(baseFee) + fine) * 100) / 100;
  var ids = readUpiIds_();
  var upiId = String(ids[SCHOOL_FEE_SOURCES[student.schoolKey].upiKey] || '').trim();
  if (!/^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$/.test(upiId)) {
    throw new Error('The UPI ID for ' + student.schoolName + ' is not configured correctly.');
  }
  var paymentReference = 'PAC-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
  CacheService.getScriptCache().put('student-fee-intent:' + paymentReference, JSON.stringify({
    studentId: student.studentId,
    rollNumber: student.rollNumber,
    schoolKey: student.schoolKey,
    className: quote.className,
    feeType: feeType,
    period: period,
    amount: quote.amount,
    baseFee: baseFee,
    paymentMethod: method
  }), ADMISSIONS_SESSION_TTL_SECONDS);
  return {
    ok: true, student: student.fullName, schoolName: student.schoolName,
    className: quote.className, feeType: feeType, period: period,
    amount: quote.amount, baseFee: baseFee, lateFine: fine, paymentMethod: method, upiId: upiId,
    paymentReference: paymentReference
  };
}

function submitStudentFeePayment_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getFeePaymentSheet_();
    getPaymentAuditSheet_();
    var submissionId = requiredText_(payload.submissionId, 'Submission ID', 80);
    if (!/^[A-Za-z0-9-]{20,80}$/.test(submissionId)) throw new Error('Reload the payment form and try again.');
    var existingRow = findCellRow_(sheet, 2, submissionId);
    if (existingRow) {
      var existing = sheet.getRange(existingRow, 1, 1, FEE_PAYMENT_HEADERS.length).getDisplayValues()[0];
      return { ok: true, duplicate: true, paymentId: existing[0], paymentStatus: existing[14] };
    }
    var studentResult = findVerifiedStudentByRoll_(payload.rollNumber, payload.school, payload.className, payload.studentId);
    if (studentResult.ambiguousSchools || studentResult.ambiguousClasses) throw new Error('Select your school and class to distinguish students with the same roll number.');
    var student = studentResult.student;
    if (!student) throw new Error('Student not found or not yet verified.');
    var feeType = String(payload.feeType || '').trim().toLowerCase();
    var period = requiredText_(payload.period, 'Fee period', 16);
    validateStudentFeePeriod_(student, feeType, period);
    if (studentPeriodExists_(student, feeType, period)) throw new Error('A payment is already recorded or pending for this fee period.');
    var quote = quoteNativeFee_(student.schoolKey, student.className, feeType);
    var baseFee = Number(quote.amount);
    var fine = feeType === 'monthly' ? studentMonthlyFine_(period, studentFeeDate_()) : 0;
    quote.amount = Math.round((baseFee + fine) * 100) / 100;
    var method = requiredText_(payload.paymentMethod, 'Payment method', 30);
    var paymentReference = '';
    var utr = '';
    var paymentStatus = '';
    var matchStatus = 'PENDING VERIFICATION';
    if (method === 'Cash') {
      if (feeType === 'monthly' && (payload.amount == null || !Number.isFinite(Number(payload.amount)) || Number(payload.amount) !== quote.amount)) {
        throw new Error('The payable amount has changed. Reload the fee dashboard before submitting the cash request.');
      }
      paymentStatus = 'CASH – PENDING COLLECTION';
      matchStatus = 'NOT APPLICABLE';
    } else {
      if (['Google Pay', 'PhonePe', 'Paytm', 'UPI'].indexOf(method) < 0) throw new Error('Choose a valid payment method.');
      paymentReference = requiredText_(payload.paymentReference, 'Payment reference', 40);
      if (!/^PAC-[A-F0-9]{32}$/.test(paymentReference)) throw new Error('Start a new payment request before submitting.');
      var rawIntent = CacheService.getScriptCache().get('student-fee-intent:' + paymentReference);
      if (!rawIntent) throw new Error('The payment request has expired. Create a new payment request.');
      var intent = JSON.parse(rawIntent);
      if (intent.studentId !== student.studentId || intent.schoolKey !== student.schoolKey ||
        intent.className !== quote.className || intent.feeType !== feeType || intent.period !== period ||
        intent.paymentMethod !== method || (feeType === 'monthly' ? Number(intent.baseFee) !== baseFee : Number(intent.amount) !== Number(quote.amount))) {
        throw new Error('The payment request does not match the student, fee period, amount, or payment method.');
      }
      utr = validateUtr_(payload.utr);
      ensureUniqueUtr_(utr, 0);
      var transactionContext = getTransactionMatchContext_();
      if (feeType === 'monthly' && period >= '2027-04') {
        var bankAmount = studentMonthlyBankAmount_(utr, period, baseFee, student.schoolKey, transactionContext);
        quote.amount = bankAmount.amount;
        fine = bankAmount.fine;
      }
      matchStatus = transactionMatchStatus_(utr, quote.amount, transactionContext, '', student.schoolKey);
      paymentStatus = 'PENDING VERIFICATION';
    }
    var paymentId = 'FEE-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
    sheet.appendRow([
      paymentId, safeSheetText_(submissionId), getTimestamp(), student.studentId,
      student.rollNumber, student.schoolKey, safeSheetText_(student.schoolName),
      safeSheetText_(student.className), period, feeType, quote.amount,
      safeSheetText_(method), safeSheetText_(paymentReference), safeSheetText_(utr),
      paymentStatus, matchStatus, '', '', '', feeType === 'monthly' ? baseFee : '', feeType === 'monthly' ? fine : ''
    ]);
    appendPaymentAudit_(paymentId, 'PUBLIC', 'FEE_PAYMENT_SUBMITTED', 'Payment Status', '', paymentStatus);
    return {
      ok: true, duplicate: false, paymentId: paymentId, paymentStatus: paymentStatus,
      matchingStatus: matchStatus, amount: quote.amount, period: period
    };
  } finally {
    lock.releaseLock();
  }
}

function appendPaymentAudit_(paymentId, adminUser, action, field, previousValue, newValue) {
  getPaymentAuditSheet_().appendRow([
    safeSheetText_(paymentId), getTimestamp(), safeSheetText_(adminUser || 'PUBLIC'),
    safeSheetText_(action), safeSheetText_(field || ''),
    safeSheetText_(previousValue || ''), safeSheetText_(newValue || '')
  ]);
}

function verifiedStudentNames_() {
  var names = {};
  var sheet = getVerifiedStudentSheet_();
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, VERIFIED_STUDENT_HEADERS.length).getDisplayValues().forEach(function (row) {
      names[row[0]] = row[4];
    });
  }
  return names;
}

function listFeePayments_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var sheet = getFeePaymentSheet_();
  var matchTransaction = createTransactionMatcher_();
  var names = verifiedStudentNames_();
  var rows = sheet.getLastRow() > 1
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, FEE_PAYMENT_HEADERS.length).getDisplayValues()
    : [];
  var schoolFilter = String(payload.school || '').trim().toLowerCase();
  var search = String(payload.search || '').trim().toLowerCase();
  var statusFilter = String(payload.paymentStatus || '').trim().toLowerCase();
  var matchFilter = String(payload.matchingStatus || '').trim().toLowerCase();
  var classFilter = String(payload.className || '').trim().toLowerCase();
  var payments = rows.filter(function (row) {
    if (!row[0]) return false;
    if (admin.role !== 'superadmin' && row[5] !== admin.school) return false;
    if (admin.role === 'superadmin' && schoolFilter && row[5] !== schoolFilter) return false;
    var matchStatus = matchTransaction(row[11], row[13], row[10], row[0], row[5]);
    var name = names[row[3]] || '';
    var searchable = [row[0], row[3], row[4], name, row[13], row[8]].join(' ').toLowerCase();
    return (!statusFilter || String(row[14]).toLowerCase() === statusFilter) &&
      (!matchFilter || matchStatus.toLowerCase() === matchFilter) &&
      (!classFilter || String(row[7]).toLowerCase().indexOf(classFilter) >= 0) &&
      (!search || searchable.indexOf(search) >= 0);
  }).map(function (row) {
    var record = {};
    FEE_PAYMENT_HEADERS.forEach(function (header, index) { record[header] = row[index] || ''; });
    record['Student Name'] = names[row[3]] || '';
    record['Transaction Matching Status'] = matchTransaction(row[11], row[13], row[10], row[0], row[5]);
    return record;
  }).reverse();
  return { ok: true, payments: payments.slice(0, 1000), truncated: payments.length > 1000 };
}

function feePaymentHistory_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var paymentId = requiredText_(payload.paymentId, 'Payment ID', 80);
  var sheet = getFeePaymentSheet_();
  var rowNumber = findCellRow_(sheet, 1, paymentId);
  if (!rowNumber) throw new Error('Fee payment not found.');
  var row = sheet.getRange(rowNumber, 1, 1, FEE_PAYMENT_HEADERS.length).getDisplayValues()[0];
  if (admin.role !== 'superadmin' && row[5] !== admin.school) {
    throw new Error('You can only view payment history for your authorised school.');
  }
  var audit = getPaymentAuditSheet_();
  var history = audit.getLastRow() > 1
    ? audit.getRange(2, 1, audit.getLastRow() - 1, PAYMENT_AUDIT_HEADERS.length).getDisplayValues()
      .filter(function (entry) { return entry[0] === paymentId; })
    : [];
  return {
    ok: true,
    history: history.reverse().map(function (entry) {
      return { timestamp: entry[1], adminUser: entry[2], action: entry[3], field: entry[4], previousValue: entry[5], newValue: entry[6] };
    })
  };
}

function verifiedFeePeriodExists_(studentId, feeType, period) {
  var sheet = getVerifiedPaymentSheet_();
  if (sheet.getLastRow() < 2) return false;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, VERIFIED_PAYMENT_HEADERS.length).getDisplayValues();
  return rows.some(function (row) {
    if (row[2] !== studentId || row[7] !== period) return false;
    return feeType === 'yearly'
      ? row[8] === 'yearly' || row[8] === 'admission'
      : row[8] === feeType;
  });
}

function updateFeePayment_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var paymentId = requiredText_(payload.paymentId, 'Payment ID', 80);
  var action = String(payload.updateType || '').trim();
  if (['approve-fee-payment', 'reject-fee-payment'].indexOf(action) < 0) {
    throw new Error('Choose a valid fee payment action.');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getFeePaymentSheet_();
    getPaymentAuditSheet_();
    var rowNumber = findCellRow_(sheet, 1, paymentId);
    if (!rowNumber) throw new Error('Fee payment not found.');
    var row = sheet.getRange(rowNumber, 1, 1, FEE_PAYMENT_HEADERS.length).getValues()[0];
    if (admin.role !== 'superadmin' && row[5] !== admin.school) {
      throw new Error('You can only update fee payments for your authorised school.');
    }
    if (action === 'reject-fee-payment') {
      if (row[14] === 'VERIFIED / PAID') throw new Error('A verified payment cannot be rejected.');
      if (row[14] === 'REJECTED') return { ok: true, unchanged: true, paymentStatus: row[14] };
      row[14] = 'REJECTED';
      row[16] = getTimestamp();
      row[17] = safeSheetText_(admin.username);
      sheet.getRange(rowNumber, 15, 1, 5).setValues([row.slice(14, 19)]);
      appendPaymentAudit_(paymentId, admin.username, action, 'Payment Status', 'PENDING VERIFICATION', 'REJECTED');
      return { ok: true, paymentId: paymentId, paymentStatus: 'REJECTED' };
    }

    var verifiedSheet = getVerifiedPaymentSheet_();
    var existingVerifiedRow = findCellRow_(verifiedSheet, 1, paymentId);
    var receiptId = '';
    if (existingVerifiedRow) {
      receiptId = String(verifiedSheet.getRange(existingVerifiedRow, 2).getDisplayValue() || '');
    } else {
      if (row[14] === 'REJECTED' || row[14] === 'REFUNDED') throw new Error('Rejected or refunded payments cannot be approved.');
      if (row[11] === 'Cash') {
        if (row[14] !== 'CASH – PENDING COLLECTION') throw new Error('Only a pending cash payment can be confirmed and approved.');
      } else {
        var transactionContext = getTransactionMatchContext_();
        var matchStatus = transactionMatchStatus_(row[13], row[10], transactionContext, paymentId, row[5]);
        if (matchStatus !== 'MATCHED') {
          throw new Error('A single unused credit transaction must match both UTR and exact amount before approval.');
        }
        if (row[9] === 'monthly' && row[8] >= '2027-04' && row[19] !== '' && row[20] !== '') {
          var bankAmount = studentMonthlyBankAmount_(row[13], row[8], Number(row[19]), row[5], transactionContext);
          if (bankAmount.amount !== Number(row[10]) || bankAmount.fine !== Number(row[20])) {
            throw new Error('The bank date no longer matches the recorded monthly fee and fine.');
          }
        }
        row[15] = matchStatus;
      }
      if (verifiedFeePeriodExists_(row[3], row[9], row[8])) {
        throw new Error('Another verified payment already covers this student and fee period.');
      }
      receiptId = 'RCP-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
      verifiedSheet.appendRow([
        paymentId, receiptId, row[3], row[4], row[5], row[6], row[7], row[8],
        row[9], Number(row[10]) || 0, row[11], row[13], getTimestamp(),
        admin.username, ''
      ]);
    }
    var oldStatus = row[14];
    row[14] = 'VERIFIED / PAID';
    row[16] = getTimestamp();
    row[17] = safeSheetText_(admin.username);
    row[18] = receiptId;
    if (row[11] === 'Cash') row[15] = 'NOT APPLICABLE';
    sheet.getRange(rowNumber, 15, 1, 5).setValues([row.slice(14, 19)]);
    appendPaymentAudit_(paymentId, admin.username, action, 'Payment Status', oldStatus, row[14]);
    return { ok: true, paymentId: paymentId, paymentStatus: row[14], receiptId: receiptId };
  } finally {
    lock.releaseLock();
  }
}

function admissionUsers_() {
  var raw = PropertiesService.getScriptProperties().getProperty(ADMISSIONS_ADMINS_PROPERTY);
  if (!raw) return [];
  var users;
  try {
    users = JSON.parse(raw);
  } catch (error) {
    throw new Error('Admin account configuration is invalid.');
  }
  if (!Array.isArray(users)) throw new Error('Admin account configuration is invalid.');
  return users;
}

function admissionPasswordHash_(password, salt) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(salt) + ':' + String(password), Utilities.Charset.UTF_8);
  return bytes.map(function (value) {
    var byte = value < 0 ? value + 256 : value;
    return ('0' + byte.toString(16)).slice(-2);
  }).join('');
}

function secureStringEquals_(left, right) {
  var a = String(left || '');
  var b = String(right || '');
  if (a.length !== b.length) return false;
  var difference = 0;
  for (var i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

function admissionAdminState_() {
  var users = admissionUsers_();
  return {
    ok: true,
    needsBootstrap: users.length === 0,
    bootstrapConfigured: Boolean(PropertiesService.getScriptProperties().getProperty(ADMISSIONS_BOOTSTRAP_PROPERTY))
  };
}

function createAdmissionAdminSession_(user) {
  var token = Utilities.getUuid() + Utilities.getUuid();
  var schoolId = user.school || '';
  var safeUser = {
    username: user.username,
    displayName: user.displayName || user.username,
    role: user.role,
    school: schoolId,
    schoolName: newsSchoolForId_(schoolId) ? newsSchoolForId_(schoolId).name : ''
  };
  CacheService.getScriptCache().put('admissions-session:' + token, JSON.stringify(safeUser), ADMISSIONS_SESSION_TTL_SECONDS);
  return { ok: true, token: token, user: safeUser };
}

function bootstrapAdmissionAdmin_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (admissionUsers_().length) throw new Error('Initial admin setup has already been completed.');
    var properties = PropertiesService.getScriptProperties();
    var expectedToken = properties.getProperty(ADMISSIONS_BOOTSTRAP_PROPERTY);
    if (!expectedToken) throw new Error('Set the one-time setup token in Apps Script properties before creating the first admin.');
    if (!secureStringEquals_(payload.setupToken, expectedToken)) throw new Error('The setup token is incorrect.');
    var username = requiredText_(payload.username, 'Admin username', 64).toLowerCase();
    var password = requiredText_(payload.password, 'Admin password', 128);
    if (!/^[a-z0-9._-]{3,64}$/.test(username)) throw new Error('Use 3–64 letters, numbers, dots, underscores, or hyphens for the username.');
    if (password.length < 12) throw new Error('Admin passwords must be at least 12 characters.');
    var salt = Utilities.getUuid();
    var user = { username: username, displayName: username, role: 'superadmin', school: '', salt: salt, passwordHash: admissionPasswordHash_(password, salt) };
    properties.setProperty(ADMISSIONS_ADMINS_PROPERTY, JSON.stringify([user]));
    properties.deleteProperty(ADMISSIONS_BOOTSTRAP_PROPERTY);
    return createAdmissionAdminSession_(user);
  } finally {
    lock.releaseLock();
  }
}

function loginAdmissionAdmin_(payload) {
  var username = String(payload.username || '').trim().toLowerCase();
  var password = String(payload.password || '');
  if (!username || !password) throw new Error('Enter your admin username and password.');
  var cache = CacheService.getScriptCache();
  var attemptKey = 'admissions-login-attempts:' + admissionPasswordHash_(username, 'login-rate');
  var attempts = Number(cache.get(attemptKey) || 0);
  if (attempts >= 5) throw new Error('Too many login attempts. Wait 15 minutes and try again.');
  var user = admissionUsers_().find(function (entry) { return String(entry.username || '').toLowerCase() === username; });
  var valid = user && user.salt && user.passwordHash &&
    secureStringEquals_(admissionPasswordHash_(password, user.salt), user.passwordHash);
  if (!valid) {
    cache.put(attemptKey, String(attempts + 1), 900);
    throw new Error('Invalid admin username or password.');
  }
  cache.remove(attemptKey);
  return createAdmissionAdminSession_(user);
}

function admissionAdminForToken_(token) {
  if (!token) throw new Error('Sign in to manage applications.');
  var raw = CacheService.getScriptCache().get('admissions-session:' + token);
  if (!raw) throw new Error('Admin session expired. Sign in again.');
  return JSON.parse(raw);
}

function logoutAdmissionAdmin_(payload) {
  if (payload.token) CacheService.getScriptCache().remove('admissions-session:' + payload.token);
  return { ok: true };
}

function createSchoolAdmin_(payload) {
  var actor = admissionAdminForToken_(payload.token);
  if (actor.role !== 'superadmin') throw new Error('Only the Super Admin can create school admin accounts.');
  var username = requiredText_(payload.username, 'Admin username', 64).toLowerCase();
  var password = requiredText_(payload.password, 'Admin password', 128);
  var school = String(payload.school || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,64}$/.test(username)) throw new Error('Use 3–64 letters, numbers, dots, underscores, or hyphens for the username.');
  if (password.length < 12) throw new Error('Admin passwords must be at least 12 characters.');
  if (!Object.prototype.hasOwnProperty.call(SCHOOL_FEE_SOURCES, school) && ['chitrakala', 'book-rally', 'computer', 'sangeet', 'publications', 'amar-pathar', 'kabya'].indexOf(school) < 0) throw new Error('Choose a valid institution for this admin.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var users = admissionUsers_();
    if (users.some(function (user) { return String(user.username || '').toLowerCase() === username; })) {
      throw new Error('That admin username already exists.');
    }
    getAdmissionAuditSheet_();
    var salt = Utilities.getUuid();
    users.push({
      username: username,
      displayName: requiredText_(payload.displayName || username, 'Display name', 80),
      role: school === 'chitrakala' ? 'chitrakala-admin' : school === 'book-rally' ? 'book-rally-admin' : school === 'computer' ? 'computer-admin' : school === 'sangeet' ? 'sangeet-admin' : school === 'publications' ? 'publications-admin' : school === 'amar-pathar' ? 'amar-pathar-admin' : school === 'kabya' ? 'kabya-admin' : 'school-admin',
      school: school,
      salt: salt,
      passwordHash: admissionPasswordHash_(password, salt)
    });
    PropertiesService.getScriptProperties().setProperty(ADMISSIONS_ADMINS_PROPERTY, JSON.stringify(users));
    appendAdmissionAudit_('ADMIN:' + username, actor.username, 'CREATE_SCHOOL_ADMIN', 'Admin', '', school);
    return { ok: true, username: username, school: school };
  } finally {
    lock.releaseLock();
  }
}

var BOOK_RALLY_WORKBOOK_PROPERTY = 'PRAYAS_BOOK_RALLY_SPREADSHEET_ID';
var BOOK_RALLY_BOOK_HEADERS = ['Book ID', 'Book Name', 'Author', 'Description', 'Rate', 'Available Qty', 'Book Image', 'PDF Link'];
var BOOK_RALLY_LEDGER_HEADERS = ['Entry ID', 'Submission ID', 'Date', 'Type', 'Party', 'Description', 'Amount', 'Recorded By'];
var TRADING_ORDER_AUDIT_HEADERS = ['Order ID', 'Date', 'Admin', 'Previous Status', 'New Status'];
var PUBLICATION_PRINT_REQUEST_HEADERS = [
  'Request ID', 'Submission ID', 'Submitted At', 'Writer Name', 'Phone', 'Email',
  'Book Name', 'Description', 'Manuscript URL', 'Requested Copies', 'Status',
  'Reviewed By', 'Reviewed At', 'Catalogue Book ID'
];
var BOOK_RALLY_CONFIG = { property: BOOK_RALLY_WORKBOOK_PROPERTY, label: 'Book Rally', school: 'book-rally', role: 'book-rally-admin', prefix: 'BR-', supplier: true, catalogue: BOOK_RALLY_BOOK_HEADERS };
var PUBLICATIONS_CONFIG = { property: 'PRAYAS_PUBLICATIONS_SPREADSHEET_ID', label: 'Publications', school: 'publications', role: 'publications-admin', prefix: 'PU-', supplier: false, catalogue: BOOK_RALLY_BOOK_HEADERS };
var AMAR_PATHAR_CONFIG = { property: 'PRAYAS_AMAR_PATHAR_SPREADSHEET_ID', label: 'Amar Pathar', school: 'amar-pathar', role: 'amar-pathar-admin', prefix: 'AP-', supplier: true, catalogue: ['Item ID', 'Item Name', 'Category', 'Description', 'Rate', 'Available Qty', 'Item Image', 'Detail Link'] };

function tradingSheet_(config, name, headers) {
  return institutionSheet_(config.property, config.label, name, headers);
}

function institutionWorkbook_(property, label) {
  var properties = PropertiesService.getScriptProperties();
  var id = properties.getProperty(property);
  var publicationProperties = ['PRAYAS_PUBLICATIONS_SPREADSHEET_ID', 'PRAYAS_PUBLICATIONS_ID'];
  if (!id && publicationProperties.indexOf(property) >= 0) {
    publicationProperties.some(function (key) {
      id = properties.getProperty(key);
      return Boolean(id);
    });
  }
  if (!id || !/^[A-Za-z0-9_-]{20,}$/.test(id)) throw new Error(label + ' workbook is not configured in Apps Script properties.');
  var otherProperties = [ADMISSIONS_SPREADSHEET_PROPERTY, 'PRAYAS_CHITRAKALA_SPREADSHEET_ID', BOOK_RALLY_WORKBOOK_PROPERTY, 'PRAYAS_COMPUTER_SPREADSHEET_ID', 'PRAYAS_SANGEET_KALA_ACADEMY_ID', 'PRAYAS_PUBLICATIONS_SPREADSHEET_ID', 'PRAYAS_AMAR_PATHAR_SPREADSHEET_ID', 'PRAYAS_KABYA_SPREADSHEET_ID'];
  if (publicationProperties.indexOf(property) >= 0) {
    otherProperties = otherProperties.filter(function (key) { return publicationProperties.indexOf(key) < 0; });
  } else {
    otherProperties = otherProperties.concat(['PRAYAS_PUBLICATIONS_SPREADSHEET_ID', 'PRAYAS_PUBLICATIONS_ID']);
  }
  if (otherProperties.some(function (key) { return key !== property && properties.getProperty(key) === id; })) {
    throw new Error(label + ' must use a separate spreadsheet from the other institutions.');
  }
  return SpreadsheetApp.openById(id);
}

function institutionSheet_(property, label, name, headers) {
  var book = institutionWorkbook_(property, label);
  var sheet = book.getSheetByName(name);
  if (!sheet) sheet = book.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else {
    var actual = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
    if (headers.some(function (header, i) { return String(actual[i] || '').trim() !== header; })) {
      throw new Error('The ' + label + ' ' + name + ' sheet has unexpected headers; correct them before continuing.');
    }
  }
  return sheet;
}

function institutionRows_(sheet) {
  return sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getDisplayValues();
}

function tradingAdmin_(token, config) {
  var admin = admissionAdminForToken_(token);
  if (admin.role !== 'superadmin' && (admin.role !== config.role || admin.school !== config.school)) {
    throw new Error('Only ' + config.label + ' admins can manage these records.');
  }
  return admin;
}

function bookRallyCatalogue_() {
  var rows = institutionRows_(tradingSheet_(BOOK_RALLY_CONFIG, 'CATALOGUE', BOOK_RALLY_CONFIG.catalogue));
  var seen = {};
  var items = rows.filter(function (row) {
    return row.some(function (value) { return String(value || '').trim(); });
  }).map(function (row) {
    var bookId = requiredText_(row[0], 'Book ID', 100);
    if (!/^[A-Za-z0-9._-]+$/.test(bookId)) throw new Error('The Book Rally catalogue contains an invalid Book ID.');
    var key = bookId.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(seen, key)) throw new Error('The Book Rally catalogue contains duplicate Book IDs.');
    seen[key] = true;
    var quantity = String(row[5] || '').trim();
    if (!/^\d+$/.test(quantity) || Number(quantity) > 1000000) {
      throw new Error('The Book Rally catalogue contains an invalid available quantity.');
    }
    return {
      'Book ID': bookId,
      'Book Name': requiredText_(row[1], 'Book name', 160),
      Author: String(row[2] || '').trim(),
      Description: String(row[3] || '').trim(),
      Rate: '₹' + bookRallyAmount_(row[4], false).toFixed(2),
      'Available Qty': quantity,
      'Book Image': String(row[6] || '').trim(),
      'PDF Link': String(row[7] || '').trim()
    };
  });
  return { ok: true, items: items };
}

function tradingRecords_(payload, config) {
  tradingAdmin_(payload.token, config);
  var orderSheet = tradingSheet_(config, 'ORDERS', WEBSITE_REQUEST_HEADERS);
  var orders = institutionRows_(orderSheet);
  if (config.school === 'book-rally') orders = refreshBookRallyPaymentStatuses_(orderSheet, orders);
  if (config.school === 'publications') orders = refreshPublicationsPaymentStatuses_(orderSheet, orders);
  return {
    ok: true,
    books: institutionRows_(tradingSheet_(config, 'CATALOGUE', config.catalogue)),
    orders: orders,
    ledger: institutionRows_(tradingSheet_(config, 'LEDGER', BOOK_RALLY_LEDGER_HEADERS)),
    printRequests: config.school === 'publications'
      ? institutionRows_(tradingSheet_(config, 'PRINT REQUESTS', PUBLICATION_PRINT_REQUEST_HEADERS))
      : []
  };
}

function publicationsCatalogue_() {
  var rows = institutionRows_(tradingSheet_(PUBLICATIONS_CONFIG, 'CATALOGUE', PUBLICATIONS_CONFIG.catalogue));
  var seen = {};
  var items = rows.filter(function (row) {
    return row.some(function (value) { return String(value || '').trim(); });
  }).map(function (row) {
    var bookId = requiredText_(row[0], 'Book ID', 100);
    var key = bookId.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(seen, key)) throw new Error('The Publications catalogue contains duplicate Book IDs.');
    seen[key] = true;
    var quantity = String(row[5] || '').trim();
    if (!/^\d+$/.test(quantity) || Number(quantity) > 1000000) throw new Error('The Publications catalogue contains an invalid available quantity.');
    return {
      'Book ID': bookId,
      'Book Name': requiredText_(row[1], 'Book name', 160),
      Author: String(row[2] || '').trim(),
      Description: String(row[3] || '').trim(),
      Rate: '₹' + bookRallyAmount_(row[4], true).toFixed(2),
      'Available Qty': quantity,
      'Book Image': String(row[6] || '').trim(),
      'PDF Link': String(row[7] || '').trim()
    };
  });
  return { ok: true, items: items };
}

function submitPublicationPrintRequest_(payload) {
  var submissionId = requiredText_(payload.submissionId, 'Submission ID', 80);
  if (!/^[A-Za-z0-9-]{20,80}$/.test(submissionId)) throw new Error('Reload the form and try again.');
  var name = requiredText_(payload.writerName, 'Writer name', 120);
  var phone = requiredText_(payload.phone, 'Phone number', 16).replace(/[\s()-]/g, '');
  if (!/^(?:\+91)?[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid Indian phone number.');
  var email = optionalText_(payload.email, 'Email', 254).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  var bookName = requiredText_(payload.bookName, 'Book name', 160);
  var description = optionalText_(payload.description, 'Description', 500);
  var manuscriptUrl = requiredText_(payload.manuscriptUrl, 'Manuscript link', 1000);
  if (!/^https:\/\/\S+$/i.test(manuscriptUrl)) throw new Error('The manuscript link must use HTTPS.');
  var requestedCopies = String(payload.requestedCopies == null ? '' : payload.requestedCopies).trim();
  if (!/^\d+$/.test(requestedCopies) || Number(requestedCopies) < 1 || Number(requestedCopies) > 100000) {
    throw new Error('Requested copies must be a whole number between 1 and 100000.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = tradingSheet_(PUBLICATIONS_CONFIG, 'PRINT REQUESTS', PUBLICATION_PRINT_REQUEST_HEADERS);
    var existingRow = findCellRow_(sheet, 2, submissionId);
    if (existingRow) {
      var existing = sheet.getRange(existingRow, 1, 1, PUBLICATION_PRINT_REQUEST_HEADERS.length).getDisplayValues()[0];
      return { ok: true, duplicate: true, requestId: existing[0], status: existing[10] };
    }
    var requestId = 'PU-R-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
    sheet.appendRow([
      requestId, submissionId, getTimestamp(), safeSheetText_(name), safeSheetText_(phone),
      safeSheetText_(email), safeSheetText_(bookName), safeSheetText_(description),
      safeSheetText_(manuscriptUrl), Number(requestedCopies), 'PENDING REVIEW', '', '', ''
    ]);
    return { ok: true, requestId: requestId, status: 'PENDING REVIEW' };
  } finally { lock.releaseLock(); }
}

function publicationsReviewPrintRequest_(payload) {
  var admin = tradingAdmin_(payload.token, PUBLICATIONS_CONFIG);
  var requestId = requiredText_(payload.requestId, 'Request ID', 80);
  var decision = String(payload.decision || '').trim();
  if (['approve', 'decline'].indexOf(decision) < 0) throw new Error('Choose approve or decline.');
  var rate = decision === 'approve' ? bookRallyAmount_(payload.rate, false) : 0;
  var quantity = decision === 'approve' ? String(payload.quantity == null ? '' : payload.quantity).trim() : '';
  if (decision === 'approve' && (!/^\d+$/.test(quantity) || Number(quantity) < 1 || Number(quantity) > 1000000)) {
    throw new Error('Available print quantity must be a whole number between 1 and 1000000.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var requests = tradingSheet_(PUBLICATIONS_CONFIG, 'PRINT REQUESTS', PUBLICATION_PRINT_REQUEST_HEADERS);
    var rowNumber = findCellRow_(requests, 1, requestId);
    if (!rowNumber) throw new Error('Print request not found.');
    var row = requests.getRange(rowNumber, 1, 1, PUBLICATION_PRINT_REQUEST_HEADERS.length).getDisplayValues()[0];
    if (row[10] === 'APPROVED' && row[13]) return { ok: true, duplicate: true, bookId: row[13] };
    if (row[10] === 'DECLINED' && decision === 'decline') return { ok: true, duplicate: true };
    if (row[10] !== 'PENDING REVIEW') throw new Error('This print request has already been reviewed.');

    var bookId = '';
    if (decision === 'approve') {
      bookId = 'PUB-' + requestId.replace(/[^A-Za-z0-9]/g, '').slice(-32).toUpperCase();
      var catalogue = tradingSheet_(PUBLICATIONS_CONFIG, 'CATALOGUE', PUBLICATIONS_CONFIG.catalogue);
      var book = [
        bookId, safeSheetText_(row[6]), safeSheetText_(row[3]), safeSheetText_(row[7]),
        rate, Number(quantity), '', safeSheetText_(row[8])
      ];
      var existingBookRow = findCellRow_(catalogue, 1, bookId);
      if (existingBookRow) catalogue.getRange(existingBookRow, 1, 1, book.length).setValues([book]);
      else catalogue.appendRow(book);
    }
    requests.getRange(rowNumber, 11, 1, 4).setValues([[
      decision === 'approve' ? 'APPROVED' : 'DECLINED',
      safeSheetText_(admin.username), getTimestamp(), bookId
    ]]);
    return { ok: true, status: decision === 'approve' ? 'APPROVED' : 'DECLINED', bookId: bookId };
  } finally { lock.releaseLock(); }
}

function amarPatharCatalogue_() {
  var rows = institutionRows_(tradingSheet_(AMAR_PATHAR_CONFIG, 'CATALOGUE', AMAR_PATHAR_CONFIG.catalogue));
  var seen = {};
  return { ok: true, items: rows.filter(function (row) { return row.some(function (value) { return String(value || '').trim(); }); }).map(function (row) {
    var id = requiredText_(row[0], 'Item ID', 100);
    requiredText_(row[1], 'Item name', 160);
    var key = id.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(seen, key)) throw new Error('The Amar Pathar catalogue contains duplicate item IDs.');
    seen[key] = true;
    if (!/^\d+$/.test(String(row[5]).trim()) || Number(row[5]) > 1000000) throw new Error('The Amar Pathar catalogue contains an invalid quantity.');
    bookRallyAmount_(row[4], true);
    return {
      'ITEM ID': row[0],
      'ITEM NAME': row[1],
      CATEGORY: row[2],
      DESCRIPTION: row[3],
      QTY: row[5],
      RATE: row[4],
      'ITEM IMAGE': row[6],
      'DETAIL LINK': row[7]
    };
  }) };
}

function tradingUpdateOrder_(payload, config) {
  var admin = tradingAdmin_(payload.token, config);
  var id = requiredText_(payload.orderId, 'Order ID', 80);
  var next = String(payload.status || '').trim();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var orders = tradingSheet_(config, 'ORDERS', WEBSITE_REQUEST_HEADERS);
    var rowNumber = findCellRow_(orders, 1, id);
    if (!rowNumber) throw new Error('Order not found.');
    var order = orders.getRange(rowNumber, 1, 1, WEBSITE_REQUEST_HEADERS.length).getDisplayValues()[0];
    var current = order[18];
    if (current === next && ['IN PROGRESS', 'FULFILLED', 'CANCELLED'].indexOf(next) >= 0) return { ok: true, duplicate: true };
    if ((config.school === 'book-rally' || config.school === 'publications') &&
        next === 'IN PROGRESS' && order[17] !== 'VERIFIED / PAID') {
      throw new Error('This order cannot be started until its payment is verified.');
    }
    if (!((current === 'SUBMITTED' && ['IN PROGRESS', 'CANCELLED'].indexOf(next) >= 0) ||
          (current === 'IN PROGRESS' && ['FULFILLED', 'CANCELLED'].indexOf(next) >= 0))) {
      throw new Error('This order cannot be moved to that status.');
    }
    var audit = tradingSheet_(config, 'ORDER AUDIT', TRADING_ORDER_AUDIT_HEADERS);
    var recorded = institutionRows_(audit).some(function (row) { return row[0] === id && row[3] === current && row[4] === next; });
    if (!recorded) audit.appendRow([safeSheetText_(id), getTimestamp(), safeSheetText_(admin.username), current, next]);
    orders.getRange(rowNumber, 19).setValues([[next]]);
    return { ok: true, status: next };
  } finally { lock.releaseLock(); }
}

function bookRallyAmount_(value, allowZero) {
  var text = String(value == null ? '' : value).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) throw new Error('Enter a valid amount with at most two decimal places.');
  var amount = Number(text);
  if (!isFinite(amount) || amount > 100000000 || (!allowZero && amount <= 0)) throw new Error('Enter a valid amount.');
  return amount;
}

function bookRallyOrderQuote_(itemId, quantity) {
  var id = requiredText_(itemId, 'Book ID', 100);
  var count = Number(quantity);
  if (!isFinite(count) || count < 1 || count > 50 || Math.floor(count) !== count) {
    throw new Error('Quantity must be between 1 and 50.');
  }
  var matches = institutionRows_(tradingSheet_(BOOK_RALLY_CONFIG, 'CATALOGUE', BOOK_RALLY_CONFIG.catalogue))
    .filter(function (row) { return String(row[0] || '').trim().toLowerCase() === id.toLowerCase(); });
  if (matches.length !== 1) throw new Error('This book is no longer available. Return to the catalogue and try again.');
  var unitPrice = bookRallyAmount_(matches[0][4], false);
  return {
    ok: true,
    itemId: String(matches[0][0]).trim(),
    itemName: requiredText_(matches[0][1], 'Book name', 160),
    quantity: count,
    unitPrice: unitPrice,
    amount: bookRallyAmount_(Math.round(unitPrice * count * 100) / 100, false)
  };
}

function publicationsOrderQuote_(itemId, quantity, source) {
  var id = requiredText_(itemId, 'Book ID', 100);
  var count = Number(quantity);
  if (!isFinite(count) || count < 1 || count > 50 || Math.floor(count) !== count) {
    throw new Error('Quantity must be between 1 and 50.');
  }
  var sourceKey = String(source || 'publications-prayas').trim().toLowerCase();
  if (['publications-prayas', 'publications-other'].indexOf(sourceKey) < 0) {
    throw new Error('Choose a valid Publications catalogue.');
  }
  var rows = institutionRows_(tradingSheet_(PUBLICATIONS_CONFIG, 'CATALOGUE', PUBLICATIONS_CONFIG.catalogue));
  var matches = rows.filter(function (row) { return String(row[0] || '').trim().toLowerCase() === id.toLowerCase(); });
  if (matches.length > 1) throw new Error('The Publications catalogue contains duplicate Book IDs.');
  var book;
  if (matches.length === 1) {
    var quantityValue = String(matches[0][5] || '').trim();
    if (!/^\d+$/.test(quantityValue) || Number(quantityValue) > 1000000) {
      throw new Error('The available quantity for this book is invalid.');
    }
    book = {
      itemId: String(matches[0][0]).trim(),
      itemName: requiredText_(matches[0][1], 'Book name', 160),
      unitPrice: bookRallyAmount_(matches[0][4], false),
      availableQty: Number(quantityValue)
    };
  } else {
    book = publishedPublicationBook_(id, sourceKey);
  }
  if (book.availableQty < count) throw new Error('The requested quantity is not available.');
  return {
    ok: true,
    source: sourceKey,
    itemId: book.itemId,
    itemName: book.itemName,
    quantity: count,
    unitPrice: book.unitPrice,
    amount: bookRallyAmount_(Math.round(book.unitPrice * count * 100) / 100, false)
  };
}

function publishedPublicationBook_(itemId, source) {
  var urls = {
    'publications-prayas': 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSP5Cyh3QoHbqeH0I-uxa-WX28ZYSVdM856E7Tklro9O06TtcpkMm7cYnpQ33WRVrk1v2wHmT8poEpf/pub?gid=0&single=true&output=csv',
    'publications-other': 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTOpX5DQjJ-36KXfXmo0YkYam4IPoTqzj8y0jGHTOdO2rgXk5oRylT9qyY_GCExGXrvsJLU7JKa3hCA/pub?gid=0&single=true&output=csv'
  };
  var response = UrlFetchApp.fetch(urls[source], { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) throw new Error('The published Publications catalogue could not be checked.');
  var csvRows = parseCsv(response.getContentText());
  if (csvRows.length < 2) throw new Error('The published Publications catalogue is empty.');
  var headers = csvRows[0].map(normalizeHeader);
  var indexes = {
    id: findColumn(headers, ['BOOKID', 'ITEMID']),
    name: findColumn(headers, ['BOOKNAME', 'ITEMNAME', 'TITLE']),
    quantity: findColumn(headers, ['AVAILABLEQTY', 'QUANTITY', 'STOCK', 'QTY']),
    rate: findColumn(headers, ['RATE', 'PRICE', 'UNITPRICE'])
  };
  if (Object.keys(indexes).some(function (key) { return indexes[key] < 0; })) {
    throw new Error('The published Publications catalogue is missing book ID, name, rate, or quantity columns.');
  }
  var matches = csvRows.slice(1).filter(function (row) {
    return String(row[indexes.id] || '').trim().toLowerCase() === itemId.toLowerCase();
  });
  if (matches.length !== 1) throw new Error('This book is not available for paid ordering. Ask Publications Admin to add it to the catalogue.');
  var row = matches[0];
  var quantityText = String(row[indexes.quantity] || '').trim();
  if (!/^\d+$/.test(quantityText) || Number(quantityText) > 1000000) {
    throw new Error('The published quantity for this book is invalid.');
  }
  var rateText = String(row[indexes.rate] || '').replace(/[₹,\s]/g, '');
  return {
    itemId: requiredText_(row[indexes.id], 'Book ID', 100),
    itemName: requiredText_(row[indexes.name], 'Book name', 160),
    unitPrice: bookRallyAmount_(rateText, false),
    availableQty: Number(quantityText)
  };
}

function createPublicationsOrderPaymentIntent_(payload) {
  var quote = publicationsOrderQuote_(payload.itemId, payload.quantity, payload.source);
  var upiId = String(PropertiesService.getScriptProperties().getProperty(PUBLICATIONS_UPI_ID_PROPERTY) || '').trim();
  if (!/^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$/.test(upiId)) {
    throw new Error('The Publications UPI ID is not configured in Apps Script properties.');
  }
  var paymentReference = 'PUB-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
  CacheService.getScriptCache().put('publications-order-intent:' + paymentReference, JSON.stringify({
    source: quote.source,
    itemId: quote.itemId,
    itemName: quote.itemName,
    quantity: quote.quantity,
    unitPrice: quote.unitPrice,
    amount: quote.amount
  }), ADMISSIONS_SESSION_TTL_SECONDS);
  return {
    ok: true,
    source: quote.source,
    itemId: quote.itemId,
    itemName: quote.itemName,
    quantity: quote.quantity,
    unitPrice: quote.unitPrice,
    amount: quote.amount,
    sourceName: 'Prayas Publications',
    upiId: upiId,
    paymentMethod: 'UPI QR',
    paymentReference: paymentReference
  };
}

function validatePublicationsOrderPaymentIntent_(paymentReference, quote) {
  if (!/^PUB-[A-F0-9]{32}$/.test(paymentReference)) throw new Error('Prepare a new Publications QR payment before submitting.');
  var raw = CacheService.getScriptCache().get('publications-order-intent:' + paymentReference);
  if (!raw) throw new Error('The QR payment request has expired. Prepare a new payment QR.');
  var intent = JSON.parse(raw);
  if (intent.source !== quote.source || intent.itemId !== quote.itemId ||
      Number(intent.quantity) !== Number(quote.quantity) ||
      Number(intent.unitPrice) !== Number(quote.unitPrice) ||
      Number(intent.amount) !== Number(quote.amount)) {
    throw new Error('The payment request does not match the selected book, quantity, or amount.');
  }
}

function publicationsPaymentStatus_(matchingStatus) {
  return matchingStatus === 'MATCHED' ? 'VERIFIED / PAID' : matchingStatus;
}

function bookRallyPaymentStatus_(matchingStatus) {
  return matchingStatus === 'MATCHED' ? 'VERIFIED / PAID' : matchingStatus;
}

function createBookRallyOrderPaymentIntent_(payload) {
  var quote = bookRallyOrderQuote_(payload.itemId, payload.quantity);
  var method = requiredText_(payload.paymentMethod, 'Payment method', 30);
  if (['UPI QR', 'Google Pay', 'PhonePe', 'Paytm'].indexOf(method) < 0) {
    throw new Error('Choose a valid UPI payment method.');
  }
  var upiId = String(readUpiIds_()[SCHOOL_FEE_SOURCES.bokakhat.upiKey] || '').trim();
  if (!/^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$/.test(upiId)) {
    throw new Error('The UPI ID for Bokakhat Jatiya Bidyalaya is not configured correctly.');
  }
  var paymentReference = 'PAC-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
  CacheService.getScriptCache().put('book-rally-order-intent:' + paymentReference, JSON.stringify({
    itemId: quote.itemId,
    itemName: quote.itemName,
    quantity: quote.quantity,
    amount: quote.amount,
    paymentMethod: method
  }), ADMISSIONS_SESSION_TTL_SECONDS);
  return {
    ok: true,
    itemId: quote.itemId,
    itemName: quote.itemName,
    quantity: quote.quantity,
    unitPrice: quote.unitPrice,
    amount: quote.amount,
    sourceName: SCHOOL_FEE_SOURCES.bokakhat.name,
    upiId: upiId,
    paymentMethod: method,
    paymentReference: paymentReference
  };
}

function validateBookRallyOrderPaymentIntent_(paymentReference, quote, paymentMethod) {
  if (!/^PAC-[A-F0-9]{32}$/.test(paymentReference)) throw new Error('Prepare a new Book Rally payment request before submitting.');
  var raw = CacheService.getScriptCache().get('book-rally-order-intent:' + paymentReference);
  if (!raw) throw new Error('The payment request has expired. Prepare a new Book Rally payment request.');
  var intent = JSON.parse(raw);
  if (intent.itemId !== quote.itemId || intent.itemName !== quote.itemName ||
      Number(intent.quantity) !== Number(quote.quantity) || Number(intent.amount) !== Number(quote.amount) ||
      intent.paymentMethod !== paymentMethod) {
    throw new Error('The payment request does not match the selected book, quantity, amount, or payment method.');
  }
}

function refreshBookRallyPaymentStatuses_(sheet, orders) {
  var pendingRows = orders.some(function (row) { return row[14] && row[16]; });
  if (!pendingRows) return orders;
  var context = getTransactionMatchContext_();
  orders.forEach(function (row, index) {
    if (!row[14] || !row[16]) return;
    var matchStatus = transactionMatchStatus_(row[16], row[13], context, row[0], 'bokakhat');
    var paymentStatus = bookRallyPaymentStatus_(matchStatus);
    if (row[17] !== paymentStatus) {
      row[17] = paymentStatus;
      sheet.getRange(index + 2, 18).setValue(paymentStatus);
    }
    if (paymentStatus === 'VERIFIED / PAID') {
      var key = normalizeUtrValue_(row[16]);
      if (!context.claimed[key]) context.claimed[key] = [];
      if (context.claimed[key].indexOf(String(row[0])) < 0) context.claimed[key].push(String(row[0]));
    }
  });
  return orders;
}

function refreshPublicationsPaymentStatuses_(sheet, orders) {
  var pendingRows = orders.some(function (row) { return row[14] && row[16]; });
  if (!pendingRows) return orders;
  var context = getPublicationsTransactionMatchContext_();
  orders.forEach(function (row, index) {
    if (!row[14] || !row[16]) return;
    var matchStatus = transactionMatchStatus_(row[16], row[13], context, row[0], 'publications');
    var paymentStatus = publicationsPaymentStatus_(matchStatus);
    if (row[17] !== paymentStatus) {
      row[17] = paymentStatus;
      sheet.getRange(index + 2, 18).setValue(paymentStatus);
    }
  });
  return orders;
}

function tradingSaveBook_(payload, config) {
  tradingAdmin_(payload.token, config);
  var bookId = config.school === 'book-rally'
    ? optionalText_(payload.bookId, 'Book ID', 100)
    : requiredText_(payload.bookId, 'Book ID', 100);
  if (config.school !== 'book-rally' &&
      (config.school === 'amar-pathar' ? /^[=+\-@]/.test(bookId) : !/^[A-Za-z0-9._-]+$/.test(bookId))) {
    throw new Error(config.school === 'amar-pathar' ? 'Item ID cannot begin with a formula character.' : 'Book ID may contain only letters, numbers, dots, underscores and hyphens.');
  }
  if (config.school === 'book-rally' && bookId && !/^[A-Za-z0-9._-]+$/.test(bookId)) bookId = '';
  var name = requiredText_(payload.name, 'Book name', 160);
  var quantity = String(payload.quantity == null ? '' : payload.quantity).trim();
  if (!/^\d+$/.test(quantity) || Number(quantity) > 1000000) throw new Error('Enter a valid available quantity.');
  var values = [bookId, safeSheetText_(name), safeSheetText_(optionalText_(payload.author, 'Author', 160)),
    safeSheetText_(optionalText_(payload.description, 'Description', 500)), bookRallyAmount_(payload.rate, true),
    Number(quantity), safeSheetText_(optionalText_(payload.image, 'Image URL', 500)), safeSheetText_(optionalText_(payload.pdf, 'PDF URL', 500))];
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = tradingSheet_(config, 'CATALOGUE', config.catalogue);
    var rows = institutionRows_(sheet);
    var index = rows.findIndex(function (row) { return String(row[0]).toLowerCase() === bookId.toLowerCase(); });
    if (config.school === 'book-rally' && index < 0) {
      bookId = generateBookRallyBookId_(rows);
      values[0] = bookId;
    }
    if (index < 0) sheet.appendRow(values);
    else sheet.getRange(index + 2, 1, 1, values.length).setValues([values]);
    return { ok: true, bookId: bookId };
  } finally { lock.releaseLock(); }
}

function generateBookRallyBookId_(rows) {
  var existingIds = {};
  rows.forEach(function (row) { existingIds[String(row[0] || '').trim().toLowerCase()] = true; });
  for (var attempt = 0; attempt < 5; attempt += 1) {
    var bookId = 'BR-' + Utilities.getUuid().replace(/-/g, '').toUpperCase();
    if (!existingIds[bookId.toLowerCase()]) return bookId;
  }
  throw new Error('Could not generate a unique Book ID. Please try again.');
}

function tradingRecordEntry_(payload, config) {
  var admin = tradingAdmin_(payload.token, config);
  var type = String(payload.type || '').trim();
  var types = ['customer-sale', 'customer-payment'];
  if (config.supplier) types.push('supplier-charge', 'supplier-payment');
  if (types.indexOf(type) < 0) throw new Error('Choose a valid ledger entry type.');
  var party = requiredText_(payload.party, 'Party', 160);
  var description = requiredText_(payload.description, 'Description', 500);
  var amount = bookRallyAmount_(payload.amount, false);
  var submission = requiredText_(payload.submissionId, 'Submission ID', 80);
  if (!/^[A-Za-z0-9-]{20,80}$/.test(submission)) throw new Error('Reload the form and try again.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = tradingSheet_(config, 'LEDGER', BOOK_RALLY_LEDGER_HEADERS);
    var existing = findCellRow_(sheet, 2, submission);
    if (existing) {
      var previous = sheet.getRange(existing, 1, 1, BOOK_RALLY_LEDGER_HEADERS.length).getDisplayValues()[0];
      if (previous[3] !== type || previous[4] !== safeSheetText_(party) || previous[5] !== safeSheetText_(description) ||
          Number(previous[6]) !== amount || previous[7] !== safeSheetText_(admin.username)) {
        throw new Error('This submission was already recorded with different details. Refresh before recording another entry.');
      }
      return { ok: true, duplicate: true, entryId: previous[0] };
    }
    var entryId = config.prefix + Utilities.getUuid().replace(/-/g, '').toUpperCase();
    sheet.appendRow([entryId, submission, getTimestamp(), type, safeSheetText_(party), safeSheetText_(description), amount, safeSheetText_(admin.username)]);
    return { ok: true, entryId: entryId };
  } finally { lock.releaseLock(); }
}

var COMPUTER_WORKBOOK_PROPERTY = 'PRAYAS_COMPUTER_SPREADSHEET_ID';
var COMPUTER_COURSE_HEADERS = ['COURSE', 'ADMISSION FEE', 'MONTHLY FEE'];
var COMPUTER_APPLICATION_HEADERS = ['Application ID', 'Submission ID', 'Submitted At', 'Name', 'Phone', 'Course', 'Admission Fee', 'Status', 'Reviewed By', 'Reviewed At'];
var COMPUTER_STUDENT_HEADERS = ['Student ID', 'Name', 'Phone', 'Course', 'Admission Date', 'Application ID'];
var COMPUTER_PAYMENT_HEADERS = ['Payment ID', 'Submission ID', 'Student ID', 'Course', 'Fee Type', 'Period', 'Amount', 'Paid At', 'Approved By'];
var COMPUTER_CASH_CONFIG = { property: COMPUTER_WORKBOOK_PROPERTY, label: 'Computer Education', school: 'computer', role: 'computer-admin', prefix: 'CE-', courses: COMPUTER_COURSE_HEADERS };
var SANGEET_CASH_CONFIG = { property: 'PRAYAS_SANGEET_KALA_ACADEMY_ID', label: 'Sangeet', school: 'sangeet', role: 'sangeet-admin', prefix: 'SG-', courses: ['CLASS', 'INSTRUMENT', 'ADMISSION FEE', 'MONTHLY FEE'] };
var KABYA_CASH_CONFIG = { property: 'PRAYAS_KABYA_SPREADSHEET_ID', label: 'Kabya Kanan', school: 'kabya', role: 'kabya-admin', prefix: 'KK-', courses: ['CLASS', 'MONTHLY FEE'], freeAdmission: true };

var SANGEET_APPLIED_HEADERS = ['Application ID', 'Submission ID', 'Submitted At', 'Full Name', 'Father Name', 'Mother Name', 'DOB', 'Gender', 'Aadhar', 'Caste', 'School', 'Class', 'Phone', 'Email', 'Address', 'Instrument', 'Course Key', 'Admission Fee', 'Status', 'Reviewed By', 'Reviewed At'];
var SANGEET_STUDENT_HEADERS = ['Student ID', 'Roll Number', 'Application ID', 'Full Name', 'Father Name', 'Mother Name', 'DOB', 'Gender', 'Aadhar', 'Caste', 'School', 'Class', 'Phone', 'Email', 'Address', 'Instrument', 'Admission Date'];
var SANGEET_PAYMENT_HEADERS = ['Payment ID', 'Submission ID', 'Student ID', 'Roll Number', 'Class', 'Instrument', 'Fee Type', 'Period', 'Amount', 'Submitted At', 'Status', 'Approved By', 'Approved At'];
var SANGEET_VERIFIED_HEADERS = ['Student ID', 'Roll Number', 'Application ID', 'Full Name', 'Father Name', 'Mother Name', 'DOB', 'Gender', 'Aadhar', 'Caste', 'School', 'Class', 'Phone', 'Email', 'Address', 'Instrument', 'Admission Date', 'Last Paid Month', 'Last Payment ID', 'Last Payment Amount', 'Verified At'];

function sangeetSheet_(name, headers) {
  var book = institutionWorkbook_(SANGEET_CASH_CONFIG.property, SANGEET_CASH_CONFIG.label);
  var sheet = book.getSheetByName(name);
  if (!sheet) sheet = book.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  var actual = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
  var matches = headers.every(function (header, index) { return String(actual[index] || '').trim() === header; });
  if (!matches) {
    var legacyName = 'LEGACY SANGEET ' + name;
    var suffix = 1;
    while (book.getSheetByName(legacyName)) legacyName = 'LEGACY SANGEET ' + name + ' ' + (++suffix);
    sheet.setName(legacyName);
    sheet = book.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function sangeetText_(value, label, max, optional) {
  var text = String(value == null ? '' : value).trim();
  if (!optional && !text) throw new Error(label + ' is required.');
  if (text.length > max) throw new Error(label + ' is too long.');
  return text;
}

function sangeetCourseFromPayload_(payload) {
  var className = sangeetText_(payload.className, 'Class', 80);
  var instrument = sangeetText_(payload.instrument, 'Instrument', 80);
  var course = cashCourses_(SANGEET_CASH_CONFIG).courses.find(function (item) {
    return item.className.toLowerCase() === className.toLowerCase() && item.instrument.toLowerCase() === instrument.toLowerCase();
  });
  if (!course) throw new Error('Choose a class and instrument from the current fee structure.');
  return course;
}

function sangeetSubmission_(payload) {
  var id = sangeetText_(payload.submissionId, 'Submission ID', 80);
  if (!/^[A-Za-z0-9-]{20,80}$/.test(id)) throw new Error('Reload the form and try again.');
  return id;
}

function sangeetPhone_(value) {
  var phone = sangeetText_(value, 'Phone number', 16).replace(/[\s()-]/g, '');
  if (!/^(?:\+91)?[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid Indian phone number.');
  return phone;
}

function sangeetAdmin_(token, requireDedicated) {
  return cashAdmin_(token, requireDedicated, SANGEET_CASH_CONFIG);
}

function sangeetSubmitAdmission_(payload) {
  var submission = sangeetSubmission_(payload);
  var course = sangeetCourseFromPayload_(payload);
  var values = [
    sangeetText_(payload.fullName, 'Full name', 120),
    sangeetText_(payload.fatherName, 'Father name', 120),
    sangeetText_(payload.motherName, 'Mother name', 120),
    sangeetText_(payload.dob, 'Date of birth', 20),
    sangeetText_(payload.gender, 'Gender', 30),
    sangeetText_(payload.aadhar, 'Aadhar', 20),
    sangeetText_(payload.caste, 'Caste', 60),
    sangeetText_(payload.school, 'School', 160, true),
    course.className,
    sangeetPhone_(payload.phone),
    sangeetText_(payload.email, 'Email', 160, true),
    sangeetText_(payload.address, 'Address', 500),
    course.instrument,
    course.name,
    course.admissionFee
  ];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values[3])) throw new Error('Enter date of birth as YYYY-MM-DD.');
  if (!/^\d{12}$/.test(values[5].replace(/\s/g, ''))) throw new Error('Enter a valid 12-digit Aadhar number.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = sangeetSheet_('APPLIED STUDENTS', SANGEET_APPLIED_HEADERS);
    var existing = findCellRow_(sheet, 2, submission);
    var id = existing ? sheet.getRange(existing, 1).getDisplayValue() : chitrakalaId_('SG-A-');
    if (existing) return { ok: true, duplicate: true, applicationId: id, status: sheet.getRange(existing, 19).getDisplayValue() };
    sheet.appendRow([id, submission, getTimestamp()].concat(values, ['PENDING CASH', '', '']));
    return { ok: true, applicationId: id, status: 'PENDING CASH' };
  } finally { lock.releaseLock(); }
}

function sangeetNextRoll_(students, className, instrument) {
  var max = 0;
  institutionRows_(students).forEach(function (row) {
    if (String(row[11]).toLowerCase() === className.toLowerCase() && String(row[15]).toLowerCase() === instrument.toLowerCase()) {
      max = Math.max(max, Number(row[1]) || 0);
    }
  });
  return String(max + 1);
}

function sangeetAdminRecords_(payload) {
  sangeetAdmin_(payload.token, false);
  return {
    ok: true,
    courses: cashCourses_(SANGEET_CASH_CONFIG).courses,
    applications: institutionRows_(sangeetSheet_('APPLIED STUDENTS', SANGEET_APPLIED_HEADERS)),
    students: institutionRows_(sangeetSheet_('STUDENTS', SANGEET_STUDENT_HEADERS)),
    verifiedStudents: institutionRows_(sangeetSheet_('VERIFIED STUDENTS', SANGEET_VERIFIED_HEADERS)),
    payments: institutionRows_(sangeetSheet_('PAYMENTS', SANGEET_PAYMENT_HEADERS))
  };
}

function sangeetReviewAdmission_(payload) {
  var admin = sangeetAdmin_(payload.token, true);
  var id = sangeetText_(payload.id, 'Application ID', 80);
  var decision = String(payload.decision || '');
  if (['approve', 'decline'].indexOf(decision) < 0) throw new Error('Choose a valid review action.');
  if (decision === 'approve' && payload.confirmCash !== true) throw new Error('Confirm cash collection before approving.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var applied = sangeetSheet_('APPLIED STUDENTS', SANGEET_APPLIED_HEADERS);
    var rowNumber = findCellRow_(applied, 1, id);
    if (!rowNumber) throw new Error('Admission application not found.');
    var row = applied.getRange(rowNumber, 1, 1, SANGEET_APPLIED_HEADERS.length).getDisplayValues()[0];
    if (row[18] === 'APPROVED' || row[18] === 'DECLINED') return { ok: true, duplicate: true };
    var students = sangeetSheet_('STUDENTS', SANGEET_STUDENT_HEADERS);
    var verified = sangeetSheet_('VERIFIED STUDENTS', SANGEET_VERIFIED_HEADERS);
    if (decision === 'decline') {
      applied.getRange(rowNumber, 19, 1, 3).setValues([['DECLINED', safeSheetText_(admin.username), getTimestamp()]]);
      return { ok: true };
    }
    var roll = sangeetNextRoll_(students, row[11], row[15]);
    var studentId = chitrakalaId_('SG-S-');
    var student = [studentId, roll, row[0], row[3], row[4], row[5], row[6], row[7], row[8], row[9], row[10], row[11], row[12], row[13], row[14], row[15], getTimestamp()];
    students.appendRow(student);
    verified.appendRow(student.concat(['', '', '', getTimestamp()]));
    var payments = sangeetSheet_('PAYMENTS', SANGEET_PAYMENT_HEADERS);
    payments.appendRow([chitrakalaId_('SG-P-'), row[1], studentId, roll, row[11], row[15], 'admission', Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM'), row[17], getTimestamp(), 'APPROVED', safeSheetText_(admin.username), getTimestamp()]);
    applied.getRange(rowNumber, 19, 1, 3).setValues([['APPROVED', safeSheetText_(admin.username), getTimestamp()]]);
    return { ok: true, studentId: studentId, rollNumber: roll };
  } finally { lock.releaseLock(); }
}

function sangeetFindStudent_(payload) {
  var course = sangeetCourseFromPayload_(payload);
  var roll = sangeetText_(payload.rollNumber, 'Roll number', 20);
  var rows = institutionRows_(sangeetSheet_('VERIFIED STUDENTS', SANGEET_VERIFIED_HEADERS));
  var student = rows.find(function (row) { return row[1] === roll && row[11].toLowerCase() === course.className.toLowerCase() && row[15].toLowerCase() === course.instrument.toLowerCase(); });
  if (!student) throw new Error('No verified student matches this class, instrument and roll number.');
  var payments = institutionRows_(sangeetSheet_('PAYMENTS', SANGEET_PAYMENT_HEADERS));
  var studentPayments = payments.filter(function (row) { return row[2] === student[0]; });
  var monthlyPayments = studentPayments.filter(function (row) { return row[6] === 'monthly'; });
  var now = new Date();
  var upcoming = [];
  for (var offset = 0; offset < 3; offset += 1) {
    var month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    var period = Utilities.formatDate(month, Session.getScriptTimeZone(), 'yyyy-MM');
    var payment = monthlyPayments.find(function (row) { return row[7] === period && row[10] !== 'DECLINED'; });
    upcoming.push({ period: period, amount: course.monthlyFee, status: payment ? payment[10] : 'DUE' });
  }
  return { ok: true, student: { studentId: student[0], rollNumber: student[1], fullName: student[3], className: student[11], instrument: student[15], phone: student[12] }, monthlyFee: course.monthlyFee, payments: studentPayments, upcomingPayments: upcoming };
}

function sangeetSubmitPayment_(payload) {
  var submission = sangeetSubmission_(payload);
  var found = sangeetFindStudent_(payload);
  var period = sangeetText_(payload.period, 'Fee month', 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('Select a valid fee month.');
  if (bookRallyAmount_(payload.expectedAmount, false) !== found.monthlyFee) throw new Error('The monthly fee changed. Refresh and try again.');
  var payments = sangeetSheet_('PAYMENTS', SANGEET_PAYMENT_HEADERS);
  if (institutionRows_(payments).some(function (row) { return row[2] === found.student.studentId && row[6] === 'monthly' && row[7] === period && row[10] !== 'DECLINED'; })) throw new Error('This student already has a payment request for that month.');
  var id = chitrakalaId_('SG-P-');
  payments.appendRow([id, submission, found.student.studentId, found.student.rollNumber, found.student.className, found.student.instrument, 'monthly', period, found.monthlyFee, getTimestamp(), 'PENDING CASH', '', '']);
  return { ok: true, paymentId: id, amount: found.monthlyFee, status: 'PENDING CASH' };
}

function sangeetReviewPayment_(payload) {
  var admin = sangeetAdmin_(payload.token, true);
  var id = sangeetText_(payload.id, 'Payment ID', 80);
  var decision = String(payload.decision || '');
  if (['approve', 'decline'].indexOf(decision) < 0) throw new Error('Choose a valid payment action.');
  if (decision === 'approve' && payload.confirmCash !== true) throw new Error('Confirm cash collection before approving.');
  var payments = sangeetSheet_('PAYMENTS', SANGEET_PAYMENT_HEADERS);
  var rowNumber = findCellRow_(payments, 1, id);
  if (!rowNumber) throw new Error('Payment not found.');
  var row = payments.getRange(rowNumber, 1, 1, SANGEET_PAYMENT_HEADERS.length).getDisplayValues()[0];
  if (row[10] !== 'PENDING CASH') return { ok: true, duplicate: true };
  var status = decision === 'approve' ? 'APPROVED' : 'DECLINED';
  payments.getRange(rowNumber, 11, 1, 3).setValues([[status, safeSheetText_(admin.username), getTimestamp()]]);
  if (decision === 'approve' && row[6] === 'monthly') {
    var verified = sangeetSheet_('VERIFIED STUDENTS', SANGEET_VERIFIED_HEADERS);
    var studentRow = findCellRow_(verified, 1, row[2]);
    if (studentRow) verified.getRange(studentRow, 18, 1, 4).setValues([[row[7], row[0], row[8], getTimestamp()]]);
  }
  return { ok: true, status: status };
}

function cashSaveClass_(payload, config) {
  if (admissionAdminForToken_(payload.token).role !== 'superadmin') {
    throw new Error('Only the Super Admin can manage class fees.');
  }
  var className = requiredText_(payload.className, 'Class', 80);
  var instrument = config.school === 'sangeet' ? requiredText_(payload.instrument, 'Instrument', 80) : '';
  if (/^[=+\-@]/.test(className) || /^[=+\-@]/.test(instrument)) throw new Error('Class and instrument names cannot begin with a formula character.');
  var admission = config.freeAdmission ? 0 : bookRallyAmount_(payload.admissionFee, true);
  var monthly = bookRallyAmount_(payload.monthlyFee, false);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = cashSheet_(config, 'COURSES', config.courses);
    var rows = institutionRows_(sheet);
    var matches = [];
    rows.forEach(function (row, index) {
      if (String(row[0]).trim().toLowerCase() === className.toLowerCase() &&
          (config.school !== 'sangeet' || String(row[1]).trim().toLowerCase() === instrument.toLowerCase())) matches.push(index);
    });
    if (matches.length > 1) throw new Error('COURSES contains duplicate class and instrument combinations.');
    var values = config.freeAdmission ? [safeSheetText_(className), monthly] : [safeSheetText_(className), safeSheetText_(instrument), admission, monthly];
    if (!matches.length) sheet.appendRow(values);
    else sheet.getRange(matches[0] + 2, 1, 1, values.length).setValues([values]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function cashSheet_(config, name, headers) {
  return institutionSheet_(config.property, config.label, name, headers);
}

function cashCourses_(config) {
  var sheet = cashSheet_(config, 'COURSES', config.courses);
  var seen = {};
  var sourceRows = institutionRows_(sheet).filter(function (row) { return String(row[0]).trim(); });
  if (!sourceRows.length && config.school === 'sangeet') {
    var feesSheet = institutionWorkbook_(config.property, config.label).getSheetByName('FEES');
    if (feesSheet && feesSheet.getLastRow() > 1) {
      var feeValues = feesSheet.getDataRange().getDisplayValues();
      var indexes = {};
      feeValues[0].forEach(function (header, index) { indexes[normalizeHeaderKey_(header)] = index; });
      if (indexes.class != null && indexes.instrument != null && indexes.admissionfee != null && indexes.monthlyfee != null) {
        sourceRows = feeValues.slice(1).filter(function (row) { return String(row[indexes.class] || '').trim(); }).map(function (row) {
          return [row[indexes.class], row[indexes.instrument], sangeetAmountCell_(row[indexes.admissionfee]), sangeetAmountCell_(row[indexes.monthlyfee])];
        });
      }
    }
  }
  var courses = sourceRows.map(function (row) {
    var className = String(row[0]).trim();
    var instrument = config.school === 'sangeet' ? requiredText_(row[1], 'Instrument', 80) : '';
    var name = instrument ? encodeURIComponent(className.toLowerCase()) + '|' + encodeURIComponent(instrument.toLowerCase()) : className;
    var key = name.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(seen, key)) throw new Error('COURSES contains duplicate course names.');
    seen[key] = true;
    var feeIndex = instrument ? 2 : 1;
    var admissionValue = config.freeAdmission ? 0 : row[feeIndex];
    var monthlyValue = row[config.freeAdmission ? 1 : feeIndex + 1];
    if (config.school === 'sangeet') {
      admissionValue = sangeetAmountCell_(admissionValue);
      monthlyValue = sangeetAmountCell_(monthlyValue);
    }
    return { name: name, label: instrument ? className + ' · ' + instrument : className, className: className, instrument: instrument,
      admissionFee: config.freeAdmission ? 0 : bookRallyAmount_(admissionValue, true), monthlyFee: bookRallyAmount_(monthlyValue, false) };
  });
  if (!courses.length) throw new Error('Add courses and fees to the ' + config.label + ' COURSES sheet.');
  return { ok: true, courses: courses };
}

function normalizeHeaderKey_(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function sangeetAmountCell_(value) {
  return String(value == null ? '' : value).replace(/[₹,\s]/g, '');
}

function cashCourse_(name, config) {
  var course = cashCourses_(config).courses.find(function (item) { return item.name.toLowerCase() === String(name || '').trim().toLowerCase(); });
  if (!course) throw new Error('Choose a course from the current fee structure.');
  return course;
}

// Normalize currency symbols and formatted text from the Sangeet FEES tab.
function sangeetAmountCell_(value) {
  return String(value == null ? '' : value).replace(/[^0-9.-]/g, '');
}

function cashAdmin_(token, requireDedicated, config) {
  var admin = admissionAdminForToken_(token);
  var dedicated = admin.role === config.role && admin.school === config.school;
  if (!dedicated && (requireDedicated || admin.role !== 'superadmin')) {
    throw new Error(requireDedicated ? 'Only the dedicated ' + config.label + ' admin can approve cash.' : 'Only ' + config.label + ' admins can view these records.');
  }
  return admin;
}

function cashSubmitAdmission_(payload, config) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var submission = chitrakalaSubmission_(payload);
    var name = requiredText_(payload.fullName, 'Name', 120);
    var phone = requiredText_(payload.phone, 'Phone number', 16).replace(/[\s()-]/g, '');
    if (!/^(?:\+91)?[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid Indian phone number.');
    var sheet = cashSheet_(config, 'APPLICATIONS', COMPUTER_APPLICATION_HEADERS);
    var existing = findCellRow_(sheet, 2, submission);
    if (existing) {
      var previous = sheet.getRange(existing, 1, 1, COMPUTER_APPLICATION_HEADERS.length).getDisplayValues()[0];
      if (previous[3] !== safeSheetText_(name) || previous[4] !== safeSheetText_(phone) ||
          previous[5].toLowerCase() !== safeSheetText_(String(payload.course || '').trim()).toLowerCase()) {
        throw new Error('This submission was already recorded with different details. Contact the center before submitting again.');
      }
      return { ok: true, duplicate: true, applicationId: previous[0], status: previous[7] };
    }
    var course = cashCourse_(payload.course, config);
    var id = chitrakalaId_(config.prefix + 'A-');
    var status = config.freeAdmission ? 'PENDING REVIEW' : 'PENDING CASH';
    sheet.appendRow([id, submission, getTimestamp(), safeSheetText_(name), safeSheetText_(phone), safeSheetText_(course.name), course.admissionFee, status, '', '']);
    return { ok: true, applicationId: id, status: status };
  } finally { lock.releaseLock(); }
}

function cashAdminRecords_(payload, config) {
  cashAdmin_(payload.token, false, config);
  return {
    ok: true,
    courses: cashCourses_(config).courses,
    applications: institutionRows_(cashSheet_(config, 'APPLICATIONS', COMPUTER_APPLICATION_HEADERS)),
    students: institutionRows_(cashSheet_(config, 'STUDENTS', COMPUTER_STUDENT_HEADERS)),
    payments: institutionRows_(cashSheet_(config, 'PAYMENTS', COMPUTER_PAYMENT_HEADERS))
  };
}

function cashReviewAdmission_(payload, config) {
  var admin = cashAdmin_(payload.token, true, config);
  var id = requiredText_(payload.id, 'Application ID', 80);
  var decision = String(payload.decision || '');
  if (['approve', 'decline'].indexOf(decision) < 0) throw new Error('Choose a valid review action.');
  if (decision === 'approve' && !config.freeAdmission && payload.confirmCash !== true) throw new Error('Confirm cash collection before approving.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = cashSheet_(config, 'APPLICATIONS', COMPUTER_APPLICATION_HEADERS);
    var rowNumber = findCellRow_(sheet, 1, id);
    if (!rowNumber) throw new Error('Application not found.');
    var row = sheet.getRange(rowNumber, 1, 1, COMPUTER_APPLICATION_HEADERS.length).getDisplayValues()[0];
    if (row[7] === (decision === 'approve' ? 'APPROVED' : 'DECLINED')) return { ok: true, duplicate: true };
    if (row[7] !== (config.freeAdmission ? 'PENDING REVIEW' : 'PENDING CASH')) throw new Error('This application has already been reviewed.');
    var students = cashSheet_(config, 'STUDENTS', COMPUTER_STUDENT_HEADERS);
    var payments = cashSheet_(config, 'PAYMENTS', COMPUTER_PAYMENT_HEADERS);
    var studentRow = findCellRow_(students, 6, id);
    if (decision === 'decline') {
      if (studentRow || findCellRow_(payments, 1, id)) throw new Error('Approval was started; retry approval to finish it.');
    } else {
      if (!studentRow) {
        students.appendRow([chitrakalaId_(config.prefix + 'S-'), safeSheetText_(row[3]), safeSheetText_(row[4]), safeSheetText_(row[5]), getTimestamp(), id]);
        studentRow = findCellRow_(students, 6, id);
      }
      var student = students.getRange(studentRow, 1, 1, COMPUTER_STUDENT_HEADERS.length).getDisplayValues()[0];
      if (!config.freeAdmission && !findCellRow_(payments, 1, id)) {
        payments.appendRow([id, row[1], student[0], safeSheetText_(student[3]), 'admission', '', bookRallyAmount_(row[6], true), getTimestamp(), safeSheetText_(admin.username)]);
      }
    }
    sheet.getRange(rowNumber, 8, 1, 3).setValues([[decision === 'approve' ? 'APPROVED' : 'DECLINED', safeSheetText_(admin.username), getTimestamp()]]);
    return { ok: true, studentId: studentRow ? student[0] : '' };
  } finally { lock.releaseLock(); }
}

function cashRecordPayment_(payload, config) {
  var admin = cashAdmin_(payload.token, true, config);
  if (payload.confirmCash !== true) throw new Error('Confirm cash collection before approving.');
  var submission = chitrakalaSubmission_(payload);
  var studentId = requiredText_(payload.studentId, 'Student ID', 80);
  var period = requiredText_(payload.period, 'Fee month', 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('Select a valid fee month.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var payments = cashSheet_(config, 'PAYMENTS', COMPUTER_PAYMENT_HEADERS);
    var existing = findCellRow_(payments, 2, submission);
    if (existing) {
      var previous = payments.getRange(existing, 1, 1, COMPUTER_PAYMENT_HEADERS.length).getDisplayValues()[0];
      if (previous[2] !== studentId || previous[4] !== 'monthly' || previous[5] !== period || previous[8] !== admin.username) throw new Error('This submission was already recorded with different details.');
      return { ok: true, duplicate: true, paymentId: previous[0], amount: previous[6] };
    }
    var students = cashSheet_(config, 'STUDENTS', COMPUTER_STUDENT_HEADERS);
    var studentRow = findCellRow_(students, 1, studentId);
    if (!studentRow) throw new Error('Student not found.');
    var student = students.getRange(studentRow, 1, 1, COMPUTER_STUDENT_HEADERS.length).getDisplayValues()[0];
    var applications = cashSheet_(config, 'APPLICATIONS', COMPUTER_APPLICATION_HEADERS);
    var applicationRow = findCellRow_(applications, 1, student[5]);
    if (!applicationRow || applications.getRange(applicationRow, 8).getDisplayValue() !== 'APPROVED') throw new Error('The student admission is not approved.');
    var admittedMonth = String(student[4]).slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(admittedMonth)) throw new Error('The student admission date is invalid.');
    if (period < admittedMonth) throw new Error('The fee month cannot be before admission.');
    if (institutionRows_(payments).some(function (row) { return row[2] === studentId && row[4] === 'monthly' && row[5] === period; })) {
      throw new Error('This student already has an approved payment for that month.');
    }
    var course = cashCourse_(student[3], config);
    if (bookRallyAmount_(payload.expectedAmount, false) !== course.monthlyFee) throw new Error('The monthly fee changed. Refresh and confirm the current amount.');
    var id = chitrakalaId_(config.prefix + 'P-');
    payments.appendRow([id, submission, studentId, safeSheetText_(student[3]), 'monthly', period, course.monthlyFee, getTimestamp(), safeSheetText_(admin.username)]);
    return { ok: true, paymentId: id, amount: course.monthlyFee };
  } finally { lock.releaseLock(); }
}

var CHITRAKALA_WORKBOOK_PROPERTY = 'PRAYAS_CHITRAKALA_SPREADSHEET_ID';
var CHITRAKALA_APPLICATION_HEADERS = ['Application ID', 'Submission ID', 'Submitted At', 'Name', 'Phone', 'Class', 'Amount', 'Status', 'Reviewed By', 'Reviewed At'];
var CHITRAKALA_STUDENT_HEADERS = ['Student ID', 'Roll Number', 'Name', 'Phone', 'Class', 'Admission Date', 'Application ID', 'Submission ID'];
var CHITRAKALA_PAYMENT_HEADERS = ['Payment ID', 'Submission ID', 'Student ID', 'Roll Number', 'Class', 'Fee Type', 'Period', 'Amount', 'Submitted At', 'Status', 'Reviewed By', 'Reviewed At'];
var CHITRAKALA_VERIFIED_HEADERS = ['Payment ID', 'Student ID', 'Roll Number', 'Class', 'Fee Type', 'Period', 'Amount', 'Paid At', 'Approved By'];

function chitrakalaWorkbook_() {
  return institutionWorkbook_(CHITRAKALA_WORKBOOK_PROPERTY, 'Chitrakala');
}

function chitrakalaSheet_(name, headers) {
  var book = chitrakalaWorkbook_();
  var sheet = book.getSheetByName(name);
  if (!sheet) sheet = book.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else {
    var actual = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
    if (headers.some(function (header, i) { return String(actual[i] || '').trim() !== header; })) {
      throw new Error('The Chitrakala ' + name + ' sheet has unexpected headers; correct them before continuing.');
    }
  }
  return sheet;
}

function chitrakalaRows_(sheet) {
  return sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getDisplayValues();
}

function chitrakalaFees_() {
  var sheet = chitrakalaWorkbook_().getSheetByName('FEE STRUCTURE');
  if (!sheet || sheet.getLastRow() < 2) throw new Error('Add classes and fees to the Chitrakala FEE STRUCTURE sheet.');
  var rows = sheet.getDataRange().getDisplayValues();
  var indexes = {};
  rows[0].forEach(function (value, i) { indexes[admissionHeaderKey_(value)] = i; });
  if (indexes.CLASS == null || indexes.MONTHLYFEE == null || indexes.ADMISSIONFEE == null) {
    throw new Error('FEE STRUCTURE must have CLASS, MONTHLY FEE, and ADMISSION FEE columns.');
  }
  var seen = {};
  var classes = rows.slice(1).filter(function (row) { return String(row[indexes.CLASS] || '').trim(); }).map(function (row) {
    var name = String(row[indexes.CLASS]).trim();
    var key = name.toLowerCase();
    if (seen[key]) throw new Error('FEE STRUCTURE contains duplicate class names.');
    seen[key] = true;
    return {
      className: name,
      monthlyFee: feeNumber_(row[indexes.MONTHLYFEE]),
      admissionFee: feeNumber_(row[indexes.ADMISSIONFEE]),
      yearlyFee: indexes.YEARLYFEE == null ? feeNumber_(row[indexes.ADMISSIONFEE]) : feeNumber_(row[indexes.YEARLYFEE])
    };
  });
  if (!classes.length) throw new Error('FEE STRUCTURE has no classes.');
  return { ok: true, sourceName: 'Bokakhat Chitrakala Bidyalay', classes: classes };
}

function chitrakalaFee_(className, feeType) {
  var selected = chitrakalaFees_().classes.find(function (item) { return item.className.toLowerCase() === String(className || '').trim().toLowerCase(); });
  if (!selected) throw new Error('Choose a class from the current fee structure.');
  var amount = feeType === 'admission' ? selected.admissionFee : feeType === 'monthly' ? selected.monthlyFee : feeType === 'yearly' ? selected.yearlyFee : null;
  if (amount == null || amount <= 0) throw new Error('A valid fee is not configured for this class and fee type.');
  return { className: selected.className, amount: amount };
}

function chitrakalaAdmin_(token) {
  var admin = admissionAdminForToken_(token);
  if (admin.role !== 'superadmin' && admin.role !== 'chitrakala-admin') throw new Error('Only Chitrakala admins can manage these records.');
  return admin;
}

function chitrakalaId_(prefix) {
  return prefix + Utilities.getUuid().replace(/-/g, '').toUpperCase();
}

function chitrakalaSubmission_(payload) {
  var id = requiredText_(payload.submissionId, 'Submission ID', 80);
  if (!/^[A-Za-z0-9-]{20,80}$/.test(id)) throw new Error('Reload the form and try again.');
  return id;
}

function chitrakalaStudent_(roll, className) {
  var normalizedRoll = requiredText_(roll, 'Roll number', 32).toUpperCase();
  var normalizedClass = requiredText_(className, 'Class', 80).toLowerCase();
  var sheet = chitrakalaSheet_('STUDENTS', CHITRAKALA_STUDENT_HEADERS);
  var matches = chitrakalaRows_(sheet).filter(function (row) {
    return String(row[1]).trim().toUpperCase() === normalizedRoll && String(row[4]).trim().toLowerCase() === normalizedClass;
  });
  if (matches.length > 1) throw new Error('Duplicate student records found. Contact the Chitrakala administrator.');
  if (!matches.length) throw new Error('Student not found. Check the class and roll number.');
  return matches[0];
}

function chitrakalaSubmitAdmission_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var submission = chitrakalaSubmission_(payload);
    var applications = chitrakalaSheet_('APPLIED STUDENT', CHITRAKALA_APPLICATION_HEADERS);
    var students = chitrakalaSheet_('STUDENTS', CHITRAKALA_STUDENT_HEADERS);
    var existing = chitrakalaRows_(applications).find(function (row) { return row[1] === submission; });
    if (existing) return { ok: true, applicationId: existing[0], status: existing[7], duplicate: true };
    var enrolled = chitrakalaRows_(students).find(function (row) { return row[7] === submission; });
    if (enrolled) return { ok: true, applicationId: enrolled[6], status: 'APPROVED', duplicate: true };
    var name = requiredText_(payload.fullName, 'Name', 120);
    var phone = requiredText_(payload.phone, 'Phone number', 16).replace(/[\s()-]/g, '');
    if (!/^(?:\+91)?[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid Indian phone number.');
    var fee = chitrakalaFee_(payload.className, 'admission');
    var id = chitrakalaId_('CH-A-');
    applications.appendRow([id, submission, getTimestamp(), safeSheetText_(name), safeSheetText_(phone), safeSheetText_(fee.className), fee.amount, 'PENDING CASH', '', '']);
    return { ok: true, applicationId: id, status: 'PENDING CASH' };
  } finally { lock.releaseLock(); }
}

function chitrakalaStudentDashboard_(payload) {
  var student = chitrakalaStudent_(payload.rollNumber, payload.className);
  var verifiedRows = chitrakalaRows_(chitrakalaSheet_('VERIFIED PAYMENTS', CHITRAKALA_VERIFIED_HEADERS))
    .filter(function (row) { return row[1] === student[0]; });
  var history = verifiedRows
    .map(function (row) { return { feeType: row[4], period: row[5], amount: row[6], paidAt: row[7], receipt: row[0] }; }).reverse();
  var pending = chitrakalaRows_(chitrakalaSheet_('PAYMENTS', CHITRAKALA_PAYMENT_HEADERS))
    .filter(function (row) { return row[2] === student[0] && row[9] === 'PENDING CASH'; })
    .map(function (row) { return { feeType: row[5], period: row[6] }; });
  var admission = yearMonth_(student[5]);
  if (!admission || admission.year < 2000) throw new Error('Student admission date is invalid. Contact the administrator.');
  var fee = chitrakalaFees_().classes.find(function (item) { return item.className.toLowerCase() === student[4].toLowerCase(); });
  if (!fee) throw new Error('The student class is not in the fee structure.');
  var start = currentSchoolYearStart_();
  var nowYear = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'));
  var nowMonth = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'M'));
  var dues = [];
  function addDue(type, period, amount, upcoming) {
    if (amount == null || amount <= 0) return;
    var paid = verifiedRows.some(function (row) {
      return row[5] === period && (row[4] === type || (type === 'yearly' && row[4] === 'admission' && Number(row[6]) === amount));
    });
    var waiting = pending.some(function (row) { return row.feeType === type && row.period === period; });
    dues.push({ feeType: type, period: period, amount: amount, status: paid ? 'PAID' : waiting ? 'PENDING CASH' : upcoming ? 'UPCOMING' : 'DUE' });
  }
  for (var n = admission.year * 12 + admission.month; n <= (start + 1) * 12 + 11; n += 1) {
    var year = Math.floor((n - 1) / 12);
    var month = (n - 1) % 12 + 1;
    addDue('monthly', monthPeriod_(year, month), fee.monthlyFee, n > nowYear * 12 + nowMonth);
  }
  var firstYear = admission.year - (admission.month < 12 ? 1 : 0);
  for (var y = firstYear; y <= start; y += 1) addDue('yearly', y + '-' + (y + 1), fee.yearlyFee, false);
  var outstanding = dues.filter(function (due) { return due.status === 'DUE' || due.status === 'PENDING CASH'; })
    .reduce(function (sum, due) { return sum + due.amount; }, 0);
  return { ok: true, student: { name: student[2], rollNumber: student[1], className: student[4] }, history: history, pending: pending, dues: dues, outstanding: Math.round(outstanding * 100) / 100 };
}

function chitrakalaSubmitPayment_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var submission = chitrakalaSubmission_(payload);
    var payments = chitrakalaSheet_('PAYMENTS', CHITRAKALA_PAYMENT_HEADERS);
    var records = chitrakalaRows_(payments);
    var existing = records.find(function (row) { return row[1] === submission; });
    if (existing) return { ok: true, paymentId: existing[0], status: existing[9], duplicate: true };
    var student = chitrakalaStudent_(payload.rollNumber, payload.className);
    var type = String(payload.feeType || '').trim().toLowerCase();
    if (type !== 'monthly' && type !== 'yearly') throw new Error('Choose a monthly or yearly fee.');
    var period = requiredText_(payload.period, 'Fee period', 16);
    var start = currentSchoolYearStart_();
    var admission = yearMonth_(student[5]);
    if (!admission || admission.year < 2000) throw new Error('Student admission date is invalid.');
    var admissionYear = admission.year - (admission.month < 12 ? 1 : 0);
    if (type === 'yearly') {
      var yearMatch = period.match(/^(\d{4})-(\d{4})$/);
      if (!yearMatch || Number(yearMatch[2]) !== Number(yearMatch[1]) + 1 || Number(yearMatch[1]) < admissionYear || Number(yearMatch[1]) > start) throw new Error('Select an eligible school year.');
    }
    if (type === 'monthly') {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('Select a valid fee month.');
      var first = admission.year * 12 + admission.month;
      var number = Number(period.slice(0, 4)) * 12 + Number(period.slice(5));
      if (number < first || number > (start + 1) * 12 + 11) throw new Error('Select an eligible fee month.');
    }
    var fee = chitrakalaFee_(student[4], type);
    if (records.some(function (row) { return row[2] === student[0] && row[5] === type && row[6] === period && row[9] !== 'DECLINED'; }) ||
        chitrakalaRows_(chitrakalaSheet_('VERIFIED PAYMENTS', CHITRAKALA_VERIFIED_HEADERS)).some(function (row) {
          return row[1] === student[0] && row[5] === period &&
            (row[4] === type || (type === 'yearly' && row[4] === 'admission' && Number(row[6]) === fee.amount));
        })) throw new Error('A payment is already pending or approved for this fee period.');
    var id = chitrakalaId_('CH-P-');
    payments.appendRow([id, submission, student[0], student[1], safeSheetText_(student[4]), type, period, fee.amount, getTimestamp(), 'PENDING CASH', '', '']);
    return { ok: true, paymentId: id, status: 'PENDING CASH' };
  } finally { lock.releaseLock(); }
}

function chitrakalaAdminRecords_(payload) {
  chitrakalaAdmin_(payload.token);
  return {
    ok: true,
    applications: chitrakalaRows_(chitrakalaSheet_('APPLIED STUDENT', CHITRAKALA_APPLICATION_HEADERS)),
    payments: chitrakalaRows_(chitrakalaSheet_('PAYMENTS', CHITRAKALA_PAYMENT_HEADERS)),
    students: chitrakalaRows_(chitrakalaSheet_('STUDENTS', CHITRAKALA_STUDENT_HEADERS))
  };
}

function chitrakalaReview_(payload) {
  var admin = chitrakalaAdmin_(payload.token);
  var kind = String(payload.kind || '');
  var decision = String(payload.decision || '');
  if (['admission', 'payment'].indexOf(kind) < 0 || ['approve', 'decline'].indexOf(decision) < 0) throw new Error('Choose a valid review action.');
  var id = requiredText_(payload.id, 'Record ID', 80);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = kind === 'admission' ? chitrakalaSheet_('APPLIED STUDENT', CHITRAKALA_APPLICATION_HEADERS) : chitrakalaSheet_('PAYMENTS', CHITRAKALA_PAYMENT_HEADERS);
    var students = chitrakalaSheet_('STUDENTS', CHITRAKALA_STUDENT_HEADERS);
    var verified = chitrakalaSheet_('VERIFIED PAYMENTS', CHITRAKALA_VERIFIED_HEADERS);
    var rowNumber = findCellRow_(sheet, 1, id);
    if (!rowNumber) {
      if (kind === 'admission' && decision === 'approve' && findCellRow_(students, 7, id) && findCellRow_(verified, 1, id)) return { ok: true, duplicate: true };
      throw new Error('The record was not found or was already processed.');
    }
    var row = sheet.getRange(rowNumber, 1, 1, kind === 'admission' ? CHITRAKALA_APPLICATION_HEADERS.length : CHITRAKALA_PAYMENT_HEADERS.length).getDisplayValues()[0];
    var statusIndex = kind === 'admission' ? 7 : 9;
    if ((decision === 'approve' && row[statusIndex] === 'APPROVED') || (decision === 'decline' && row[statusIndex] === 'DECLINED')) {
      return { ok: true, duplicate: true };
    }
    if (row[statusIndex] !== 'PENDING CASH') throw new Error('This record has already been reviewed.');
    var studentRow = kind === 'admission' ? findCellRow_(students, 7, id) : findCellRow_(students, 1, row[2]);
    if (decision === 'decline') {
      if (kind === 'admission' && studentRow) throw new Error('Approval was started; retry approval to finish it.');
      if (findCellRow_(verified, 1, id)) throw new Error('Payment approval was started; retry approval to finish it.');
      sheet.getRange(rowNumber, statusIndex + 1, 1, 3).setValues([['DECLINED', safeSheetText_(admin.username), getTimestamp()]]);
      return { ok: true };
    }
    var student;
    if (kind === 'admission') {
      if (!studentRow) {
        var maxRoll = 0;
        chitrakalaRows_(students).forEach(function (item) {
          if (item[4].toLowerCase() === row[5].toLowerCase() && /^\d+$/.test(item[1])) maxRoll = Math.max(maxRoll, Number(item[1]));
        });
        students.appendRow([chitrakalaId_('CH-S-'), String(maxRoll + 1), safeSheetText_(row[3]), safeSheetText_(row[4]), safeSheetText_(row[5]), row[2], row[0], row[1]]);
        studentRow = findCellRow_(students, 7, id);
      }
      student = students.getRange(studentRow, 1, 1, CHITRAKALA_STUDENT_HEADERS.length).getDisplayValues()[0];
    } else {
      if (!studentRow) throw new Error('The student record is missing.');
      student = students.getRange(studentRow, 1, 1, CHITRAKALA_STUDENT_HEADERS.length).getDisplayValues()[0];
    }
    if (!findCellRow_(verified, 1, id)) {
      var admissionDate = yearMonth_(row[2]);
      var start = kind === 'admission' && admissionDate ? admissionDate.year - (admissionDate.month < 12 ? 1 : 0) : currentSchoolYearStart_();
      verified.appendRow([id, student[0], safeSheetText_(student[1]), safeSheetText_(student[4]), kind === 'admission' ? 'admission' : row[5], kind === 'admission' ? start + '-' + (start + 1) : row[6], Number(kind === 'admission' ? row[6] : row[7]), getTimestamp(), safeSheetText_(admin.username)]);
    }
    if (kind === 'admission') sheet.deleteRow(rowNumber);
    else sheet.getRange(rowNumber, 10, 1, 3).setValues([['APPROVED', safeSheetText_(admin.username), getTimestamp()]]);
    return { ok: true, rollNumber: student[1], className: student[4] };
  } finally { lock.releaseLock(); }
}

function listAdmissionApplications_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var sheet = getAdmissionSheet_();
  var matchTransaction = createTransactionMatcher_();
  var values = sheet.getDataRange().getDisplayValues();
  var headers = values[0] || ADMISSIONS_HEADERS;
  var records = values.slice(1).filter(function (row) { return row[0]; }).map(function (row) {
    var record = {};
    headers.forEach(function (header, index) { record[header] = row[index] || ''; });
    var schoolKey = Object.keys(SCHOOL_FEE_SOURCES).find(function (key) { return SCHOOL_FEE_SOURCES[key].name === record['School Name']; });
    record['Transaction Matching Status'] = matchTransaction(record['Payment Method'], record['UTR Reference Number'], record['Admission Fee'], record['Application ID'], schoolKey);
    return record;
  });
  if (admin.role !== 'superadmin') {
    var authorizedSchool = SCHOOL_FEE_SOURCES[admin.school];
    if (!authorizedSchool) throw new Error('Admin school access is not configured.');
    records = records.filter(function (record) { return record['School Name'] === authorizedSchool.name; });
  }
  var schoolFilter = String(payload.school || '').trim().toLowerCase();
  if (admin.role === 'superadmin' && schoolFilter && SCHOOL_FEE_SOURCES[schoolFilter]) {
    records = records.filter(function (record) { return record['School Name'] === SCHOOL_FEE_SOURCES[schoolFilter].name; });
  }
  var classFilter = String(payload.className || '').trim().toLowerCase();
  var paymentFilter = String(payload.paymentStatus || '').trim().toLowerCase();
  var applicationFilter = String(payload.applicationStatus || '').trim().toLowerCase();
  var dateFrom = String(payload.dateFrom || '').trim();
  var dateTo = String(payload.dateTo || '').trim();
  var search = String(payload.search || '').trim().toLowerCase();
  records = records.filter(function (record) {
    var date = String(record['Application Date'] || '').slice(0, 10);
    var searchable = [
      record['Application ID'], record['Student Full Name'], record['Phone Number'],
      record['UTR Reference Number']
    ].join(' ').toLowerCase();
    return (!classFilter || String(record['Admission Class']).toLowerCase() === classFilter) &&
      (!paymentFilter || String(record['Payment Status']).toLowerCase() === paymentFilter) &&
      (!applicationFilter || String(record['Application Status']).toLowerCase() === applicationFilter) &&
      (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo) &&
      (!search || searchable.indexOf(search) >= 0);
  });
  records.reverse();
  return { ok: true, applications: records.slice(0, 1000), truncated: records.length > 1000 };
}

function admissionApplicationHistory_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var applicationId = requiredText_(payload.applicationId, 'Application ID', 80);
  var sheet = getAdmissionSheet_();
  var rowNumber = findCellRow_(sheet, 1, applicationId);
  if (!rowNumber) throw new Error('Application not found.');
  var record = sheet.getRange(rowNumber, 1, 1, ADMISSIONS_HEADERS.length).getDisplayValues()[0];
  if (admin.role !== 'superadmin') {
    var authorizedSchool = SCHOOL_FEE_SOURCES[admin.school];
    if (!authorizedSchool || record[2] !== authorizedSchool.name) throw new Error('You can only view your school applications.');
  }
  var audit = getAdmissionAuditSheet_();
  var rows = audit.getDataRange().getDisplayValues().slice(1).filter(function (row) { return row[0] === applicationId; });
  return {
    ok: true,
    history: rows.reverse().map(function (row) {
      return { timestamp: row[1], adminUser: row[2], action: row[3], field: row[4], previousValue: row[5], newValue: row[6] };
    })
  };
}

function createVerifiedStudentRecord_(applicationRow, admin) {
  var sheet = getVerifiedStudentSheet_();
  var existingRow = findCellRow_(sheet, 17, applicationRow[0]);
  if (existingRow) {
    var existing = sheet.getRange(existingRow, 1, 1, VERIFIED_STUDENT_HEADERS.length).getDisplayValues()[0];
    if (!existing[0] || !existing[1]) throw new Error('The existing verified student record is incomplete.');
    return { studentId: existing[0], rollNumber: existing[1] };
  }
  var schoolKey = Object.keys(SCHOOL_FEE_SOURCES).find(function (key) {
    return SCHOOL_FEE_SOURCES[key].name === String(applicationRow[2] || '');
  });
  if (!schoolKey) throw new Error('The application school could not be resolved.');
  var studentId = newStudentId_(schoolKey);
  var rollNumber = nextClassRollNumber_(schoolKey, applicationRow[10]);
  var approvedAt = getTimestamp();
  sheet.appendRow([
    studentId, rollNumber, schoolKey, applicationRow[2], applicationRow[3],
    applicationRow[4], applicationRow[5], applicationRow[6], applicationRow[7],
    applicationRow[8], applicationRow[9], applicationRow[10], applicationRow[11],
    applicationRow[12], applicationRow[13], applicationRow[1], applicationRow[0],
    approvedAt, admin.username
  ]);
  return { studentId: studentId, rollNumber: rollNumber };
}

function updateAdmissionApplication_(payload) {
  var admin = admissionAdminForToken_(payload.token);
  var applicationId = requiredText_(payload.applicationId, 'Application ID', 80);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getAdmissionSheet_();
    getAdmissionAuditSheet_();
    var rowNumber = findCellRow_(sheet, 1, applicationId);
    if (!rowNumber) throw new Error('Application not found.');
    var row = sheet.getRange(rowNumber, 1, 1, ADMISSIONS_HEADERS.length).getValues()[0];
    if (admin.role !== 'superadmin') {
      var authorizedSchool = SCHOOL_FEE_SOURCES[admin.school];
      if (!authorizedSchool || String(row[2]) !== authorizedSchool.name) throw new Error('You can only update your school applications.');
    }
    var action = String(payload.updateType || '').trim();
    var oldValue = '';
    var newValue = '';
    var field = '';
    var timestamp = getTimestamp();
    var schoolKey = Object.keys(SCHOOL_FEE_SOURCES).find(function (key) { return SCHOOL_FEE_SOURCES[key].name === String(row[2] || ''); });
    var matchStatus = createTransactionMatcher_()(row[15], row[16], row[14], applicationId, schoolKey);

    if (action === 'verify-payment') {
      if (row[17] === 'VERIFIED / PAID') return { ok: true, unchanged: true, paymentStatus: row[17], matchingStatus: matchStatus };
      if (row[17] !== 'PENDING VERIFICATION' || !String(row[16] || '').trim()) {
        throw new Error('Only a submitted UPI payment with a UTR can be verified.');
      }
      if (matchStatus !== 'MATCHED') throw new Error('The UTR and exact admission fee must match one unused credit transaction before payment verification.');
      field = 'Payment Status';
      oldValue = row[17];
      newValue = 'VERIFIED / PAID';
      row[17] = newValue;
      row[19] = timestamp;
      row[20] = safeSheetText_(admin.username);
      row[23] = matchStatus;
      sheet.getRange(rowNumber, 18, 1, 7).setValues([row.slice(17, 24)]);
    } else if (action === 'mark-cash-collected') {
      if (row[17] === 'VERIFIED / PAID') return { ok: true, unchanged: true, paymentStatus: row[17] };
      if (row[15] !== 'Cash' || row[17] !== 'CASH – PENDING COLLECTION') {
        throw new Error('Only a pending cash application can be marked collected.');
      }
      field = 'Payment Status';
      oldValue = row[17];
      newValue = 'VERIFIED / PAID';
      row[17] = newValue;
      row[19] = timestamp;
      row[20] = safeSheetText_(admin.username);
      row[23] = 'NOT APPLICABLE';
      sheet.getRange(rowNumber, 18, 1, 7).setValues([row.slice(17, 24)]);
    } else if (action === 'approve-admission') {
      if (row[18] === 'APPROVED') {
        var existingStudentRow = findCellRow_(getVerifiedStudentSheet_(), 17, applicationId);
        if (existingStudentRow) {
          var approvedStudent = getVerifiedStudentSheet_().getRange(existingStudentRow, 1, 1, VERIFIED_STUDENT_HEADERS.length).getDisplayValues()[0];
          return { ok: true, unchanged: true, studentId: approvedStudent[0], rollNumber: approvedStudent[1] };
        }
      }
      if (row[18] === 'REJECTED') throw new Error('A rejected application cannot be approved.');
      if (row[17] !== 'VERIFIED / PAID') {
        throw new Error(row[15] === 'Cash'
          ? 'Confirm cash collection before approving this student.'
          : 'Verify the matched UPI transaction before approving this student.');
      }
      if (row[15] !== 'Cash' && matchStatus !== 'MATCHED') {
        throw new Error('The UTR and exact admission fee must match one unused credit transaction before approval.');
      }
      getVerifiedStudentSheet_();
      getVerifiedPaymentSheet_();
      getAdmissionAuditSheet_();
      var student = createVerifiedStudentRecord_(row, admin);
      recordAdmissionPayment_(row, student.studentId, student.rollNumber, admin);
      oldValue = row[18];
      newValue = 'APPROVED';
      field = 'Application Status';
      row[18] = newValue;
      row[23] = matchStatus;
      row[24] = student.studentId;
      row[25] = student.rollNumber;
      sheet.getRange(rowNumber, 18, 1, 9).setValues([row.slice(17, 26)]);
      appendAdmissionAudit_(applicationId, admin.username, action, field, oldValue, newValue);
      appendAdmissionAudit_(applicationId, admin.username, 'STUDENT_CREATED', 'Student ID / Roll Number', '', student.studentId + ' / ' + student.rollNumber);
      return { ok: true, applicationId: applicationId, studentId: student.studentId, rollNumber: student.rollNumber };
    } else if (action === 'reject-admission') {
      if (row[18] === 'APPROVED') throw new Error('An approved student cannot be rejected from this action.');
      field = 'Application Status';
      oldValue = row[18];
      newValue = 'REJECTED';
      row[18] = newValue;
      sheet.getRange(rowNumber, 19).setValue(newValue);
    } else if (action === 'set-payment-status') {
      newValue = String(payload.value || '').trim();
      if (['REJECTED', 'REFUNDED'].indexOf(newValue) < 0) throw new Error('Choose a valid payment status.');
      if (newValue === 'REFUNDED' && admin.role !== 'superadmin') throw new Error('Only the Super Admin can mark a payment as refunded.');
      if (newValue === 'REJECTED' && row[17] === 'VERIFIED / PAID') throw new Error('A verified payment cannot be rejected; use the refund workflow.');
      field = 'Payment Status';
      oldValue = row[17];
      row[17] = newValue;
      row[19] = timestamp;
      row[20] = safeSheetText_(admin.username);
      sheet.getRange(rowNumber, 18, 1, 4).setValues([[row[17], row[18], row[19], row[20]]]);
    } else if (action === 'set-application-status') {
      newValue = String(payload.value || '').trim();
      if (['SUBMITTED', 'UNDER REVIEW'].indexOf(newValue) < 0) {
        throw new Error('Use Approve Student or Reject Application for final decisions.');
      }
      if (row[18] === 'APPROVED' || row[18] === 'REJECTED') throw new Error('A final application decision cannot be overwritten.');
      field = 'Application Status';
      oldValue = row[18];
      row[18] = newValue;
      sheet.getRange(rowNumber, 19).setValue(newValue);
    } else {
      throw new Error('Choose a valid application update.');
    }
    appendAdmissionAudit_(applicationId, admin.username, action, field, oldValue, newValue);
    return { ok: true, applicationId: applicationId, field: field, value: newValue, matchingStatus: matchStatus };
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
