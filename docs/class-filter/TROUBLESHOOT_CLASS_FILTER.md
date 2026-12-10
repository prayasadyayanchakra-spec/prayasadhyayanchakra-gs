# 🔧 Troubleshoot: "Error Loading Classes" in Student Fee Form

## Problem
When you select a school in the student fee form, the class dropdown shows **"Error loading classes"** instead of displaying available classes.

---

## ✅ Root Cause
The backend function `getAvailableClasses()` is not implemented in your Google Apps Script. The frontend is calling it, but it doesn't exist on the backend yet.

---

## 🚀 Fix: Add the Backend Function

### **Step 1: Access Google Apps Script**
1. Open your Google Sheet (the one linked to this project)
2. Click **Extensions** → **Apps Script**
3. This opens the Google Apps Script editor in a new tab

### **Step 2: Locate Your Code Editor**
- Look for the main file, usually named `Code.gs` or similar
- If you see multiple `.gs` files, add the function to the main one

### **Step 3: Understand Your Sheet Structure First**
Before copying code, you MUST know your FEE_STRUCTURE sheet layout:

1. Go back to your Google Sheet (the data sheet, not Apps Script)
2. Find the sheet named **"FEE_STRUCTURE"** (or whatever contains school/class data)
3. Look at the header row and identify:
   - **Which column has School Key/Name?** (e.g., Column A = index 0)
   - **Which column has Class Name?** (e.g., Column B = index 1)

**Example:**
```
Row 1 (Headers):  | School | Class | Monthly | Yearly |
                     ↓        ↓
                   Col A    Col B
                   Index 0  Index 1
```

**Write down these indices:**
- School Column Index: **_____**
- Class Column Index: **_____**

### **Step 4: Copy and Customize the Code**

1. Open `BACKEND_GET_AVAILABLE_CLASSES.js` file from the repository
2. Copy the main `getAvailableClasses()` function (the first one, not the alternative)
3. In Google Apps Script editor, paste it into your `Code.gs` file

4. **CRITICAL: Update the column indices to match YOUR sheet:**
   ```javascript
   const schoolColumnIndex = 0;    // ← Change this to YOUR school column
   const classColumnIndex = 1;     // ← Change this to YOUR class column
   ```

**Example:**
If your sheet has School in Column C (index 2) and Class in Column D (index 3):
```javascript
const schoolColumnIndex = 2;    // Column C
const classColumnIndex = 3;     // Column D
```

### **Step 5: Test the Function**

1. In the Google Apps Script editor, look for the dropdown that says "Select function" (top center)
2. Click the dropdown and select `test_getAvailableClasses`
3. Click the ▶️ **Run** button (blue play button)
4. Click **View** → **Logs** to see the results

You should see output like:
```
School: bokakhat
Classes: ["Class I","Class II","Class III"]
---
School: brahmaputra
Classes: ["Class I","Class II"]
---
```

**If you see errors:**
- Check that FEE_STRUCTURE sheet exists and has data
- Verify column indices are correct
- Make sure data doesn't have extra spaces in school/class names

### **Step 6: Deploy/Save**

After testing successfully:
1. The function is automatically saved in your Google Apps Script
2. The function will be available to your web application
3. The student fee form should now work correctly

---

## 🧪 Test End-to-End

1. Go back to your website with the student fee form
2. Refresh the page (Ctrl+F5 for hard refresh)
3. Select a school from the dropdown
4. The class dropdown should now show available classes (not "Error loading classes")
5. Select a class
6. Enter a roll number
7. Click "Look up verified student"

---

## 🐛 If It Still Doesn't Work

### Error: "FEE_STRUCTURE sheet not found"
- **Fix:** Your sheet might be named differently. Check the sheet name and either:
  - Rename your sheet to `FEE_STRUCTURE`, or
  - Update the function to use your actual sheet name:
    ```javascript
    const feeStructureSheet = ss.getSheetByName('YOUR_SHEET_NAME');
    ```

### Error: "FEE_STRUCTURE sheet is empty"
- **Fix:** Make sure your FEE_STRUCTURE sheet has data in rows 2 and below (row 1 should be headers)

### Shows "Error loading classes" but no classes appear
- **Fix:** Check if column indices are correct:
  1. Count columns in your sheet starting from 0:
     - Column A = 0
     - Column B = 1
     - Column C = 2, etc.
  2. Verify school values in your sheet match what frontend is sending (case-sensitive)
  3. Run test function again and check logs for exact values

### Classes show but are wrong or incomplete
- **Fix:** Likely column index issue:
  - Run test function and check if classes match expectations
  - If they don't, adjust column indices

---

## 📋 Common Column Index Mistakes

| Sheet Layout | schoolColumnIndex | classColumnIndex | Note |
|---|---|---|---|
| School(A), Class(B) | 0 | 1 | Most common |
| ID(A), School(B), Class(C) | 1 | 2 | Has ID column first |
| Name(A), School(B), Class(C), Fee(D) | 1 | 2 | Multiple columns before |
| School(A), Fee(B), Class(C) | 0 | 2 | Class is not adjacent |

**Always count from Column A = 0, Column B = 1, etc.**

---

## ✅ Success Indicators

After successful implementation:
1. ✓ Class dropdown shows "Any class" option (default)
2. ✓ When you select a school, classes populate in dropdown
3. ✓ No "Error loading classes" message
4. ✓ Selected school/class is preserved when you return to form
5. ✓ Fee lookup works with school + class + roll number filters

---

## 📞 Still Need Help?

If the function still doesn't work after following these steps:
1. **Check Apps Script Logs** (View → Logs) for error messages
2. **Verify sheet structure** is correct with actual column positions
3. **Make sure school values** are consistent (e.g., "bokakhat" vs "Bokakhat" - case-sensitive!)
4. **Copy code exactly** as provided - no modifications except column indices

The issue is usually just the column indices being different from the default values.
