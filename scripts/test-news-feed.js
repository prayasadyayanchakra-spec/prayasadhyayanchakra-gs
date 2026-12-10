const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const NEWS_HEADERS = [
  "News_ID", "Headline", "Short_Description", "Full_Description", "Media_Type",
  "Image_URL", "YouTube_URL", "Category", "Topic", "Author", "Published_Date",
  "External_Link", "Status", "Display_Order", "Featured", "School_ID", "School_Name"
];
const PREVIOUS_NEWS_HEADERS = [
  "News_ID", "Headline", "Short_Description", "Full_Description", "Media_Type",
  "Image_URL", "YouTube_URL", "Category", "Topic", "Author", "Published_Date",
  "External_Link", "Status", "Display_Order", "Featured"
];
const LEGACY_HEADERS = [
  "News ID", "Published At", "Title", "Story", "Image URL", "Image File ID",
  "Published By", "YouTube Video ID"
];

function createWorkbook(sheetData = []) {
  const sheets = new Map();
  const workbook = {
    getSheetByName(name) {
      return sheets.get(name) || null;
    },
    insertSheet(name) {
      if (sheets.has(name)) throw new Error(`Duplicate sheet: ${name}`);
      return createSheet(name, [], workbook);
    }
  };
  workbook.sheets = sheets;
  sheetData.forEach(({ name, rows }) => createSheet(name, rows, workbook));
  return workbook;
}

function createSheet(name, rows, workbook) {
  const data = rows.map((row) => row.slice());
  const sheet = {
    name,
    getLastRow: () => data.length,
    getLastColumn: () => data.reduce((last, row) => Math.max(last, row.length), 0),
    getRange(firstRow, firstColumn, rowCount = 1, columnCount = 1) {
      return {
        getDisplayValues() {
          return Array.from({ length: rowCount }, (_, rowOffset) =>
            Array.from({ length: columnCount }, (_, columnOffset) =>
              String((data[firstRow - 1 + rowOffset] || [])[firstColumn - 1 + columnOffset] || "")
            )
          );
        },
        getDisplayValue() {
          return String(((data[firstRow - 1] || [])[firstColumn - 1]) || "");
        },
        setValues(values) {
          values.forEach((row, rowOffset) => {
            const index = firstRow - 1 + rowOffset;
            if (!data[index]) data[index] = [];
            row.forEach((value, columnOffset) => {
              data[index][firstColumn - 1 + columnOffset] = value;
            });
          });
        },
        setValue(value) {
          if (!data[firstRow - 1]) data[firstRow - 1] = [];
          data[firstRow - 1][firstColumn - 1] = value;
        },
        setFontWeight() {}
      };
    },
    setFrozenRows() {},
    setName(newName) {
      workbook.sheets.delete(this.name);
      this.name = newName;
      workbook.sheets.set(newName, this);
    },
    appendRow(row) {
      data.push(row.slice());
    },
    rows: data
  };
  workbook.sheets.set(name, sheet);
  return sheet;
}

for (const base of ["pages", "public/pages"]) {
  function backend() {
    const source = fs.readFileSync(
      path.join(__dirname, "..", base, "school-fund-management", "PAYMENT_STATEMENT_APPS_SCRIPT.js"),
      "utf8"
    );
    const context = vm.createContext({ Buffer });
    vm.runInContext(source, context);
    return context;
  }

  test(`${base}: publishes image, text, and YouTube news into the new schema`, () => {
    const context = backend();
    const workbook = createWorkbook([{ name: "NEWS", rows: [NEWS_HEADERS] }]);
    context.getAdmissionSpreadsheet_ = () => workbook;
    context.admissionAdminForToken_ = (token) => ({
      role: token === "admin" ? "superadmin" :
        token === "school-admin" || token === "invalid-school" ? "school-admin" : "chitrakala-admin",
      username: "test-admin",
      school: token === "school-admin" ? "bokakhat" : token === "invalid-school" ? "not-a-school" : ""
    });
    context.getTimestamp = () => "2026-12-10 12:00:00";
    context.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
    const sheet = workbook.getSheetByName("NEWS");
    const description = "A".repeat(220);
    const imageSubmission = {
      token: "admin",
      submissionId: "11111111-1111-4111-8111-111111111111",
      headline: "Image update",
      description,
      mediaType: "IMAGE",
      imageUrl: "https://drive.google.com/file/d/news-image-id/view?usp=sharing",
      category: "Education",
      status: "PUBLISHED"
    };

    const imageResult = context.newsFeedPublish_(imageSubmission);
    assert.equal(imageResult.news.mediaType, "IMAGE");
    assert.equal(imageResult.news.imageUrl, "https://drive.google.com/thumbnail?id=news-image-id&sz=w1200");
    assert.equal(imageResult.news.shortDescription.length, 180);
    assert.equal(imageResult.news.fullDescription, description);
    assert.equal(imageResult.news.category, "Education");
    assert.equal(imageResult.news.topic, "Education");
    assert.equal(imageResult.news.status, "PUBLISHED");
    assert.equal(sheet.rows[1].length, NEWS_HEADERS.length);
    assert.equal(sheet.rows[1][9], "test-admin");
    assert.equal(imageResult.news.schoolId, "");
    assert.equal(imageResult.news.schoolName, "");

    const duplicate = context.newsFeedPublish_(imageSubmission);
    assert.equal(duplicate.duplicate, true);
    assert.equal(sheet.getLastRow(), 2);

    const videoResult = context.newsFeedPublish_({
      ...imageSubmission,
      submissionId: "22222222-2222-4222-8222-222222222222",
      headline: "Video update",
      description: "A video story.",
      mediaType: "YOUTUBE",
      imageUrl: "",
      youtubeUrl: "https://www.youtube.com/shorts/abcdefghijk",
      status: "PUBLISHED"
    });
    assert.equal(videoResult.news.youtubeVideoId, "abcdefghijk");
    assert.equal(videoResult.news.youtubeUrl, "https://www.youtube.com/watch?v=abcdefghijk");

    const textResult = context.newsFeedPublish_({
      ...imageSubmission,
      submissionId: "33333333-3333-4333-8333-333333333333",
      headline: "Text update",
      description: "A text story.",
      mediaType: "TEXT",
      imageUrl: "",
      status: "DRAFT"
    });
    assert.equal(textResult.news.mediaType, "TEXT");
    assert.equal(textResult.news.status, "DRAFT");
    const schoolResult = context.newsFeedPublish_({
      ...imageSubmission,
      token: "school-admin",
      submissionId: "77777777-7777-4777-8777-777777777777",
      headline: "Bokakhat school update",
      description: "A school-only update.",
      mediaType: "TEXT",
      imageUrl: "",
      youtubeUrl: "",
      schoolId: "brahmaputra"
    });
    assert.equal(schoolResult.news.schoolId, "bokakhat");
    assert.equal(schoolResult.news.schoolName, "Bokakhat Jatiya Bidyalaya");
    assert.equal(sheet.rows[4][15], "bokakhat");
    assert.equal(sheet.rows[4][16], "Bokakhat Jatiya Bidyalaya");
    assert.equal(sheet.getLastRow(), 5);
    assert.throws(
      () => context.newsFeedPublish_({
        ...imageSubmission,
        submissionId: "44444444-4444-4444-8444-444444444444",
        imageUrl: "http://example.com/image.jpg"
      }),
      /valid HTTPS image URL/
    );
    assert.throws(
      () => context.newsFeedPublish_({
        ...imageSubmission,
        submissionId: "55555555-5555-4555-8555-555555555555",
        mediaType: "YOUTUBE",
        youtubeUrl: "https://youtube.com.evil/watch?v=abcdefghijk"
      }),
      /valid YouTube video link/
    );
    assert.throws(
      () => context.newsFeedPublish_({
        ...imageSubmission,
        token: "institution-admin",
        submissionId: "66666666-6666-4666-8666-666666666666"
      }),
      /Only Super Admins and school admins can publish news/
    );
    assert.throws(
      () => context.newsFeedPublish_({
        ...imageSubmission,
        token: "invalid-school",
        submissionId: "88888888-8888-4888-8888-888888888888"
      }),
      /school news access is not configured/
    );
    assert.equal(sheet.getLastRow(), 5);
  });

  test(`${base}: validates common YouTube links and image URL formats`, () => {
    const context = backend();
    assert.equal(context.newsYoutubeVideoId_("https://youtu.be/abcdefghijk"), "abcdefghijk");
    assert.equal(context.newsYoutubeVideoId_("https://www.youtube.com/watch?v=abcdefghijk&t=30s"), "abcdefghijk");
    assert.equal(context.newsYoutubeVideoId_("https://m.youtube.com/shorts/abcdefghijk"), "abcdefghijk");
    assert.equal(context.newsYoutubeVideoId_("https://www.youtube.com/embed/abcdefghijk"), "abcdefghijk");
    assert.equal(context.newsYoutubeVideoId_("https://youtube.com/live/abcdefghijk"), "abcdefghijk");
    assert.equal(
      context.newsImageUrl_("https://drive.google.com/uc?export=view&id=news-image-id"),
      "https://drive.google.com/thumbnail?id=news-image-id&sz=w1200"
    );
    assert.equal(context.newsImageUrl_("https://cdn.example.org/news/photo.jpg"), "https://cdn.example.org/news/photo.jpg");
    assert.equal(context.newsYoutubeVideoId_(""), "");
    assert.throws(
      () => context.newsYoutubeVideoId_("https://youtube.com.evil/watch?v=abcdefghijk"),
      /valid YouTube video link/
    );
    assert.throws(
      () => context.newsYoutubeVideoId_("http://youtu.be/abcdefghijk"),
      /valid HTTPS YouTube video link/
    );
  });

  test(`${base}: keeps legacy image uploads idempotent`, () => {
    const context = backend();
    const workbook = createWorkbook([{ name: "NEWS", rows: [NEWS_HEADERS] }]);
    let folderId = "";
    let fileCreationCount = 0;
    context.getAdmissionSpreadsheet_ = () => workbook;
    context.admissionAdminForToken_ = () => ({ role: "superadmin", username: "test-admin" });
    context.getTimestamp = () => "2026-12-10 12:00:00";
    context.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
    context.Utilities = {
      getUuid: () => "file-uuid",
      base64Decode: (value) => Array.from(Buffer.from(value, "base64")),
      newBlob: (bytes, type, name) => ({ bytes, type, name })
    };
    context.PropertiesService = {
      getScriptProperties: () => ({
        getProperty: () => folderId,
        setProperty: (_key, value) => { folderId = value; }
      })
    };
    const file = {
      getId: () => "news-image-id",
      setSharing: (access, permission) => {
        assert.equal(access, "anyone");
        assert.equal(permission, "view");
      }
    };
    const folder = {
      getId: () => "news-folder-id",
      createFile: (blob) => {
        assert.equal(blob.type, "image/png");
        fileCreationCount += 1;
        return file;
      }
    };
    context.DriveApp = {
      Access: { ANYONE_WITH_LINK: "anyone" },
      Permission: { VIEW: "view" },
      createFolder: () => folder
    };
    const imageBase64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64");
    const submission = {
      token: "admin",
      submissionId: "77777777-7777-4777-8777-777777777777",
      title: "Legacy upload",
      story: "Upload from an older client.",
      imageBase64,
      imageType: "image/png"
    };

    const first = context.newsFeedPublish_(submission);
    const duplicate = context.newsFeedPublish_(submission);
    assert.equal(first.news.mediaType, "IMAGE");
    assert.equal(first.news.imageUrl, "https://drive.google.com/thumbnail?id=news-image-id&sz=w1200");
    assert.equal(duplicate.duplicate, true);
    assert.equal(fileCreationCount, 1);
  });

  test(`${base}: lists published media in order and excludes drafts`, () => {
    const context = backend();
    const workbook = createWorkbook([{
      name: "NEWS",
      rows: [
        NEWS_HEADERS,
        ["img", "Image story", "Short image story", "Full image story", "IMAGE", "https://drive.google.com/uc?export=view&id=news-image-id", "", "Education", "Schools", "Admin", "2026-12-09", "", "PUBLISHED", "2", "FALSE", "", ""],
        ["video", "Video story", "Short video story", "Full video story", "YOUTUBE", "", "https://youtu.be/abcdefghijk", "Culture", "Arts", "Admin", "2026-12-10", "", "PUBLISHED", "1", "TRUE", "", ""],
        ["draft", "Draft story", "Hidden", "Hidden", "TEXT", "", "", "News", "General", "Admin", "2026-12-11", "", "DRAFT", "0", "FALSE", "", ""],
        ["school", "School story", "School short story", "School full story", "TEXT", "", "", "Education", "School", "Admin", "2026-12-12", "", "PUBLISHED", "3", "FALSE", "mohuramukh", "Mohuramukh Jatiya Bidyalaya"]
      ]
    }]);
    context.getAdmissionSpreadsheet_ = () => workbook;

    const result = context.newsFeedList_();
    assert.equal(result.news.length, 3);
    assert.equal(result.news[0].id, "video");
    assert.equal(result.news[0].mediaType, "YOUTUBE");
    assert.equal(result.news[0].youtubeVideoId, "abcdefghijk");
    assert.equal(result.news[1].id, "img");
    assert.equal(result.news[1].imageUrl, "https://drive.google.com/thumbnail?id=news-image-id&sz=w1200");
    const schoolNews = result.news.find((item) => item.id === "school");
    assert.equal(schoolNews.schoolId, "mohuramukh");
    assert.equal(schoolNews.schoolName, "Mohuramukh Jatiya Bidyalaya");
    assert.equal(result.news.some((item) => item.id === "draft"), false);
    assert.deepEqual(Array.from(result.schools, (school) => school.id), ["bokakhat", "brahmaputra", "mohuramukh"]);
  });

  test(`${base}: extends the previous NEWS schema without changing existing rows`, () => {
    const originalRow = [
      "old-id", "Existing story", "Existing short story", "Existing full story", "TEXT",
      "", "", "Education", "Schools", "Admin", "2026-12-08", "", "PUBLISHED", "0", "FALSE"
    ];
    const workbook = createWorkbook([{
      name: "NEWS",
      rows: [PREVIOUS_NEWS_HEADERS, originalRow]
    }]);
    const context = backend();
    context.getAdmissionSpreadsheet_ = () => workbook;

    const sheet = context.newsFeedSheet_();
    assert.deepEqual(sheet.rows[0], NEWS_HEADERS);
    assert.equal(sheet.rows[1][0], "old-id");
    assert.equal(sheet.rows[1][1], "Existing story");
    assert.equal(sheet.rows[1][14], "FALSE");
    assert.equal(sheet.getRange(1, 16, 1, 2).getDisplayValues()[0][0], "School_ID");
    assert.equal(sheet.getRange(1, 16, 1, 2).getDisplayValues()[0][1], "School_Name");
    assert.equal(context.newsFeedList_().news[0].schoolId, "");
  });

  test(`${base}: migrates existing NEWS FEED rows without losing media or stories`, () => {
    const legacyRow = [
      "legacy-id", "2026-12-08 10:00:00", "Legacy headline", "Legacy story",
      "https://drive.google.com/uc?export=view&id=news-image-id", "news-image-id",
      "old-admin", "abcdefghijk"
    ];
    const workbook = createWorkbook([{
      name: "NEWS FEED",
      rows: [LEGACY_HEADERS, legacyRow]
    }]);
    const context = backend();
    context.getAdmissionSpreadsheet_ = () => workbook;

    const sheet = context.newsFeedSheet_();
    assert.equal(sheet.name, "NEWS");
    assert.equal(workbook.getSheetByName("NEWS FEED"), null);
    assert.deepEqual(sheet.rows[0], NEWS_HEADERS);
    assert.equal(sheet.rows[1].length, NEWS_HEADERS.length);
    assert.equal(sheet.rows[1][0], "legacy-id");
    assert.equal(sheet.rows[1][1], "Legacy headline");
    assert.equal(sheet.rows[1][3], "Legacy story");
    assert.equal(sheet.rows[1][4], "YOUTUBE");
    assert.equal(sheet.rows[1][5], "https://drive.google.com/uc?export=view&id=news-image-id");
    assert.equal(sheet.rows[1][6], "https://www.youtube.com/watch?v=abcdefghijk");
    assert.equal(sheet.rows[1][9], "old-admin");
    assert.equal(sheet.rows[1][12], "PUBLISHED");
    assert.equal(sheet.rows[1][15], "");
    assert.equal(sheet.rows[1][16], "");
  });

  test(`${base}: rejects ambiguous NEWS and NEWS FEED tabs`, () => {
    const workbook = createWorkbook([
      { name: "NEWS", rows: [NEWS_HEADERS] },
      { name: "NEWS FEED", rows: [LEGACY_HEADERS] }
    ]);
    const context = backend();
    context.getAdmissionSpreadsheet_ = () => workbook;
    assert.throws(() => context.newsFeedSheet_(), /Both NEWS and NEWS FEED tabs exist/);
  });

  test(`${base}: Drive authorization initializes and reuses the legacy upload folder`, () => {
    const context = backend();
    let folderId = "";
    let createCount = 0;
    const folder = {
      getId: () => "news-folder-id",
      getName: () => "Prayas News Feed Images"
    };
    context.PropertiesService = {
      getScriptProperties: () => ({
        getProperty: () => folderId,
        setProperty: (_key, value) => { folderId = value; }
      })
    };
    context.DriveApp = {
      createFolder: (name) => {
        assert.equal(name, "Prayas News Feed Images");
        createCount += 1;
        return folder;
      },
      getFolderById: (id) => {
        assert.equal(id, "news-folder-id");
        return folder;
      }
    };

    assert.equal(context.authorizeNewsImageStorage(), "News image storage is ready: Prayas News Feed Images");
    assert.equal(folderId, "news-folder-id");
    assert.equal(context.authorizeNewsImageStorage(), "News image storage is ready: Prayas News Feed Images");
    assert.equal(createCount, 1);
  });
}
