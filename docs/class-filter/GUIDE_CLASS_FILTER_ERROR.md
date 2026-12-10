# 🆘 ERROR LOADING CLASSES - Complete Solution Guide

## 📌 TL;DR (Too Long; Didn't Read)

**Your class dropdown shows "Error loading classes"**

**Why?** The backend function `getAvailableClasses()` is not implemented in Google Apps Script yet.

**How to fix (5 minutes):**
1. Open Google Sheet → Extensions → Apps Script
2. Copy `getAvailableClasses()` function from `BACKEND_GET_AVAILABLE_CLASSES.js`
3. Paste into Code.gs, update column indices to match your FEE_STRUCTURE sheet
4. Test with `test_getAvailableClasses` function
5. Reload website with Ctrl+F5

---

## 📚 Documentation Guide

We've created **5 comprehensive guides** to help you fix this. Choose based on your style:

### For the Impatient 🏃
**→ Read:** `QUICK_FIX_CLASS_FILTER.md` (3 pages, 5-minute checklist)
- Quick reference checklist
- Column index reference table
- Common mistakes

### For Visual Learners 🎨
**→ Read:** `CLASS_FILTER_VISUAL_GUIDE.md` (3 pages, with diagrams)
- Shows problem flow with ASCII diagrams
- Sheet structure visualization
- Before/after comparison

### For Step-by-Step Followers 👣
**→ Read:** `STEP_BY_STEP_FIX.md` (8 pages, 10-minute breakdown)
- Detailed 10-minute plan
- Every step explained
- Verification checklist

### For Troubleshooters 🔧
**→ Read:** `TROUBLESHOOT_CLASS_FILTER.md` (6 pages, complete diagnosis)
- Root cause analysis
- Common errors with solutions
- Detailed verification steps

### For Reference 📖
**→ Read:** `HOW_TO_ADD_CLASS_FILTER_BACKEND.md` (3 pages, formal guide)
- Professional implementation guide
- Code template
- Expected output

### For Code 💻
**→ Copy from:** `BACKEND_GET_AVAILABLE_CLASSES.js`
- Main function (use this one)
- Alternative version (for different sheet structures)
- Test function (run to verify)

---

## 🎯 Quick Navigation

**I want to:**

| Need | File to Read |
|------|--------------|
| **Fix it fast** | QUICK_FIX_CLASS_FILTER.md |
| **Understand the problem** | CLASS_FILTER_VISUAL_GUIDE.md |
| **Follow detailed steps** | STEP_BY_STEP_FIX.md |
| **Troubleshoot errors** | TROUBLESHOOT_CLASS_FILTER.md |
| **Get the actual code** | BACKEND_GET_AVAILABLE_CLASSES.js |
| **Official documentation** | HOW_TO_ADD_CLASS_FILTER_BACKEND.md |

---

## ⚡ The Problem Explained

```
WHAT HAPPENS:
1. Student opens student fee form
2. Student selects a school from dropdown
3. Frontend calls: "Hey backend, give me classes for this school!"
4. Backend function getAvailableClasses() is called
5. ❌ But it doesn't exist! Backend returns error
6. Frontend shows: "Error loading classes"

WHAT SHOULD HAPPEN:
1-3. Same
4. Backend function getAvailableClasses() fetches classes from FEE_STRUCTURE sheet
5. ✅ Sends back list of classes: ["Class I", "Class II", "Class III"]
6. Frontend shows: Dropdown with classes
```

---

## ✅ The Solution (3 Steps)

### Step 1: Understand Your Data
```
Your Google Sheet > FEE_STRUCTURE sheet

| Column A  | Column B | Column C  | Column D  |
|-----------|----------|-----------|-----------|
| School    | Class    | Monthly   | Yearly    |  ← Headers (Row 1)
| bokakhat  | Class I  | 1000      | 10000     |
| bokakhat  | Class II | 1200      | 12000     |
| brahmapt. | Class I  | 1000      | 10000     |
```

**You need to identify:**
- School column = Column A (index **0**)
- Class column = Column B (index **1**)

### Step 2: Add the Function to Google Apps Script

```javascript
function getAvailableClasses(payload) {
  try {
    if (!payload || !payload.school) {
      return { error: 'School parameter is required', classes: [] };
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const feeStructureSheet = ss.getSheetByName('FEE_STRUCTURE');
    if (!feeStructureSheet) {
      return { error: 'FEE_STRUCTURE sheet not found', classes: [] };
    }
    const data = feeStructureSheet.getDataRange().getValues();
    if (data.length < 2) {
      return { error: 'FEE_STRUCTURE sheet is empty', classes: [] };
    }
    
    // ⚠️ UPDATE THESE:
    const schoolColumnIndex = 0;    // Change to your school column index
    const classColumnIndex = 1;     // Change to your class column index
    
    const classes = new Set();
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length < 2) continue;
      const schoolKey = String(row[schoolColumnIndex]).trim();
      const className = String(row[classColumnIndex]).trim();
      if (schoolKey === payload.school && className) {
        classes.add(className);
      }
    }
    return {
      classes: Array.from(classes).sort(),
      school: payload.school,
      count: Array.from(classes).length
    };
  } catch (error) {
    return { error: error.toString(), classes: [] };
  }
}
```

### Step 3: Test and Deploy
- Test with `test_getAvailableClasses` function
- Reload website
- Select school
- See classes in dropdown ✅

---

## 🔍 Identifying Your Column Indices

The most important part is getting the right column indices.

```
Google Sheet Column Letter → Index Number

A → 0
B → 1
C → 2
D → 3
E → 4
... and so on
```

**Examples:**

| Your Sheet | School | Class | schoolColumnIndex | classColumnIndex |
|---|---|---|---|---|
| A: School, B: Class | A | B | 0 | 1 |
| A: ID, B: School, C: Class | B | C | 1 | 2 |
| A: School, B: Fee, C: Class | A | C | 0 | 2 |
| B: School, C: Class, D: Fee | B | C | 1 | 2 |

**To find YOUR columns:**
1. Open your FEE_STRUCTURE sheet
2. Look at the FIRST ROW (headers)
3. Find the column with "School" - note its letter
4. Find the column with "Class" - note its letter
5. Convert letters to indices (A=0, B=1, etc.)
6. Put those numbers in the code

---

## 🧪 Testing

### Test in Google Apps Script:
1. Apps Script editor → Select `test_getAvailableClasses` from dropdown
2. Click ▶️ Run
3. Click View → Logs
4. See output like:
   ```
   School: bokakhat
   Classes: ["Class I","Class II","Class III"]
   ---
   School: brahmaputra
   Classes: ["Class I","Class II","Class V"]
   ```

### Test on Website:
1. Hard refresh website (Ctrl+F5)
2. Select school
3. Class dropdown should show classes (not "Error loading classes")
4. Can select a class
5. Can enter roll number and lookup student

---

## 🆘 If Still Not Working

### Error: "FEE_STRUCTURE sheet not found"
- Sheet named differently? Change 'FEE_STRUCTURE' to your actual sheet name
- Or rename your sheet to 'FEE_STRUCTURE'

### Error: "FEE_STRUCTURE sheet is empty"
- Sheet has no data rows (only headers)? Add some data

### Shows "Error loading classes" (but no specific error)
- Column indices wrong? Go back and verify A/B mapping
- School value case mismatch? Sheet has "Bokakhat" but code sending "bokakhat"?
- Check logs for exact error message

### Classes show but are wrong
- Column indices probably swapped or wrong
- Run test function to verify what's being returned

### Nothing happens (dropdown stays disabled)
- JavaScript error? Check browser console (F12)
- Function not reachable? Make sure you're using latest code

---

## 📋 Complete Checklist

Before you start:
- [ ] Located FEE_STRUCTURE sheet
- [ ] Identified school column letter
- [ ] Identified class column letter
- [ ] Converted to indices (A=0, B=1, etc.)

During implementation:
- [ ] Opened Google Apps Script
- [ ] Found Code.gs file
- [ ] Copied getAvailableClasses function
- [ ] Pasted into Code.gs
- [ ] Updated schoolColumnIndex
- [ ] Updated classColumnIndex
- [ ] Saved (auto-saves)

Testing:
- [ ] Ran test_getAvailableClasses
- [ ] Checked Logs (View → Logs)
- [ ] Saw classes listed with no errors
- [ ] Hard refreshed website (Ctrl+F5)
- [ ] Selected school in form
- [ ] Class dropdown shows classes
- [ ] No "Error loading classes" message

Success indicators:
- [ ] Class dropdown not showing error
- [ ] Classes populate when school is selected
- [ ] Can select a class
- [ ] Form works end-to-end

---

## 📞 Still Stuck?

If you've completed all steps and it's still not working:

1. **Check the logs** in Google Apps Script (View → Logs after running test)
2. **Check browser console** (F12 → Console tab) for JavaScript errors
3. **Verify sheet name** is exactly "FEE_STRUCTURE" (case-sensitive)
4. **Verify column indices** one more time by manually counting: A=0, B=1, C=2...
5. **Check school values** in sheet match what frontend is sending (case-sensitive!)

The issue is almost always the column indices being wrong or the sheet being named differently.

---

## 📂 All Provided Files

1. **BACKEND_GET_AVAILABLE_CLASSES.js** - Code to copy
2. **QUICK_FIX_CLASS_FILTER.md** - Quick checklist (use this first!)
3. **CLASS_FILTER_VISUAL_GUIDE.md** - Visual diagrams and explanations
4. **STEP_BY_STEP_FIX.md** - Detailed 10-minute walkthrough
5. **TROUBLESHOOT_CLASS_FILTER.md** - Diagnostic guide with common issues
6. **HOW_TO_ADD_CLASS_FILTER_BACKEND.md** - Formal implementation guide
7. **THIS FILE (GUIDE_CLASS_FILTER_ERROR.md)** - Navigation and overview

**Start with QUICK_FIX_CLASS_FILTER.md if you're new. Good luck! 🚀**
