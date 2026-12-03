# Step-by-Step: Fix "Error Loading Classes" in Class Filter

## Overview
The class dropdown shows "Error loading classes" because the backend function isn't implemented. This guide will walk you through implementing it in exactly 10 minutes.

---

## ⏱️ 10-Minute Implementation

### **Step 1: Identify Your Sheet Structure (2 minutes)**

1. **Open your Google Sheet** (the data sheet)
2. **Navigate to FEE_STRUCTURE sheet** (or whatever sheet has school/class data)
3. **Look at the FIRST ROW (headers)** and answer:
   - What column letter has "School"? → __________
   - What column letter has "Class"? → __________

**Example:** If your first row looks like this:
```
|  School     |  Class   |  Monthly Fee  |  Yearly Fee  |
|   Column A  | Column B |   Column C    |   Column D   |
```

Then:
- School Column = **A** → Index = **0**
- Class Column = **B** → Index = **1**

**Write down your indices:**
- School Index: ______
- Class Index: ______

---

### **Step 2: Open Google Apps Script (1 minute)**

1. In your Google Sheet, click **Extensions** (top menu)
2. Click **Apps Script**
3. A new tab opens with the code editor

---

### **Step 3: Locate Your Code File (1 minute)**

1. Look at the left sidebar in Apps Script
2. Find your main file (usually `Code.gs` or `main.gs`)
3. Click to open it
4. Find a good place to add the new function (preferably at the end)

---

### **Step 4: Check if Function Already Exists (1 minute)**

1. In the code editor, press **Ctrl+F** (Windows) or **Cmd+F** (Mac)
2. Search for `getAvailableClasses`
3. **If you find it:** Skip to Step 7
4. **If you don't find it:** Continue to Step 5

---

### **Step 5: Copy the Backend Function (2 minutes)**

Copy this complete function:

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

    const schoolColumnIndex = 0;    // ← CHANGE THIS
    const classColumnIndex = 1;     // ← CHANGE THIS
    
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

    const sortedClasses = Array.from(classes).sort();
    return {
      classes: sortedClasses,
      school: payload.school,
      count: sortedClasses.length
    };

  } catch (error) {
    Logger.log('Error in getAvailableClasses: ' + error.toString());
    return { 
      error: error.toString(),
      classes: [] 
    };
  }
}
```

---

### **Step 6: Update Column Indices (1 minute)**

In the code you just pasted, find these lines:

```javascript
const schoolColumnIndex = 0;    // ← CHANGE THIS
const classColumnIndex = 1;     // ← CHANGE THIS
```

Replace with YOUR indices from Step 1:

```javascript
const schoolColumnIndex = YOUR_SCHOOL_INDEX;    // e.g., 0 or 1 or 2
const classColumnIndex = YOUR_CLASS_INDEX;      // e.g., 1 or 2 or 3
```

**Common examples:**
- School in A, Class in B: `schoolColumnIndex = 0; classColumnIndex = 1;`
- School in B, Class in C: `schoolColumnIndex = 1; classColumnIndex = 2;`
- ID in A, School in B, Class in C: `schoolColumnIndex = 1; classColumnIndex = 2;`

---

### **Step 7: Test the Function (1 minute)**

1. **In Google Apps Script editor**, click the dropdown that says "Select function"
2. **Search for or select** `test_getAvailableClasses`
3. **Click the blue ▶️ Play button** to run it
4. Wait 2-3 seconds for it to complete

---

### **Step 8: Check the Results (1 minute)**

1. Click **View** → **Logs** (top menu)
2. You should see output like:
   ```
   School: bokakhat
   Classes: ["Class I","Class II","Class III"]
   ---
   School: brahmaputra
   Classes: ["Class I","Class II"]
   ---
   ```

**If you see this:** ✅ SUCCESS! Continue to Step 9

**If you see errors:** Check the error message:
- "FEE_STRUCTURE sheet not found" → Your sheet is named differently, update the code
- "FEE_STRUCTURE sheet is empty" → Add data to that sheet
- No classes appear → Column indices are wrong, go back to Step 1 and verify

---

### **Step 9: Close and Reload (1 minute)**

1. **Close Google Apps Script tab** (you don't need to save manually, it auto-saves)
2. **Go to your website** with the student fee form
3. **Hard refresh the page:** Ctrl+F5 (Windows) or Cmd+Shift+R (Mac)
4. **Clear browser cache** if still not working (better safe than sorry)

---

### **Step 10: Test on Website (1 minute)**

1. Find the "School" dropdown
2. Click and **select a school**
3. Look at the "Class" dropdown
4. It should now show available classes (not "Error loading classes")
5. Click on a class to select it
6. Enter a roll number
7. Click "Look up verified student"

**If it works:** ✅ **DONE! Class filter is now working!**

**If still showing "Error loading classes":**
- Hard refresh again: Ctrl+F5
- Clear browser cache and cookies
- Check Apps Script logs again to verify test passes
- Verify column indices one more time

---

## 🆘 Troubleshooting

### "Still showing 'Error loading classes'"

**Most likely cause:** Column indices are wrong

**Fix:**
1. Go back to Step 1
2. Very carefully count columns: A=0, B=1, C=2, etc.
3. Make absolutely sure your indices are correct
4. Update code and run test again

### "Classes show but they're wrong"

**Cause:** Wrong columns selected

**Fix:**
1. Check which columns the function is actually reading
2. Update indices to point to correct columns
3. Test again with `test_getAvailableClasses`

### "No classes appear for any school"

**Cause:** Either:
- School values don't match (case-sensitive!)
- No data in FEE_STRUCTURE sheet
- Wrong sheet name

**Fix:**
1. Check FEE_STRUCTURE sheet has data
2. Verify school values in sheet exactly match dropdown values (case matters!)
3. Run test and check logs

---

## ✅ Verification Checklist

After completing all steps:

- [ ] Opened Google Apps Script from Google Sheet
- [ ] Identified School and Class column indices
- [ ] Copied getAvailableClasses function into Code.gs
- [ ] Updated schoolColumnIndex and classColumnIndex
- [ ] Ran test_getAvailableClasses function
- [ ] Checked logs and saw classes output with no errors
- [ ] Reloaded website with hard refresh (Ctrl+F5)
- [ ] Selected a school
- [ ] Class dropdown populated with available classes
- [ ] No "Error loading classes" message

**All checkmarks = SUCCESS! 🎉**

---

## 📞 Still Not Working?

If you've completed all 10 steps and it's still not working:

1. **Take a screenshot** of:
   - Your FEE_STRUCTURE sheet (first 5 rows, showing column headers)
   - The error message in the class dropdown
   - The logs output from test_getAvailableClasses

2. **Check these common issues:**
   - Is "FEE_STRUCTURE" sheet spelled exactly correctly?
   - Do school values in dropdown match values in sheet? (case-sensitive!)
   - Are column indices numbers, not letters? (use 0, 1, 2 not A, B, C)
   - Is there actual data in FEE_STRUCTURE sheet, not just headers?

3. **Share the screenshots** with your developer for help

---

**You've got this! The error is 99% of the time just the column indices. Take your time with Step 1 and you'll be fine!**
