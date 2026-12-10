# Class Filter Error - Visual Diagnosis Guide

## The Problem Flow

```
┌─────────────────────────────────┐
│  Website Student Fee Form       │
│                                 │
│  School: [ Select school ▼ ]    │ ← User clicks
└─────────────────────────────────┘
              ↓
┌─────────────────────────────────┐
│  Frontend JavaScript            │
│  loadAvailableClasses()         │
│  Calls: getAvailableClasses()   │
└─────────────────────────────────┘
              ↓
┌─────────────────────────────────┐
│  Google Apps Script             │
│  MISSING FUNCTION!              │ ← ❌ Function doesn't exist
│  getAvailableClasses()          │
└─────────────────────────────────┘
              ↓
┌─────────────────────────────────┐
│  Website Shows Error            │
│  "Error loading classes"        │ ← This is what user sees
└─────────────────────────────────┘
```

## The Solution

```
┌─────────────────────────────────┐
│  Website Student Fee Form       │
│                                 │
│  School: [ Select school ▼ ]    │
└─────────────────────────────────┘
              ↓
┌─────────────────────────────────┐
│  Frontend JavaScript            │
│  loadAvailableClasses()         │
│  Calls: getAvailableClasses()   │
└─────────────────────────────────┘
              ↓
┌─────────────────────────────────┐
│  Google Apps Script             │
│  ✓ Function EXISTS NOW!         │ ← ✅ You added the function
│  getAvailableClasses()          │
│                                 │
│  Fetches FEE_STRUCTURE sheet    │
│  Finds matching classes         │
│  Returns: ["Class I", "II", ... │
└─────────────────────────────────┘
              ↓
┌─────────────────────────────────┐
│  Website Shows Classes          │
│  Class: [ Any class           ▼ │ ← User can select
│          [ Class I            ] │
│          [ Class II           ] │
│          [ Class III          ] │
└─────────────────────────────────┘
```

## Sheet Structure Understanding

### Your Google Sheet has this data:

```
FEE_STRUCTURE Sheet:
┌──────────────┬─────────┬─────────────┬────────────┐
│ School       │ Class   │ Monthly Fee │ Yearly Fee │
├──────────────┼─────────┼─────────────┼────────────┤
│ bokakhat     │ Class I │ 1000        │ 10000      │
│ bokakhat     │ Class II│ 1200        │ 12000      │
│ brahmaputra  │ Class I │ 1000        │ 10000      │
│ brahmaputra  │ Class II│ 1100        │ 11000      │
└──────────────┴─────────┴─────────────┴────────────┘
   Column A      Column B   Column C    Column D
   Index 0       Index 1    Index 2     Index 3
```

### The function looks for:
```
schoolColumnIndex = 0    ← Looks in Column A for school
classColumnIndex = 1     ← Looks in Column B for class
```

### Then it:
1. Reads all rows
2. Finds rows where Column A = selected school
3. Collects all unique values from Column B for that school
4. Returns them as a list

---

## Fixing the Column Indices

### Step 1: Check Your Actual Sheet

Your FEE_STRUCTURE might look different! For example:

**Option A - Standard (Most Common)**
```
School | Class | ...
  ↓      ↓
  0      1     (use these indices)
```

**Option B - With ID Column**
```
ID | School | Class | ...
 ↓    ↓       ↓
 0    1       2     (use schoolColumnIndex=1, classColumnIndex=2)
```

**Option C - Different Order**
```
Name | Class | School | ...
 ↓     ↓       ↓
 0     1       2     (use schoolColumnIndex=2, classColumnIndex=1)
```

### Step 2: Update Your Code

After identifying columns, update:
```javascript
const schoolColumnIndex = X;    // Replace X with actual column number
const classColumnIndex = Y;     // Replace Y with actual column number
```

---

## Validation Checklist

```
Before you test:
[ ] FEE_STRUCTURE sheet exists in Google Sheet
[ ] FEE_STRUCTURE has at least one row of data (besides headers)
[ ] Column with school values identified ✓
[ ] Column with class values identified ✓
[ ] Column indices updated in code ✓

Testing:
[ ] Run test_getAvailableClasses function
[ ] Check Logs (View → Logs) for output
[ ] See classes listed for each school ✓
[ ] No error messages in logs ✓

After testing:
[ ] Reload website with Ctrl+F5
[ ] Select a school
[ ] See classes in dropdown ✓
[ ] No "Error loading classes" message ✓
```

---

## Common Issues & Fixes

| Issue | Cause | Fix |
|-------|-------|-----|
| Still shows "Error loading classes" | Column indices wrong | Verify columns A/B match your data |
| No classes appear (but no error either) | School name mismatch (case-sensitive) | Check school value in sheet matches dropdown value |
| Blank classes dropdown | FEE_STRUCTURE sheet empty | Add data to FEE_STRUCTURE sheet |
| "FEE_STRUCTURE sheet not found" | Sheet named differently | Rename sheet to FEE_STRUCTURE or update code |
| Wrong classes appear | Columns swapped or wrong | Verify schoolColumnIndex and classColumnIndex |

---

## Success - What It Looks Like

**Before (Broken):**
```
School: [bokakhat ▼]
Class:  [Error loading classes ▼]
Roll:   [Enter roll number]
```

**After (Working):**
```
School: [bokakhat ▼]
Class:  [Any class ▼]
         [Class I]
         [Class II]
         [Class III]
Roll:   [Enter roll number]
```

---

**Once this is working, students can properly filter by School → Class → Roll Number!**
