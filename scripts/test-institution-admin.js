const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const backendPaths = [
  path.join(__dirname, '..', 'pages', 'school-fund-management', 'PAYMENT_STATEMENT_APPS_SCRIPT.js'),
  path.join(__dirname, '..', 'public', 'pages', 'school-fund-management', 'PAYMENT_STATEMENT_APPS_SCRIPT.js')
];
const expectedApiEndpoint = 'https://script.google.com/macros/s/AKfycby6zOLcovw5LyWi9IKbVMVkGfCZm-J9EiOHNJGOVKQHf0Y7NjzO9IqOtkEJo-HyhmytVA/exec';
const expectedVerifyEndpoint = 'https://script.google.com/macros/s/AKfycbz2eCdyRGE8mwZCb--H442EbU8xkNrtWIPBJ7OPcOAFtExwK7HA0NlS5TknvhkgZDzUiw/exec';

for (const backendPath of backendPaths) {
  const source = fs.readFileSync(backendPath, 'utf8');
  const match = source.match(/function createSchoolAdmin_\(payload\) \{[\s\S]*?\n\}/);
  assert.ok(match, `createSchoolAdmin_ should exist in ${backendPath}`);

  const users = [];
  let savedUsers;
  const context = {
    ADMISSIONS_ADMINS_PROPERTY: 'PRAYAS_ADMISSIONS_ADMIN_USERS',
    admissionAdminForToken_: () => ({ role: 'superadmin', username: 'root' }),
    requiredText_: (value, label) => {
      const text = String(value || '').trim();
      if (!text) throw new Error(`${label} is required.`);
      return text;
    },
    SCHOOL_FEE_SOURCES: {},
    LockService: {
      getScriptLock: () => ({ waitLock() {}, releaseLock() {} })
    },
    admissionUsers_: () => users,
    getAdmissionAuditSheet_: () => {},
    Utilities: { getUuid: () => 'test-salt' },
    admissionPasswordHash_: (password, salt) => `${password}:${salt}`,
    PropertiesService: {
      getScriptProperties: () => ({
        setProperty: (_key, value) => { savedUsers = JSON.parse(value); }
      })
    },
    appendAdmissionAudit_: () => {}
  };
  vm.runInNewContext(match[0], context);

  const result = context.createSchoolAdmin_({
    token: 'superadmin-session',
    username: 'bookrallyadmin',
    password: 'temporary-password',
    displayName: 'Prayas Book Rally',
    school: 'book-rally'
  });
  assert.equal(result.ok, true);
  assert.equal(result.school, 'book-rally');
  assert.equal(savedUsers[0].role, 'book-rally-admin');

  assert.throws(
    () => context.createSchoolAdmin_({
      token: 'superadmin-session',
      username: 'invalidadmin',
      password: 'temporary-password',
      school: 'unknown'
    }),
    /Choose a valid institution/
  );
  assert.throws(
    () => context.createSchoolAdmin_({
      token: 'superadmin-session',
      username: 'prototypeadmin',
      password: 'temporary-password',
      school: 'constructor'
    }),
    /Choose a valid institution/
  );
}

for (const backendPath of backendPaths) {
  assert.match(
    fs.readFileSync(backendPath, 'utf8'),
    /var SCRIPT_VERSION = 'statement-admissions-v14-school-news';/
  );
}

for (const frontendPath of [
  path.join(__dirname, '..', 'assets', 'js', 'native-forms-api.js'),
  path.join(__dirname, '..', 'public', 'assets', 'js', 'native-forms-api.js')
]) {
  const source = fs.readFileSync(frontendPath, 'utf8');
  assert.match(source, /const REQUIRED_VERSION = "statement-admissions-v14-school-news";/);
  assert.ok(source.includes(expectedApiEndpoint), `Expected deployment URL in ${frontendPath}`);
}

for (const verifyPath of [
  path.join(__dirname, '..', 'pages', 'payment-verify.html'),
  path.join(__dirname, '..', 'public', 'pages', 'payment-verify.html')
]) {
  const source = fs.readFileSync(verifyPath, 'utf8');
  assert.ok(source.includes(expectedVerifyEndpoint), `Expected deployment URL in ${verifyPath}`);
}

console.log('Institution admin creation accepts Book Rally and rejects unknown institutions.');