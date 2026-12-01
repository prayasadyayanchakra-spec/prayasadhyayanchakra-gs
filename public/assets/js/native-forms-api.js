(function () {
  const ENDPOINT = "https://script.google.com/macros/s/AKfycbwfT8fJizfZls9UfZgpbCQVfGY2HY2sdSnkVWs6BdCOG5Tdmu1pNn_-A-nLpfIVm6zsVA/exec";
  const REQUIRED_VERSION = "statement-admissions-v5";
  let versionCheck = null;

  async function post(payload, timeoutMs) {
    const controller = timeoutMs ? new AbortController() : null;
    const timeoutId = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
        ...(controller ? { signal: controller.signal } : {})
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
    } catch (error) {
      if (controller && controller.signal.aborted) {
        throw new Error("The server did not confirm the save within 60 seconds. It may still finish processing; submitting again with this form is safe.");
      }
      throw error;
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
    }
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
      return post({ ...payload, action }, action === "submitAdmission" ? 60000 : null);
    }
  };
})();
