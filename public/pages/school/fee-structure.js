(function () {
  const sources = {
    bokakhat: "https://docs.google.com/spreadsheets/d/e/2PACX-1vS_sE3_xu9yygPS3kMtL8jxfoMxNBrgE9Jva8uPf3AJsvgR1nY1wd_GGVF-1dG4A7oQiJzr3J1VSfV2/pub?gid=1534022454&single=true&output=csv",
    brahmaputra: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRnsSrQcl2zaBoUJmEMCt-nfXb9cOySewd8NJVOrx3T2LZmcXLIVjNeawXx60wjqMw6xH5pBwfGeMFE/pub?gid=657861176&single=true&output=csv",
    mohuramukh: "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0porGZNVIhGUQQgzSOmXvii8_hRA-PsWXJ5SiuL7i427xAK3qFglB9oZjpp12HgQlA1zOF2hwWCT2/pub?gid=670481466&single=true&output=csv"
  };

  function parseCsv(text) {
    const rows = [];
    let row = [], field = "", quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      if (char === '"') {
        if (quoted && text[i + 1] === '"') { field += '"'; i += 1; }
        else quoted = !quoted;
      } else if (char === "," && !quoted) {
        row.push(field.trim()); field = "";
      } else if ((char === "\n" || char === "\r") && !quoted) {
        if (char === "\r" && text[i + 1] === "\n") i += 1;
        row.push(field.trim()); rows.push(row); row = []; field = "";
      } else field += char;
    }
    if (quoted) throw new Error("The fee sheet contains invalid CSV.");
    row.push(field.trim()); rows.push(row);
    return rows;
  }

  function readClasses(rows) {
    const result = new Map();
    let current = null;
    rows.forEach((row) => {
      row[0] = (row[0] || "").replace(/^\uFEFF/, "");
      if (row[0].toUpperCase() === "CLASS") {
        const name = (row[1] || "").trim();
        if (!name || result.has(name)) throw new Error("The fee sheet has a missing or duplicate class.");
        current = [];
        result.set(name, current);
      } else if (current && row.some((value) => value !== "")) {
        current.push(row);
      }
    });
    if (!result.size || Array.from(result.values()).some((items) => items.length < 2)) {
      throw new Error("The fee sheet has no valid class fee tables.");
    }
    return result;
  }

  async function load(school, signal) {
    if (!Object.prototype.hasOwnProperty.call(sources, school)) throw new Error("Choose a valid school.");
    const response = await fetch(sources[school], { signal });
    if (!response.ok) throw new Error("The fee sheet could not be loaded.");
    return readClasses(parseCsv(await response.text()));
  }

  window.PACSchoolFeeStructure = { load };
}());
