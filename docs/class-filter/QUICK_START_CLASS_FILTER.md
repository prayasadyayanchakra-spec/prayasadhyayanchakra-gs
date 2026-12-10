# 🚀 Quick Start: Class Filter Backend Implementation

## The Issue
✗ Class dropdown shows "Loading classes..." but doesn't populate

## The Cause
✗ Backend function `getAvailableClasses()` is NOT implemented in Google Apps Script

## The Solution (3 Steps)

### **Step 1: Get Your Sheet Structure Info**
Open your Google Sheet and check:
- What sheet has the fee/class data? (name: `FEE_STRUCTURE`)
- Which column = School? (index: usually 0)
- Which column = Class? (index: usually 1)

### **Step 2: Add Function to Google Apps Script**
1. Open your Sheet
2. Click **Extensions → Apps Script**
3. Copy code from `BACKEND_GET_AVAILABLE_CLASSES.js`
4. Paste into your Apps Script editor
5. **Update column indices** to match your sheet
6. Click **Deploy** button

### **Step 3: Test It**
1. Run `test_getAvailableClasses()` function
2. Check Logs (View → Logs)
3. Should show classes for each school

---

## ✅ After Implementation
- Student selects School → Classes populate automatically
- Student can optionally filter by Class
- System finds student faster with less ambiguity

---

## 📚 Documentation Files
- `HOW_TO_ADD_CLASS_FILTER_BACKEND.md` - Full step-by-step guide
- `BACKEND_GET_AVAILABLE_CLASSES.js` - Complete code to copy
- `CLASS_FILTER_GUIDE.md` - Architecture & requirements

---

## ⚡ Key Code to Add

```javascript
function getAvailableClasses(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const feeStructureSheet = ss.getSheetByName('FEE_STRUCTURE');
  const data = feeStructureSheet.getDataRange().getValues();
  
  const schoolColumnIndex = 0;    // UPDATE THIS!
  const classColumnIndex = 1;     // UPDATE THIS!
  
  const classes = new Set();
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (String(row[schoolColumnIndex]).trim() === payload.school) {
      classes.add(String(row[classColumnIndex]).trim());
    }
  }
  
  return { classes: Array.from(classes).sort() };
}
```

---

## 🎯 Next: Update Backend Lookup Too

After this works, also update `getStudentFeeDetails()` function to filter by class:

```javascript
// Add className to your search logic
if (className && row[classColumnIndex] !== className) continue;
```

See `CLASS_FILTER_GUIDE.md` for details.

---

**That's it! Deploy and test. The dropdown will work! ✨**
