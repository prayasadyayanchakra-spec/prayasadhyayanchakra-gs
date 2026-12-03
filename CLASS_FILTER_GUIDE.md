# Class Filter Enhancement - Backend Changes Required

## Overview
Added a **CLASS FILTER** dropdown to the student fee lookup form. Students can now filter by class when searching for their fee record.

---

## Frontend Changes (DONE ✓)

### **HTML Updated** (`/pages/school/student-fees.html`)
Added new field to the form:
```html
<label for="student-class">Class <span>(optional filter)</span></label>
<select id="student-class" name="class">
  <option value="">Any class</option>
</select>
```

### **JavaScript Updated** (`/pages/school/student-fees.js`)
1. **Added `loadAvailableClasses()` function**
   - Loads available classes when school is selected
   - Calls new backend function: `getAvailableClasses()`
   - Populates class dropdown dynamically

2. **Updated `loadDashboard()` function**
   - Now passes `className` parameter to `getStudentFeeDetails()`
   - Allows filtering by class during student lookup

3. **Added event listener for school dropdown**
   - When school changes: automatically load available classes
   - Resets class dropdown to "Any class"

4. **Updated draft restoration**
   - Saves and restores class selection
   - Auto-loads classes when draft is restored

---

## Backend Changes Required (TO DO)

### **1. Create NEW Function: `getAvailableClasses(payload)`**

This function provides the list of available classes for a school.

```javascript
function getAvailableClasses(payload) {
  // payload contains: { school }
  // Returns: { classes: ["Class I", "Class II", "Class III", ...] }
  
  const feeStructureSheet = ss.getSheetByName('FEE_STRUCTURE');
  const data = feeStructureSheet.getDataRange().getValues();
  
  // Extract unique classes for the given school
  const classes = new Set();
  for (let i = 1; i < data.length; i++) {
    if (data[i][schoolColumn] === payload.school) {
      classes.add(data[i][classColumn]);
    }
  }
  
  // Sort classes by name or by class order
  const sortedClasses = Array.from(classes).sort();
  
  return {
    classes: sortedClasses
  };
}
```

### **2. Enhance `getStudentFeeDetails()` function**

Update the existing function to filter by class if provided:

```javascript
function getStudentFeeDetails(payload) {
  // payload now contains: { rollNumber, school?, studentId?, className? }
  // Add class filtering if className is provided
  
  const verifiedSheet = ss.getSheetByName('VERIFIED_STUDENTS');
  const verifiedData = verifiedSheet.getDataRange().getValues();
  
  let student = null;
  
  // Search by RollNumber or StudentID with optional class filter
  for (let i = 1; i < verifiedData.length; i++) {
    const row = verifiedData[i];
    const matchesRollOrID = row[rollNumberCol] === payload.rollNumber || 
                           row[studentIdCol] === payload.studentId;
    const matchesSchool = !payload.school || row[schoolCol] === payload.school;
    const matchesClass = !payload.className || row[classCol] === payload.className;
    
    if (matchesRollOrID && matchesSchool && matchesClass) {
      student = {
        studentId: row[studentIdCol],
        rollNumber: row[rollNumberCol],
        fullName: row[nameCol],
        schoolKey: row[schoolCol],
        schoolName: row[schoolNameCol],
        className: row[classCol],
        phone: row[phoneCol],
        email: row[emailCol],
        address: row[addressCol]
      };
      break;
    }
  }
  
  if (!student) {
    return { 
      found: false, 
      message: 'Student not found in verified records. Try different class or school.' 
    };
  }
  
  // Rest of function remains the same...
  // Get fee structure, payment history, calculate dues, etc.
}
```

---

## Usage Flow

### **Step 1: Student Opens Fee Form**
```
Form shows:
├─ Roll number input
├─ School dropdown
├─ Class dropdown (shows "Any class" - disabled until school selected)
└─ View fees button
```

### **Step 2: Student Selects School**
```
Frontend calls: loadAvailableClasses(school)
         ↓
Backend function: getAvailableClasses()
         ↓
Backend returns: { classes: ["Class I", "Class II", "Class III", ...] }
         ↓
Frontend populates class dropdown with available classes
         ↓
Student can now select a specific class (optional)
```

### **Step 3: Student Enters Roll Number and Optionally Selects Class**
```
Student enters roll number
Student optionally selects class
Student clicks "View fees"
         ↓
Frontend calls: loadDashboard()
         ↓
Backend function: getStudentFeeDetails()
  Filters by:
  ├─ rollNumber (required)
  ├─ school (if provided)
  └─ className (if provided - new feature!)
         ↓
Backend searches VERIFIED_STUDENTS sheet with all filters
         ↓
If found: Show student details + payment history
If not found: Show error message
```

---

## Benefits

✅ **Better Accuracy**: Class filter helps identify correct student if multiple students have same roll number
✅ **Improved UX**: Shows only relevant classes for selected school
✅ **Faster Lookup**: Less ambiguity when multiple students exist
✅ **Flexible**: Class selection is optional (can still lookup by roll number alone)

---

## Data Architecture

### **FEE_STRUCTURE Sheet** (Read to get classes)
Columns needed:
- School Key
- Class Name
- Monthly Fee Amount
- Yearly Fee Amount

### **VERIFIED_STUDENTS Sheet** (Search with new filter)
Columns needed:
- Student ID
- Roll Number
- Full Name
- **School Key** (for filtering)
- **Class** (NEW - for class filter!)
- Phone
- Email
- Status

---

## Testing Checklist

After implementing the backend functions:

- [ ] Form loads with school dropdown
- [ ] Form shows class dropdown disabled initially
- [ ] Select a school → Class dropdown enables
- [ ] Class dropdown shows available classes for that school
- [ ] Can search by roll number + school only (class blank)
- [ ] Can search by roll number + school + class
- [ ] Class filter correctly narrows down results
- [ ] Error shows if class filter has no matching student
- [ ] Class selection is preserved in draft
- [ ] Form works on mobile and desktop
- [ ] Multiple classes load correctly from FEE_STRUCTURE

---

## Notes

- Class filter is **optional** (students can still search with just roll number)
- If no school is selected, class dropdown is **disabled**
- Class options are loaded **dynamically** from FEE_STRUCTURE sheet
- Class filtering **narrows** the search, not expands it
- Improves lookup accuracy when multiple students exist

---

## Implementation Steps

1. ✅ Frontend HTML: Add class dropdown ✓
2. ✅ Frontend JS: Add class filter logic ✓
3. ⏳ Backend: Create `getAvailableClasses()` function
4. ⏳ Backend: Enhance `getStudentFeeDetails()` to filter by class
5. ⏳ Testing: Run through checklist

---

**Ready to implement in Google Apps Script!**
