(function (global) {
  const DATE_PATTERN = /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}[/-]\d{1,2})\b/;
  const AMOUNT_PATTERN = /-?\d[\d,]*(?:\.\d{1,2})?/g;

  function compact(value) {
    return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function groupItems(items) {
    const positioned = items
      .filter((item) => item && item.str && item.transform)
      .map((item) => ({ text: String(item.str).trim(), x: item.transform[4], y: item.transform[5], width: Number(item.width) || 0 }))
      .filter((item) => item.text)
      .sort((left, right) => right.y - left.y || left.x - right.x);
    const lines = [];

    positioned.forEach((item) => {
      let line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= 2);
      if (!line) {
        line = { y: item.y, items: [] };
        lines.push(line);
      }
      line.items.push(item);
    });

    lines.forEach((line) => {
      line.items.sort((left, right) => left.x - right.x);
      line.text = line.items.map((item) => item.text).join(" ");
      line.compact = compact(line.text);
    });
    return lines.sort((left, right) => right.y - left.y);
  }

  function headerPosition(items, aliases) {
    for (let start = 0; start < items.length; start += 1) {
      let value = "";
      let right = items[start].x;
      for (let end = start; end < Math.min(items.length, start + 5); end += 1) {
        value += compact(items[end].text);
        right = Math.max(right, items[end].x + items[end].width);
        if (aliases.some((alias) => value === alias || value.indexOf(alias) === 0)) {
          return { start: items[start].x, center: (items[start].x + right) / 2 };
        }
      }
    }
    return null;
  }

  function findColumns(lines, fallbackColumns) {
    const headerLine = lines.find((line) => /POSTDATE|POSTINGDATE|TRANSACTIONDATE/.test(line.compact));
    if (!headerLine) {
      if (fallbackColumns) return { header: { y: null, headerless: true }, columns: fallbackColumns };
      throw new Error("This PDF does not have the supported bank-statement transaction columns.");
    }

    const headerItems = lines
      .filter((line) => Math.abs(line.y - headerLine.y) <= 14)
      .flatMap((line) => line.items)
      .sort((left, right) => left.x - right.x || right.y - left.y);
    const header = {
      y: Math.max.apply(null, headerItems.map((item) => item.y)),
      items: headerItems,
      compact: compact(headerItems.map((item) => item.text).join(" "))
    };
    const columns = {
      transactionDate: headerPosition(headerItems, ["POSTDATE", "POSTINGDATE", "TRANSACTIONDATE"]),
      valueDate: headerPosition(headerItems, ["VALUEDATE"]),
      description: headerPosition(headerItems, ["DETAILS", "PARTICULARS", "DESCRIPTION", "NARRATION"]),
      reference: headerPosition(headerItems, ["CHEQUENUMBER", "CHEQUENO", "CHQNUMBER", "CHQNO", "REFERENCENO"]),
      debit: headerPosition(headerItems, ["WITHDRAWALS", "WITHDRAWAL", "DEBITAMOUNT", "DEBIT"]),
      credit: headerPosition(headerItems, ["DEPOSITS", "DEPOSIT", "CREDITAMOUNT", "CREDIT"]),
      balance: headerPosition(headerItems, ["BALANCE"])
    };
    if ([columns.transactionDate, columns.valueDate, columns.description, columns.debit, columns.credit, columns.balance].some((value) => value === null) ||
      !/VALUEDATE/.test(header.compact) ||
      !/DETAILS|PARTICULARS|DESCRIPTION|NARRATION/.test(header.compact)) {
      throw new Error("The PDF column headings could not be read. Use the original searchable bank-statement PDF.");
    }
    return { header, columns };
  }

  function columnBoundary(left, right) {
    return (left.center + right.center) / 2;
  }

  function amountValue(value) {
    const matches = String(value || "").match(AMOUNT_PATTERN);
    if (!matches || !matches.length) return "";
    const number = Number(matches[matches.length - 1].replace(/,/g, ""));
    return Number.isFinite(number) ? Math.abs(number).toFixed(2) : "";
  }

  function narrationFields(value) {
    const description = String(value || "");
    const parts = description.split("/").map((part) => part.trim()).filter(Boolean);
    const ifscMatch = description.match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/i);
    const accountMatch = description.match(/\bX{2,}\d{2,}\b/i);
    const upiMatch = description.match(/\b[A-Z0-9._-]+\s*@\s*[A-Z0-9.-]+\b/i);
    const branchMatch = description.match(/(?:^|\/)\s*BRANCH\s*:\s*([^/]+)/i);
    const transferMatch = description.match(/\/\s*(UPI|IMPS|NEFT|RTGS)\s*\/(?:\s*[A-Z0-9]{8,24}\s*\/)?\s*([^/]+)/i);
    const ifscIndex = ifscMatch ? parts.findIndex((part) => part.toUpperCase().indexOf(ifscMatch[0].toUpperCase()) >= 0) : -1;
    const accountIndex = accountMatch ? parts.findIndex((part) => part.toUpperCase().indexOf(accountMatch[0].toUpperCase()) >= 0) : -1;
    let payeeName = ifscIndex >= 0 ? parts[ifscIndex + 1] || "" : accountIndex > 0 ? parts[accountIndex - 1] : "";
    if (/^(?:UPI|IMPS|NEFT|RTGS|BRANCH|ATM|POS|ACH|NACH|PAYMENT|TRANSFER)\b/i.test(payeeName) ||
      /^(?:X{2,}\d{2,}|[A-Z]{4}0[A-Z0-9]{6})$/i.test(payeeName)) {
      payeeName = "";
    }

    return {
      payeeName: payeeName.replace(/^[\s,:;-]+|[\s,:;-]+$/g, ""),
      ifsc: ifscMatch ? ifscMatch[0].toUpperCase() : "",
      maskedAccountNumber: accountMatch ? accountMatch[0].toUpperCase() : "",
      upiId: upiMatch ? upiMatch[0].replace(/\s+/g, "").toLowerCase() : "",
      mode: transferMatch ? (transferMatch[2].trim() || transferMatch[1].toUpperCase()) : "",
      branch: branchMatch ? branchMatch[1].trim() : ""
    };
  }

  function referenceFromDescription(value) {
    const description = String(value || "");
    const labelled = description.match(/\b(?:UTR|RRN|REFERENCE)(?:\s*(?:NO|NUMBER))?\s*[:#/-]?\s*([A-Z0-9]{8,24})\b/i);
    if (labelled) return labelled[1];
    const transfer = description.match(/(?:^|\/)\s*(?:UPI|IMPS|NEFT|RTGS)\s*\/\s*([A-Z0-9]{8,24})(?=\/|\s|$)/i);
    return transfer ? transfer[1] : "";
  }

  function isNonTransactionLine(value) {
    return /\b(?:BROUGHT FORWARD|CARRIED FORWARD|OPENING BALANCE|CLOSING BALANCE|TOTAL TRANSACTIONS|ACCOUNT SUMMARY)\b/i.test(value);
  }

  function parseLines(lines, fallbackColumns) {
    const parsed = findColumns(lines, fallbackColumns);
    const columns = parsed.columns;
    const dateLines = lines.map((line) => {
      if ((!parsed.header.headerless && line.y >= parsed.header.y - 2) || line.y < 45) return null;
      const dates = line.items
        .filter((item) => item.x < columns.description.start)
        .map((item) => ({ x: item.x, date: (item.text.match(DATE_PATTERN) || [])[0] }))
        .filter((item) => item.date)
        .sort((left, right) => left.x - right.x);
      return dates.length >= 2 ? { line: line, dates: dates.slice(0, 2) } : null;
    }).filter(Boolean).sort((left, right) => right.line.y - left.line.y);
    if (!dateLines.length) return { columns: columns, transactions: [] };

    const dateSpacing = dateLines[0].dates[1].x - dateLines[0].dates[0].x;
    const descriptionStart = Math.min(columns.description.start, dateLines[0].dates[1].x + Math.max(12, dateSpacing));
    const descriptionReferenceBoundary = columns.reference
      ? Math.max(columnBoundary(columns.description, columns.reference), columns.reference.start - 20)
      : columnBoundary(columns.description, columns.debit);
    const referenceDebitBoundary = columns.reference
      ? columnBoundary(columns.reference, columns.debit)
      : descriptionReferenceBoundary;
    const debitCreditBoundary = columnBoundary(columns.debit, columns.credit);
    const creditBalanceBoundary = columnBoundary(columns.credit, columns.balance);

    const transactions = dateLines.map((dateLine, index) => {
      const upper = index === 0
        ? (parsed.header.headerless ? dateLine.line.y + 22 : parsed.header.y - 8)
        : (dateLines[index - 1].line.y + dateLine.line.y) / 2 - 2;
      const lower = index === dateLines.length - 1
        ? dateLine.line.y - 45
        : (dateLine.line.y + dateLines[index + 1].line.y) / 2 - 2;
      const transaction = {
        transactionDate: dateLine.dates[0].date,
        valueDate: dateLine.dates[1].date,
        description: "",
        reference: "",
        debit: "",
        credit: "",
        balance: ""
      };
      const descriptionParts = [];
      const referenceParts = [];
      const debitParts = [];
      const creditParts = [];
      const balanceParts = [];

      lines.forEach((line) => {
        if (line.y >= upper || line.y < lower || isNonTransactionLine(line.text)) return;
        line.items.forEach((item) => {
          if (item.x >= descriptionStart && item.x < descriptionReferenceBoundary) descriptionParts.push({ y: line.y, x: item.x, text: item.text });
          else if (columns.reference && item.x >= descriptionReferenceBoundary && item.x < referenceDebitBoundary) referenceParts.push({ y: line.y, x: item.x, text: item.text });
          else if (item.x >= referenceDebitBoundary && item.x < debitCreditBoundary) debitParts.push({ y: line.y, x: item.x, text: item.text });
          else if (item.x >= debitCreditBoundary && item.x < creditBalanceBoundary) creditParts.push({ y: line.y, x: item.x, text: item.text });
          else if (item.x >= creditBalanceBoundary) balanceParts.push({ y: line.y, x: item.x, text: item.text });
        });
      });

      const orderedText = (parts) => parts
        .sort((left, right) => right.y - left.y || left.x - right.x)
        .map((part) => part.text)
        .join(" ")
        .trim();
      transaction.description = orderedText(descriptionParts);
      transaction.reference = orderedText(referenceParts);
      if (!transaction.reference) transaction.reference = referenceFromDescription(transaction.description);
      Object.assign(transaction, narrationFields(transaction.description));
      transaction.debit = amountValue(orderedText(debitParts));
      transaction.credit = amountValue(orderedText(creditParts));
      transaction.balance = amountValue(orderedText(balanceParts));
      return transaction;
    });

    return {
      columns: columns,
      transactions: transactions.filter((transaction) => transaction.debit || transaction.credit)
    };
  }

  async function parsePdf(file) {
    if (!global.pdfjsLib) throw new Error("The PDF reader could not be loaded. Refresh the page and try again.");
    global.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const document = await global.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const transactions = [];
    let columns = null;

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const lines = groupItems(content.items);
      if (!lines.length) continue;
      const result = parseLines(lines, columns);
      columns = result.columns;
      transactions.push(...result.transactions);
    }

    if (!transactions.length) {
      throw new Error("No transactions could be extracted. The PDF may be scanned or use an unsupported layout.");
    }
    return transactions;
  }

  global.PrayasBankStatementPdf = { parsePdf: parsePdf };
})(typeof window !== "undefined" ? window : globalThis);
