# PRAYAS Adhyayan Chakra

This is a static HTML, CSS, and JavaScript website. It does not use Next.js, React, or TypeScript.

## Project structure

```text
assets/       Shared CSS, JavaScript, fonts, and images
pages/        Source HTML pages and page-specific assets
public/       Vercel deployment output (mirrors the source pages)
backend/      Standalone Google Apps Script helper sources
docs/         Project specifications and implementation documentation
prompts/      AI prompt collections by administrator role
scripts/      Browser and backend validation scripts
fixtures/     Test fixtures
index.html    Source homepage
vercel.json   Vercel deployment configuration
```

Keep files in `pages/` synchronized with their deployment copy in `public/pages/`.
The main deployment entry points are `public/index.html` and `public/pages/`.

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

## Native admissions and student fee payments

The public school admission form, student fee portal, fee requests, and catalogue order forms use the Apps Script writer in [PAYMENT_STATEMENT_APPS_SCRIPT.js](./pages/school-fund-management/PAYMENT_STATEMENT_APPS_SCRIPT.js). Source pages and their deployment copies under [public/](./public/) must be kept synchronized.

Before enabling these forms:

1. Deploy the current [Apps Script source](./pages/school-fund-management/PAYMENT_STATEMENT_APPS_SCRIPT.js) as a web app that executes as the spreadsheet-owning account and can accept public form submissions. The script version must report `statement-admissions-v14-school-news`; also verify that `bookRallyCatalogue` and `publicationsCatalogue` each return `{ ok: true, items: [...] }`, since the version check alone does not confirm the catalogue actions were deployed. If this API deployment URL changes, update both copies of [native-forms-api.js](./assets/js/native-forms-api.js). The separate [payment-verify.html](./pages/payment-verify.html) write endpoint is not used by this API client and should only be changed when its own writer is redeployed.
2. In Apps Script **Project Settings → Script Properties**, set `PRAYAS_ADMISSIONS_SPREADSHEET_ID` to the editable admissions spreadsheet ID, `PRAYAS_BOOK_RALLY_SPREADSHEET_ID` to the separate Book Rally workbook ID, and `PRAYAS_PUBLICATIONS_ID` (or `PRAYAS_PUBLICATIONS_SPREADSHEET_ID`) to `12OQZjO2p5PRv7kmIeIQcnnBmcpA7wf1Mz0KekhMi0L0`. Set `PRAYAS_PUBLICATIONS_UPI_ID` to `harshadeepborgohain662@okicici` for the Prayas Publications account. Set `PRAYAS_ADMISSIONS_UPI_IDS` to a JSON object with `bokakhat`, `brahmaputra`, and `mohuramukh` UPI IDs. The Chitrakala, Kabya Kanan, and Sangeet fee pages use the Bokakhat UPI ID.
3. Set a long, one-time `PRAYAS_ADMISSIONS_BOOTSTRAP_TOKEN`. Open the Applied Students section of [admin.html](./pages/admin.html) to create the first Super Admin; the token is deleted by the script after successful bootstrap. Super Admins can then create institution-scoped accounts, including Book Rally, from the dashboard; redeploy the Apps Script after updating its source.
   Book Rally books saved by admins appear first in the public Book Rally catalogue. Older published-sheet listings remain visible for reference; add them to the admin catalogue to enable online ordering. The Book Rally workbook must have its `CATALOGUE` seeded with books and rates; new Book IDs are generated automatically in the admin when saved, and the script creates `ORDERS` and `LEDGER` there. Orders use the server-side catalogue rate multiplied by quantity and the Bokakhat Jatiya Bidyalaya UPI account. The customer enters the UTR after paying; the order payment is marked verified only when that UTR matches an exact Bokakhat credit in `TRANSACTIONS`. If the statement is imported later, refresh the Book Rally admin orders to update the payment status. Orders cannot be started until payment is verified.
   The Publications page combines its existing published listing with the admin-managed `CATALOGUE`. Readers pay the server-quoted total using a locally generated exact-amount UPI QR, then submit the UTR with their order. The QR uses the configured Publications VPA; payment remains pending until Publications Admin imports a bank statement and the UTR matches a single exact credit in the Publications workbook. Publications Admin can import PDF, CSV, XLS, or XLSX statements from the Publications section of [admin.html](./pages/admin.html); imported transactions, upload history, and row errors are stored in that Publications workbook, separate from Admissions. Refreshing Publications orders rechecks payment status, and orders cannot be started until verified. Admins can add/edit books and process website orders. Writers can submit print requests with a manuscript link; Publications Admin reviews them and, on approval, sets the sale rate and available print quantity. Approval adds the book to the managed catalogue so readers can order it. The script creates `PRINT REQUESTS`, `CATALOGUE`, `ORDERS`, `LEDGER`, `TRANSACTIONS`, `STATEMENT UPLOADS`, and `STATEMENT IMPORT ERRORS` tabs in the configured Publications workbook.
4. Ensure the Apps Script identity has Editor access to the configured spreadsheet and authorize its spreadsheet, Drive, and URL fetch scopes. It creates or uses `APPLIED STUDENTS`, `ADMISSION AUDIT`, `WEBSITE REQUESTS`, `NEWS`, `TRANSACTIONS`, `STATEMENT UPLOADS`, `STATEMENT IMPORT ERRORS`, `VERIFIED STUDENTS`, `FEE PAYMENTS`, `VERIFIED PAYMENTS`, and `PAYMENT AUDIT`.
5. Seed `VERIFIED STUDENTS` with any currently enrolled students who should use the student fee portal. Keep the exact header row defined in the Apps Script. New admissions are added after payment verification and explicit admin approval; student IDs are generated by the backend.

Secure admin sign-in is retained in the current browser tab using a session token and is revalidated by Apps Script when returning to the homepage or admin page. Signing out clears it. Redeploy the Apps Script with the `adminSession` action before deploying this frontend.

Only Super Admin can use the Sangeet and Kabya class-fee editors in the Admin Portal; their institution admins can continue reviewing applications and cash without changing rates. Fee structures maintained directly in published Google Sheets or configured workbooks remain edited in those source spreadsheets.

The public homepage and School portal show Prayas News above their image galleries in a horizontal carousel with News, Videos, and school-specific panels. Visitors can browse with touch gestures, mouse wheel, keyboard arrows, or the on-screen controls. Super Admins publish organization-wide updates; school admins can publish only to their assigned school's news stream. The `NEWS` tab uses the columns `News_ID`, `Headline`, `Short_Description`, `Full_Description`, `Media_Type`, `Image_URL`, `YouTube_URL`, `Category`, `Topic`, `Author`, `Published_Date`, `External_Link`, `Status`, `Display_Order`, `Featured`, `School_ID`, and `School_Name`. Existing 15-column `NEWS` sheets are extended in place without losing stories. Public HTTPS image URLs and supported YouTube watch, youtu.be, embed, live, and Shorts links are validated; Google Drive share links are converted to embeddable thumbnail URLs. YouTube cards use the privacy-enhanced embed domain, with a thumbnail preview and an Open on YouTube fallback. On first use, the Apps Script migrates the former `NEWS FEED` tab and its existing posts into `NEWS`; resolve any duplicate `NEWS` and `NEWS FEED` tabs before deploying.

News categories are selected by admins and can be filtered in the feed: Politics, Sports, Assam, National, International, Entertainment, Technology, Business, Health, Science, Environment, Government, and Employment. Category filters work alongside News, Videos, and school selection.

For Bokakhat Chitrakala Bidyalay, set the Apps Script property `PRAYAS_CHITRAKALA_SPREADSHEET_ID` to the supplied Chitrakala workbook ID and grant the script's execution account Editor access. Its `FEE STRUCTURE` tab must contain `CLASS`, `MONTHLY FEE`, and `ADMISSION FEE`; an optional `YEARLY FEE` overrides the admission fee for yearly dues. The workflow initializes empty `APPLIED STUDENT`, `STUDENTS`, `PAYMENTS`, and `VERIFIED PAYMENTS` tabs with its own headers and refuses to overwrite incompatible existing headers. Super Admin creates Chitrakala admin accounts from the admin page. Submissions are cash-only; an administrator confirms cash before approving, and approval moves an application to `STUDENTS` and records its payment. Later cash requests stay pending until reviewed. The fee year is December–November, and approved students receive the next numeric roll within their class. Student history is accessible using class and roll number alone, as requested; this is not authentication and anyone who knows those details can see the student's name and payment history.

The Chitrakala fee table reads the published Google Sheets CSV directly, independently of the cash payment backend. Payment and admission selections still use the backend's configured `FEE STRUCTURE` tab, which must be kept consistent with the published sheet; if the backend is unavailable, the table can still be viewed but payment options remain disabled.

For admission write failures, submit from the website rather than using **Run** in the Apps Script editor; editor runs do not include the website's POST data. A real submission creates a `doPost` execution. Its log records the action, duration, and any error without logging application data. The form times out after 60 seconds if the backend does not confirm the save; it retains the same idempotency key so a retry will not create a second application.

The Student Fee Portal is [student-fees.html](./pages/school/student-fees.html), linked from the school portal. It looks up verified students by roll number, school, and class, and loads monthly/yearly amounts from the existing fee CSVs. Redeploy the updated Apps Script before using class-based lookup and payments, and ensure the configured admissions workbook contains the students' `VERIFIED STUDENTS` records. A saved payment draft without a matching student ID cannot be restored; contact the school before paying again. Monthly fees start in April 2027 for all students; earlier paid or pending monthly records remain visible, but earlier unpaid months are not charged. From April 2027 the school year runs April–March; the next session's yearly fee becomes payable in March. For students admitted from March 2027, the admission fee replaces the first session's yearly fee, and monthly fees for March admissions begin in April. Earlier yearly periods and payments retain their existing labels and remain visible. The portal initially shows four upcoming monthly fees, with four more per click; the next year's fee is a preview based on the current class. Only verified payments count as paid; pending UPI requests and cash collections remain outstanding. Cash does not require transaction matching but still requires an administrator to confirm collection. UPI application return is not treated as payment confirmation.

When a March monthly card is visible, the yearly fee for the session beginning the following April appears beside it as a separate payment; otherwise it remains in the yearly dues section. The fee dialog shows the selected school's static UPI QR code. After paying the exact displayed amount, a student can submit the UTR directly without choosing an app, or choose the app used and select **I paid using QR**. The admission form also shows the selected school's QR after a UPI app and class are selected; after payment, choose **I paid using QR**, enter the UTR, and submit the application. These follow the same bank matching and approval process as an app payment. Deploy the updated Apps Script before using direct UTR submission. If the fee has changed or verification cannot be prepared, contact the school before paying again. Verify that each school's QR code points to its configured UPI account.

For each unpaid monthly fee from April 2027, a ₹5 daily fine starts on the first day of the following month, with no cap. The dashboard shows the base fee, fine and total for each month. A pending request freezes its total; after rejection or refund the fine resumes from the original due date, including the pending days. Cash is calculated on submission and requires the displayed total to still match. For UPI, import the bank statement before UTR submission: the unique matching credit's bank transaction date determines the fine, so an on-time payment does not accrue a later fine. The credit must match the exact base fee plus fine for that date. If the statement is not yet available or a payment request expires, do not pay again; import the statement and use **Refresh payment request** if needed, or contact the school. Approval rechecks the bank transaction. Redeploy the updated Apps Script and publish the website together. The script adds `Monthly Base Fee` and `Late Fine` to `FEE PAYMENTS` only when those columns are available; it rejects conflicting headers or data. Existing records without a breakdown retain their recorded amounts.

Admission and fee UPI payments are matched against credit rows in `TRANSACTIONS` by normalized UTR and exact amount. A duplicate bank transaction or a transaction already used by another verified payment is not approvable. Cash follows a separate admin collection-confirmation flow. Admin actions use server-issued, school-scoped sessions; student-facing responses omit Aadhaar, contact details, and submitted UTRs. Aadhaar is validated and masked before application storage. Do not put spreadsheet credentials, UPI secrets, admin hashes, or setup tokens in frontend files.

The website can provide the forms and backend code, but this repository cannot deploy the Apps Script or verify writes to the live spreadsheet. Confirm the deployment, Script Properties, and test submissions in the target spreadsheet before announcing admissions.

## Bank statement importer

The protected Admin Portal importer accepts CSV, XLS, XLSX, and searchable text-based PDFs. CSV and Excel data are parsed in the browser; XLS/XLSX parsing uses the pinned SheetJS CDN library and the first worksheet. The existing PDF.js parser supports searchable statements with its supported transaction-table layout; scanned PDFs/OCR and arbitrary bank-specific PDF layouts are not supported. The original file is not sent to Apps Script: only extracted transaction rows are posted after preview.

Transactions are appended to the `TRANSACTIONS` tab in the configured admissions workbook for school statements, or to the separate Publications workbook for Publications statements. Existing transaction rows are not edited or deleted. Reuploads are deduplicated using reference/UTR, amount, transaction date, and transaction type; rows without a reference use date, narration, amount, and type. When both rows include a transaction time, their times must also match; when either lacks a time, the importer falls back to the date-only rule. CSV and Excel can supply time in the date field or a separate `Transaction Time`, `Txn Time`, `Posting Time`, or `Time` column. Supported times use hours and minutes, optionally seconds and AM/PM. The existing PDF parser extracts dates only, so PDF imports use the date-only fallback. A `Transaction Time` column is added to existing transaction sheets as needed. Each upload is recorded in `STATEMENT UPLOADS`, with row-level failures in `STATEMENT IMPORT ERRORS`. School admins can upload only for their assigned school; Publications Admin is restricted to Publications; Super Admin can choose a workbook and review its upload history and errors.

Redeploy the Apps Script after changes and confirm it reports `statement-admissions-v14-school-news`. The importer uses the same secure Apps Script endpoint and configured workbook described above. Existing legacy `Credit`/`Debit` statement archives are left intact; new imports used for admission and fee matching go to `TRANSACTIONS`. Live spreadsheet writes, UPI-app launches, bank matching, and Apps Script runtime behavior must be tested after deployment; mocked browser checks do not prove live integration.
