const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

class Element {
  constructor(tag = "") {
    this.tag = tag;
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.classList = { add() {}, toggle() {} };
    this.hidden = false;
  }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.append(child); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  querySelectorAll() { return []; }
  reset() {}
  showModal() { this.open = true; }
  insertRow() { const row = new Element("tr"); this.append(row); return row; }
  insertCell() { const cell = new Element("td"); this.append(cell); return cell; }
  click() { this.listeners.click({ target: this, preventDefault() {} }); }
}

async function loadPortal(base, monthlyDues, yearlyDues) {
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const data = {
    found: true,
    student: { studentId: "test", rollNumber: "2", schoolKey: "bokakhat", schoolName: "Test", className: "V", fullName: "Test" },
    monthlyDues,
    yearlyDues,
    paymentHistory: [],
    outstandingAmount: 150
  };
  const context = vm.createContext({
    document: { getElementById: element, createElement: (tag) => new Element(tag) },
    window: {
      PACNativeForms: { request: async () => data },
      PACSchoolPaymentQr: { bokakhat: "bokakhatjatiyabidyalayaupiqrcode.jpeg" },
      crypto: { getRandomValues: (bytes) => bytes.fill(1) }
    },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    FormData: class { get(key) { return { school: "bokakhat", className: "V", rollNumber: "2" }[key]; } },
    console
  });
  const source = fs.readFileSync(path.join(__dirname, "..", base, "school", "student-fees.js"), "utf8");
  vm.runInContext(source, context);
  element("student-lookup-form").listeners.submit({ preventDefault() {} });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(element("student-fee-status").textContent, "Fee details loaded. Only verified payments count as paid.");
  return element;
}

const due = (feeType, period, status, amount) => ({ feeType, period, status, amount });
const cardTitle = (card) => card.children[0].children[0].children[0].textContent;

for (const base of ["pages", "public/pages"]) {
  test(`${base}: monthly cards and payment dialog explain the late fine`, async () => {
    const element = await loadPortal(base,
      [{ ...due("monthly", "2027-04", "DUE", 110), baseFee: 100, lateFine: 10, lateDays: 2 }],
      []);
    const card = element("monthly-dues").children[0];
    assert.match(card.children.find((child) => child.tag === "small").textContent, /₹100\.00.*₹10\.00.*2 days/);
    card.children.find((child) => child.tag === "button").click();
    assert.equal(element("payment-amount").textContent, "₹110.00");
    assert.match(element("payment-fine-note").textContent, /bank transaction date.*statement must be imported/);
    assert.equal(element("payment-fine-note").hidden, false);
  });

  test(`${base}: March has distinct monthly and yearly payment cards`, async () => {
    const element = await loadPortal(base,
      [due("monthly", "2027-03", "DUE", 50)],
      [due("yearly", "2027-2028", "DUE", 100), due("yearly", "2026-2027", "PAID", 75)]);
    const pair = element("monthly-dues").children[0];
    assert.equal(pair.attributes["aria-label"], "March 2027 monthly and yearly fees");
    assert.deepEqual(pair.children.map(cardTitle), ["March 2027", "Yearly fee · 2027-2028"]);
    assert.equal(pair.children.filter((card) => card.children.some((child) => child.tag === "button")).length, 2);
    assert.deepEqual(element("yearly-dues").children.map(cardTitle), ["Yearly fee · 2026-2027"]);
    pair.children[1].children.find((child) => child.tag === "button").click();
    assert.equal(element("payment-dialog-title").textContent, "Yearly fee · 2027-2028");
    assert.equal(element("payment-amount").textContent, "₹100.00");
  });

  test(`${base}: upcoming March moves its preview from yearly dues when revealed`, async () => {
    const months = ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]
      .map((period) => due("monthly", period, "UPCOMING", 50));
    const element = await loadPortal(base, months, [due("yearly", "2027-2028", "UPCOMING", 100)]);
    assert.equal(element("monthly-dues").children.length, 4);
    assert.equal(element("yearly-dues").children.length, 1);
    element("monthly-dues-more").click();
    const pair = element("monthly-dues").children.find((child) => child.className === "march-fee-pair");
    assert.deepEqual(pair.children.map(cardTitle), ["March 2027", "Yearly fee · 2027-2028"]);
    assert.equal(pair.children[1].children.some((child) => child.tag === "button"), false);
    assert.equal(element("yearly-dues").children.length, 0);
    assert.equal(element("yearly-dues-section").hidden, true);
  });

  test(`${base}: unpaired and legacy yearly fees stay separate`, async () => {
    const element = await loadPortal(base,
      [due("monthly", "2026-03", "DUE", 50), due("monthly", "2027-03", "DUE", 50)],
      [due("yearly", "2026-2027", "DUE", 100), due("yearly", "2028-2029", "UPCOMING", 120)]);
    assert.equal(element("monthly-dues").children.some((child) => child.className === "march-fee-pair"), false);
    assert.deepEqual(element("yearly-dues").children.map(cardTitle), ["Yearly fee · 2026-2027", "Yearly fee · 2028-2029"]);
  });
}
