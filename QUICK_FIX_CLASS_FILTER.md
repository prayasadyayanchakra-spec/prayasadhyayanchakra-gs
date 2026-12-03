# Quick Fix Checklist for "Error Loading Classes"

## ❌ What's Wrong
You selected a school in the student fee form, but the class dropdown shows "Error loading classes"

## ✅ 5-Minute Fix

### 1. Open Google Apps Script
- Go to your Google Sheet
- Click **Extensions** → **Apps Script**

### 2. Check if getAvailableClasses Function Exists
- In the editor, use **Ctrl+F** to search for `getAvailableClasses`
- **If NOT found:** → Go to Step 3
- **If found:** → Go to Step 4

### 3. Add the Function
1. Copy this entire function:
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

    const schoolColumnIndex = 0;    // UPDATE THIS: Column with School
    const classColumnIndex = 1;     // UPDATE THIS: Column with Class
    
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

2. Paste into your Google Apps Script file (Code.gs)
3. Continue to Step 4

### 4. Update Column Indices
1. **Go back to your Google Sheet** (the actual data sheet)
2. **Find FEE_STRUCTURE sheet**
3. **Look at row 1 (headers) and count:**
   - Find the column with "School" - note its letter (A, B, C, etc.)
   - Find the column with "Class" - note its letter

4. **Convert to index:**
   - Column A = 0
   - Column B = 1
   - Column C = 2
   - Column D = 3
   - Column E = 4
   - etc.

5. **Update in your function:**
   ```javascript
   const schoolColumnIndex = 0;    // Change this number
   const classColumnIndex = 1;     // Change this number
   ```

**Example:**
If School is in Column B and Class is in Column C:
```javascript
const schoolColumnIndex = 1;    // Column B
const classColumnIndex = 2;     // Column C
```

### 5. Test
1. In Apps Script editor dropdown, select **test_getAvailableClasses**
2. Click **Run** (▶️ button)
3. Click **View** → **Logs**
4. You should see classes listed for each school

### 6. Reload Website
1. Go back to your website
2. **Hard refresh** with Ctrl+F5 (or Cmd+Shift+R on Mac)
3. Select a school
4. Class dropdown should now show classes!

---

## 🎯 Column Index Reference

```
Google Sheet Columns:
A B C D E F G H I J
0 1 2 3 4 5 6 7 8 9  ← These are the indices
```

---

## 🔍 Verification

After fix, verify:
- [ ] Class dropdown doesn't show "Error loading classes"
- [ ] Selecting a school populates the class dropdown
- [ ] Closing form and reopening preserves your selections
- [ ] You can select School → Class → Enter Roll Number → Lookup works

---

**That's it! Most issues are just column index mismatch.**
