(function () {
  const ENDPOINT = "https://script.google.com/macros/s/AKfycbyqVhf52X_X2GNVh3ScL6CjvTYZPL8e0RlBSnagJaCvevL8G-R1nlpMx0mHJuVP9JpOTA/exec";
  const REQUIRED_VERSION = "statement-admissions-v5";
  let versionCheck = null;

  async function post(payload) {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    const body = await response.text();
    let result;
    try {
      result = JSON.parse(body);
    } catch (error) {
      throw new Error("The Apps Script backend returned an unreadable response.");
    }
    if (!response.ok || !result.ok) {
      throw new Error(result.error || `The Apps Script backend returned HTTP ${response.status}.`);
    }
    return result;
  }

  async function ensureBackend() {
    if (!versionCheck) {
      versionCheck = post({ action: "healthCheck" }).then((result) => {
        if (result.version !== REQUIRED_VERSION) {
          throw new Error("The admissions backend has not been redeployed yet. Please contact the site administrator.");
        }
        return true;
      }).catch((error) => {
        versionCheck = null;
        throw error;
      });
    }
    return versionCheck;
  }

  window.PACNativeForms = {
    async request(action, payload) {
      await ensureBackend();
      return post({ ...payload, action });
    }
  };
})();
