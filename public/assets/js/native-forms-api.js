(function () {
  const ENDPOINT = "https://script.google.com/macros/s/AKfycbz_jZzRhbZriLZ_Pc92bepAtfODlGVFBzieWziugxMs6p0mzZuNwZYJUAcfggrcd8rO/exec";
  const REQUIRED_VERSION = "statement-admissions-v14-school-news";
  const ADMIN_SESSION_KEY = "prayasSecureAdminToken";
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
      if (controller && controller.signal.aborted && ["bookRallyCatalogue", "amarPatharCatalogue"].includes(payload.action)) {
        throw new Error("The catalogue did not respond within 15 seconds. Please try again.");
      }
      if (controller && controller.signal.aborted && payload.action === "healthCheck") {
        throw new Error("The Apps Script backend did not respond within 10 seconds. Please try again.");
      }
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
      versionCheck = post({ action: "healthCheck" }, 10000).then((result) => {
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
    getAdminSessionToken() {
      return sessionStorage.getItem(ADMIN_SESSION_KEY);
    },
    saveAdminSessionToken(token) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, token);
    },
    clearAdminSessionToken() {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    },
    async request(action, payload) {
      if (action !== "bookRallyCatalogue") await ensureBackend();
      const timeoutMs = ["bookRallyCatalogue", "amarPatharCatalogue"].includes(action) ? 15000 :
        ["submitAdmission", "submitWebsiteRequest", "submitPublicationPrintRequest", "bookRallyOrderQuote", "createBookRallyOrderPaymentIntent", "publicationsOrderQuote", "createPublicationsOrderPaymentIntent", "uploadBankStatement", "newsFeedPublish", "chitrakalaSubmitAdmission", "chitrakalaSubmitPayment", "chitrakalaReview", "computerSubmitAdmission", "computerReviewAdmission", "computerRecordPayment", "sangeetSubmitAdmission", "sangeetFindStudent", "sangeetReviewAdmission", "sangeetReviewPayment", "sangeetRecordPayment", "kabyaSubmitAdmission", "kabyaReviewAdmission", "kabyaRecordPayment"].includes(action) ? 60000 : null;
      return post({ ...payload, action }, timeoutMs);
    }
  };
})();
