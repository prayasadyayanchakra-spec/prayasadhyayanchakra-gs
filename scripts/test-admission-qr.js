const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

class Element {
  constructor(value = "") {
    this.value = value;
    this.hidden = false;
    this.disabled = false;
    this.listeners = {};
    this.classList = { toggle() {} };
    this.selectedOptions = [{ textContent: "Test school" }];
  }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  replaceChildren() { this.value = ""; }
  add() {}
  removeAttribute() {}
}

async function setup(base) {
  const elements = new Map();
  const get = (id) => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const school = get("admission-school");
  const classSelect = get("admission-class");
  const radios = ["Google Pay", "PhonePe", "Paytm", "Cash"].map((value) => Object.assign(new Element(value), { checked: false }));
  const method = { get value() { const selected = radios.find((radio) => radio.checked); return selected ? selected.value : ""; } };
  const form = get("admission-form");
  form.elements = {
    paymentMethod: method,
    className: classSelect,
    fullName: new Element(),
    namedItem(name) { return this[name]; }
  };
  form.querySelectorAll = () => radios;
  const storage = new Map();
  let fail = true;
  const calls = [];
  const context = vm.createContext({
    document: { getElementById: get, querySelectorAll: () => [] },
    window: {
      location: { search: "" },
      PACSchoolPaymentQr: { bokakhat: "bokakhatjatiyabidyalayaupiqrcode.jpeg" },
      PACNativeForms: { request: async (action, payload) => {
        calls.push({ action, payload });
        if (action === "admissionOptions") return { classes: [{ className: "V", admissionFee: 100 }] };
        if (fail) throw new Error("Network failed");
        return { source: "bokakhat", className: "V", feeType: "admission", amount: 100, paymentMethod: "Google Pay", paymentReference: "PAC-TEST" };
      } }
    },
    sessionStorage: {
      getItem: (key) => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    },
    FormData: class {
      entries() { return Object.entries({ school: school.value, className: classSelect.value, paymentMethod: method.value }); }
    },
    URLSearchParams,
    RadioNodeList: class {},
    Option: class {},
    console
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", base, "school", "admission.js"), "utf8"), context);
  school.value = "bokakhat";
  school.listeners.change();
  await new Promise((resolve) => setImmediate(resolve));
  classSelect.value = "V";
  classSelect.listeners.change();
  radios[0].checked = true;
  radios[0].listeners.change();
  get("admission-qr-image").listeners.load();
  return { get, school, classSelect, radios, storage, calls, allowRequest: () => { fail = false; } };
}

for (const base of ["pages", "public/pages"]) {
  test(`${base}: QR failure preserves claim and retries without another payment`, async () => {
    const app = await setup(base);
    assert.equal(app.get("admission-qr-image").hidden, false);
    await app.get("admission-qr-paid").listeners.click();
    assert.match(app.get("admission-notice").textContent, /Do not pay again/);
    assert.equal(app.get("admission-qr-image").hidden, true);
    assert.equal(app.get("open-upi-button").disabled, true);
    assert.equal(app.get("admission-qr-paid").disabled, false);
    assert.equal(JSON.parse(app.storage.get("pac-admission-draft-v1")).qrClaim.amount, 100);
    app.school.value = "other";
    app.school.listeners.change();
    assert.equal(app.school.value, "bokakhat");
    app.allowRequest();
    await app.get("admission-qr-paid").listeners.click();
    assert.equal(app.get("utr-field").hidden, false);
    assert.equal(app.calls.filter((call) => call.action === "createPaymentIntent").length, 2);
  });
}
