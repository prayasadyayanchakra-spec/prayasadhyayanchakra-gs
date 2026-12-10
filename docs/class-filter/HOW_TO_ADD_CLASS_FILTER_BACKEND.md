# How to Add Class Filter Backend - Step by Step

## ⚠️ Problem
The frontend is calling `getAvailableClasses()` but this function doesn't exist in your Google Apps Script yet!

---

## ✅ Solution: Add the Backend Function

### **Step 1: Open Your Google Apps Script Project**
1. Go to your Google Sheet
2. Click **Extensions** → **Apps Script**
3. This opens your Apps Script editor

### **Step 2: Identify Your Sheet Structure**
Before adding the code, you need to know:
- What is the name of your sheet with fee/class data? (e.g., `FEE_STRUCTURE`)
- Which column has the **School Key**? (e.g., Column A = index 0)
- Which column has the **Class Name**? (e.g., Column B = index 1)

**Example FEE_STRUCTURE sheet:**
```
| School Key  | Class   | Monthly Fee | Yearly Fee |
|-------------|---------|-------------|------------|
| bokakhat    | Class I | 1000        | 10000      |
| bokakhat    | Class II| 1200        | 12000      |
| brahmaputra | Class I | 1000        | 10000      |
```

In this example:
- School Key = Column A (index 0)
- Class = Column B (index 1)

### **Step 3: Copy the Code**
1. In your Apps Script editor, find or create the main `.gs` file (usually `Code.gs`)
2. Copy the function from **BACKEND_GET_AVAILABLE_CLASSES.js** (provided in repo)
3. Paste it into your Apps Script file
4. **UPDATE THE COLUMN INDICES** to match your sheet:
   ```javascript
   const schoolColumnIndex = 0;    // Change to your School column
   const classColumnIndex = 1;     // Change to your Class column
   ```

### **Step 4: Test the Function**
1. In Apps Script editor, select the function `test_getAvailableClasses`
2. Click the ▶️ **Run** button
3. Check the **Logs** (View → Logs) to see if classes are returned
4. You should see output like:
   ```
   School: bokakhat
   Classes: ["Class I","Class II","Class III","Class IV"]
   ---
   School: brahmaputra
   Classes: ["Class I","Class II","Class III","Class IV","Class V"]
   ---
   ```

### **Step 5: Deploy**
1. Click **Deploy** → **New Deployment**
2. Select **Type: Head**
3. Click **Deploy**
4. Your new function is now live!

---

## 📋 Complete Code Template

Here's the basic structure you need in your Apps Script:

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

    // ⚠️ IMPORTANT: Update these indices to match YOUR sheet
    const schoolColumnIndex = 0;    // Change this!
    const classColumnIndex = 1;     // Change this!
    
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
    return { 
      error: error.toString(),
      classes: [] 
    };
  }
}
```

---

## 🔧 Troubleshooting

### **Problem: Classes not showing**
- ✅ Check if `getAvailableClasses` function exists in Apps Script
- ✅ Check if function name is exactly correct (case-sensitive!)
- ✅ Check if `FEE_STRUCTURE` sheet exists
- ✅ Check column indices are correct

### **Problem: Wrong classes showing**
- ✅ Verify school key matches (case-sensitive!)
- ✅ Verify column indices point to correct columns
- ✅ Check for extra spaces in school names

### **Problem: "Error loading classes" message**
- ✅ Check browser console (F12) for error details
- ✅ Run test function to see exact error
- ✅ Verify sheet name is exactly `FEE_STRUCTURE`

---

## 📝 Expected Output

After implementing, when student selects a school:

**Before:**
```
Roll number: [          ]
School:      [Bokakhat ▼]
Class:       [Loading classes…]  (disabled)
View fees    [Button]
```

**After selection:**
```
Roll number: [          ]
School:      [Bokakhat ▼]
Class:       [Any class        ▼]  (enabled!)
             ├─ Class I
             ├─ Class II
             ├─ Class III
             └─ Class IV
View fees    [Button]
```

---

## ✨ What Happens Next?

1. ✅ Student selects school → Classes load
2. ✅ Student optionally selects class
3. ✅ Student enters roll number
4. ✅ Student clicks "View fees"
5. ✅ Backend function `getStudentFeeDetails()` is called with roll number + school + class
6. ✅ System finds student in VERIFIED_STUDENTS sheet
7. ✅ Fee details load

---

## 📄 Files Provided

- `BACKEND_GET_AVAILABLE_CLASSES.js` - Complete backend code with examples
- `CLASS_FILTER_GUIDE.md` - Detailed implementation guide

---

**Once you add this function to Google Apps Script, the class dropdown will work! 🎉**
