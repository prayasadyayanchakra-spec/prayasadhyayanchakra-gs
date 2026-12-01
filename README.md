# PRAYAS Adhyayan Chakra

This is a static HTML, CSS, and JavaScript website. It does not use Next.js, React, or TypeScript.

## Run in VS Code

Open the project folder in VS Code and use a static server such as Live Server. Start with [index.html](./index.html).

Data is provided by Google Sheets, using published CSV endpoints for read-only pages and Google Apps Script web apps for features that write or manage data. The site has no Supabase dependency or server-side application runtime.

## Deploy to Vercel

The Vercel output directory is [public/](./public/), configured in [vercel.json](./vercel.json). The deployed homepage is [public/index.html](./public/index.html); keep it synchronized with the source [index.html](./index.html) when updating the homepage.

The main site files are:

- [index.html](./index.html)
- [assets/](./assets/)
- [pages/](./pages/)
- [public/pages/admin.html](./public/pages/admin.html)

The existing HTML pages use the shared CSS and JavaScript files in [assets/](./assets/).

## Super Admin bank statement uploads

The Super Admin dashboard includes a PDF statement uploader. It extracts transactions in the browser, previews them, and sends the transaction CSV (not the PDF) to the existing Google Apps Script statement endpoint. On the first upload, the script creates a `PRAYAS Bank Statement Transactions` spreadsheet with `Credit`, `Debit`, and `Duplicates` tabs. Each new transaction is stored there, including the payee name, IFSC, masked account number, UPI ID, payment mode, and branch when present in the narration. The payee name and reference are synchronized to the `Statement Credits` tab of the [credit register](https://docs.google.com/spreadsheets/d/1yQbDh-M9JiAcyAa9edc4MlJqYg94QUx9y7JohAtRows/edit), which also contains Date and Credit Amount; repeated uploads are not exported twice.

Before using the uploader, deploy the code in [PAYMENT_STATEMENT_APPS_SCRIPT.js](./pages/school-fund-management/PAYMENT_STATEMENT_APPS_SCRIPT.js) as a web app. The uploader and payment verification page require deployment version `statement-payee-details-v3`; redeploy the script after changes before uploading statements. Both pages are configured to use the current deployment URL; update those endpoint constants if the deployment URL changes. The Google account that owns the web-app deployment must have Editor access to the credit register. A 401 health-check response means the deployment access settings are preventing the page from calling it; since this endpoint writes to spreadsheets, do not enable anonymous access without appropriate server-side authorization. The uploader checks the deployment version before sending a statement and provides a link to the new master spreadsheet after upload. Only searchable/text-based PDFs with the supported date, details, cheque/reference, debit, credit, and balance columns can be parsed; scanned PDFs are not supported.
