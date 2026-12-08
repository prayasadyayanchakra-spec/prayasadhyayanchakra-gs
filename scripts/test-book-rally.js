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
  let catalog = [['BOOK001', 'Sample Book', 'Author', 'Textbook', '420.00', '10', '', '']];
  const context = {
    BOOK_RALLY_CONFIG: {},
    BOOK_RALLY_BOOK_HEADERS: ['Book ID', 'Book Name', 'Author', 'Description', 'Rate', 'Available Qty', 'Book Image', 'PDF Link'],
    tradingSheet_: () => ({}),
    institutionRows_: () => catalog,
    requiredText_: (value, label, max) => {
      const text = String(value == null ? '' : value).trim();
      if (!text) throw new Error(`${label} is required.`);
      if (text.length > max) throw new Error(`${label} is too long.`);
      return text;
    },
    bookRallyAmount_: (value, allowZero) => {
      const amount = Number(value);
      if (!Number.isFinite(amount) || amount > 100000000 || (!allowZero && amount <= 0)) throw new Error('Enter a valid amount.');
      return amount;
    },
    CacheService: {
      getScriptCache: () => ({
        get: () => JSON.stringify({
          itemId: 'BOOK001',
          itemName: 'Sample Book',
          quantity: 2,
          amount: 840,
          paymentMethod: 'UPI QR'
        })
      })
    },
    Utilities: {
      getUuid: (() => {
        const ids = [
          '11111111-1111-4111-8111-111111111111',
          '22222222-2222-4222-8222-222222222222'
        ];
        return () => ids.shift();
      })()
    }
  };

  function loadFunction(name, signature) {
    const expression = new RegExp(`function ${name}\\(${signature}\\) \\{[\\s\\S]*?\\n\\}`);
    const match = source.match(expression);
    assert.ok(match, `${name} should exist in ${backendPath}`);
    vm.runInNewContext(match[0], context);
  }

  loadFunction('bookRallyOrderQuote_', 'itemId, quantity');
  loadFunction('bookRallyPaymentStatus_', 'matchingStatus');
  loadFunction('validateBookRallyOrderPaymentIntent_', 'paymentReference, quote, paymentMethod');
  loadFunction('bookRallyCatalogue_', '');
  loadFunction('generateBookRallyBookId_', 'rows');

  const quote = context.bookRallyOrderQuote_('BOOK001', 2);
  assert.equal(quote.ok, true);
  assert.equal(quote.itemName, 'Sample Book');
  assert.equal(quote.unitPrice, 420);
  assert.equal(quote.amount, 840);
  assert.throws(() => context.bookRallyOrderQuote_('UNKNOWN', 1), /no longer available/);
  assert.throws(() => context.bookRallyOrderQuote_('BOOK001', 1.5), /Quantity must be between 1 and 50/);
  assert.equal(context.bookRallyPaymentStatus_('MATCHED'), 'VERIFIED / PAID');
  assert.equal(context.bookRallyPaymentStatus_('PENDING VERIFICATION'), 'PENDING VERIFICATION');
  assert.equal(
    context.generateBookRallyBookId_([['BR-11111111111141118111111111111111']]),
    'BR-22222222222242228222222222222222'
  );
  const publicCatalogue = context.bookRallyCatalogue_();
  assert.equal(publicCatalogue.ok, true);
  assert.equal(publicCatalogue.items[0]['Book ID'], 'BOOK001');
  assert.equal(publicCatalogue.items[0]['Book Name'], 'Sample Book');
  assert.equal(publicCatalogue.items[0].Rate, '₹420.00');
  assert.deepEqual(Object.keys(publicCatalogue).sort(), ['items', 'ok']);
  catalog = catalog.concat([catalog[0]]);
  assert.throws(() => context.bookRallyCatalogue_(), /duplicate Book IDs/);

  const paymentReference = 'PAC-0123456789ABCDEF0123456789ABCDEF';
  assert.doesNotThrow(() => context.validateBookRallyOrderPaymentIntent_(paymentReference, quote, 'UPI QR'));
  assert.throws(() => context.validateBookRallyOrderPaymentIntent_(paymentReference, { ...quote, amount: 900 }, 'UPI QR'), /does not match/);
}

console.log('Book Rally order pricing, UPI intent validation, and payment matching status passed.');