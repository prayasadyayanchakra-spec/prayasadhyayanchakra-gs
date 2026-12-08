const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const backendPaths = [
  path.join(__dirname, '..', 'pages', 'school-fund-management', 'PAYMENT_STATEMENT_APPS_SCRIPT.js'),
  path.join(__dirname, '..', 'public', 'pages', 'school-fund-management', 'PAYMENT_STATEMENT_APPS_SCRIPT.js')
];

for (const backendPath of backendPaths) {
  const source = fs.readFileSync(backendPath, 'utf8');
  const cached = new Map();
  const scriptProperties = new Map([['PRAYAS_PUBLICATIONS_UPI_ID', 'harshadeepborgohain662@okicici']]);
  let managedRows = [
    ['MANAGED-1', 'Managed book', 'Author', 'Description', '500.00', '4', '', '']
  ];
  let fetchCount = 0;
  const context = vm.createContext({
    UrlFetchApp: {
      fetch: () => {
        fetchCount += 1;
        return {
          getResponseCode: () => 200,
          getContentText: () => 'Book ID,Book Name,Description,Book Image,PDF Link,Available Qty,Rate\r\nCSV-1,CSV book,,,,5,"₹1,440.00"'
        };
      }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) => scriptProperties.get(key) || ''
      })
    },
    CacheService: {
      getScriptCache: () => ({
        put: (key, value) => cached.set(key, value),
        get: (key) => cached.get(key) || null
      })
    },
    Utilities: { getUuid: () => '11111111-1111-4111-8111-111111111111' }
  });
  vm.runInContext(source, context);
  context.tradingSheet_ = () => ({});
  context.institutionRows_ = () => managedRows;

  const managedQuote = context.publicationsOrderQuote_('MANAGED-1', 2, 'publications-prayas');
  assert.equal(managedQuote.ok, true);
  assert.equal(managedQuote.unitPrice, 500);
  assert.equal(managedQuote.amount, 1000);
  assert.equal(fetchCount, 0, 'Managed catalogue rate should take precedence over the published CSV.');
  assert.throws(() => context.publicationsOrderQuote_('MANAGED-1', 5, 'publications-prayas'), /quantity is not available/);

  managedRows = [];
  const csvQuote = context.publicationsOrderQuote_('CSV-1', 2, 'publications-other');
  assert.equal(csvQuote.unitPrice, 1440);
  assert.equal(csvQuote.amount, 2880);
  assert.equal(fetchCount, 1);
  assert.throws(() => context.publicationsOrderQuote_('CSV-1', 6, 'publications-other'), /quantity is not available/);

  const intent = context.createPublicationsOrderPaymentIntent_({
    source: 'publications-other',
    itemId: 'CSV-1',
    quantity: 2
  });
  assert.equal(intent.amount, 2880);
  assert.equal(intent.upiId, 'harshadeepborgohain662@okicici');
  assert.match(intent.paymentReference, /^PUB-[A-F0-9]{32}$/);
  assert.doesNotThrow(() => context.validatePublicationsOrderPaymentIntent_(intent.paymentReference, csvQuote));
  assert.throws(() => context.validatePublicationsOrderPaymentIntent_(intent.paymentReference, { ...csvQuote, amount: 1 }), /does not match/);
  const transactions = {
    byUtr: { UTR123456789: [{ amount: 288000, type: 'credit', school: 'Prayas Publications' }] },
    claimed: {}
  };
  assert.equal(context.transactionMatchStatus_('UTR123456789', 2880, transactions, 'ORDER-1', 'publications'), 'MATCHED');
  assert.equal(context.transactionMatchStatus_('UTR123456789', 2879, transactions, 'ORDER-1', 'publications'), 'NOT MATCHED');
  transactions.claimed.UTR123456789 = ['ORDER-2'];
  assert.equal(context.transactionMatchStatus_('UTR123456789', 2880, transactions, 'ORDER-1', 'publications'), 'DUPLICATE TRANSACTION');
}

console.log('Publications pricing, stock checks, exact-amount intent, and separate VPA configuration passed.');
