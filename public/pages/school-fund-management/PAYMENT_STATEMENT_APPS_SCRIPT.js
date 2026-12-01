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
var SCRIPT_VERSION = 'statement-payee-details-v3';
var TRANSACTION_HEADERS = ['Transaction Date', 'Value Date', 'Description', 'Reference / UTR', 'Debit', 'Credit', 'Balance', 'Account Holder Name', 'School', 'Source File', 'Uploaded At', 'Uploaded By', 'Transaction Key', 'IFSC', 'Masked Account Number', 'UPI ID', 'Mode', 'Branch'];
var LEGACY_TRANSACTION_HEADERS = ['Transaction Date', 'Value Date', 'Description', 'Reference / UTR', 'Debit', 'Credit', 'Balance', 'Account Holder Name', 'School', 'Source File', 'Uploaded At', 'Uploaded By', 'Transaction Key'];
var PREVIOUS_TRANSACTION_HEADERS = ['Transaction Date', 'Value Date', 'Description', 'Reference / UTR', 'Debit', 'Credit', 'Balance', 'School', 'Source File', 'Uploaded At', 'Uploaded By', 'Transaction Key'];

function doPost(event) {
  var masterSpreadsheet = null;
  try {
    var payload = JSON.parse((event && event.postData && event.postData.contents) || '{}');
    if (payload.action === 'healthCheck') return jsonResponse({ ok: true, version: SCRIPT_VERSION });
    if (!payload.statement) return jsonResponse({ ok: false, error: 'Statement content is required.' });

    var csvRows = parseCsv(String(payload.statement));
    if (csvRows.length < 2) return jsonResponse({ ok: false, error: 'The uploaded statement has no transaction rows.' });

    masterSpreadsheet = getMasterSpreadsheet();
    var columns = mapColumns(csvRows[0]);
    var creditSheet = getOrCreateTransactionSheet(masterSpreadsheet, CREDIT_SHEET_NAME);
    var debitSheet = getOrCreateTransactionSheet(masterSpreadsheet, DEBIT_SHEET_NAME);
    var duplicateSheet = getOrCreateTransactionSheet(masterSpreadsheet, DUPLICATE_SHEET_NAME);
    var keySet = {};
    readExistingKeys(creditSheet).concat(readExistingKeys(debitSheet), readExistingKeys(duplicateSheet)).forEach(function (key) { keySet[key] = true; });
    var existingTransactions = indexTransactionsByFingerprint([creditSheet, debitSheet, duplicateSheet]);

    var uploadedAt = new Date();
    var addedCredit = [], addedDebit = [], duplicateRows = [], duplicateCount = 0, invalidCount = 0;
    csvRows.slice(1).forEach(function (sourceRow) {
      if (!sourceRow.some(function (cellValue) { return String(cellValue || '').trim(); })) return;
      var transaction = normalizeTransaction(sourceRow, columns, payload, uploadedAt);
      if (!transaction) { invalidCount += 1; return; }
      var existingFingerprint = transaction.fingerprint;
      var existingMatch = existingTransactions[existingFingerprint];
      if (!existingMatch) {
        existingFingerprint = transaction.fingerprintWithoutValueDate;
        existingMatch = existingTransactions[existingFingerprint];
      }
      if (existingMatch) {
        enrichExistingTransaction(existingMatch.sheet, existingMatch.rowNumber, transaction);
        delete existingTransactions[existingFingerprint];
        keySet[transaction.key] = true;
        keySet[transaction.legacyKey] = true;
        duplicateCount += 1;
        duplicateRows.push(transaction.values);
        return;
      }
      if (keySet[transaction.key] || keySet[transaction.legacyKey]) {
        duplicateCount += 1;
        duplicateRows.push(transaction.values);
        return;
      }
      keySet[transaction.key] = true;
      keySet[transaction.legacyKey] = true;
      if (transaction.type === 'credit') addedCredit.push(transaction.values);
      else addedDebit.push(transaction.values);
    });

    appendRows(creditSheet, addedCredit);
    appendRows(debitSheet, addedDebit);
    appendRows(duplicateSheet, duplicateRows);
    var exportedCredits = syncCreditTransactions(creditSheet);
    return jsonResponse({
      ok: true,
      added: addedCredit.length + addedDebit.length,
      addedCredit: addedCredit.length,
      addedDebit: addedDebit.length,
      duplicatesMoved: duplicateCount,
      duplicatesSkipped: 0,
      invalidRowsSkipped: invalidCount,
      exportedCredits: exportedCredits,
      masterSpreadsheetUrl: masterSpreadsheet.getUrl(),
      message: 'Statement processed successfully.'
    });
  } catch (error) {
    var message = String(error && error.message || error);
    if (masterSpreadsheet) message += ' Master spreadsheet: ' + masterSpreadsheet.getUrl();
    return jsonResponse({ ok: false, error: message, masterSpreadsheetUrl: masterSpreadsheet ? masterSpreadsheet.getUrl() : '' });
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
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, TRANSACTION_HEADERS.length).setValues(rows);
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

function normalizeHeader(value) { return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); }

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

function jsonResponse(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
