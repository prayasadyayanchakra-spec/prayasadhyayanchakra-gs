/**
 * DIAGNOSTIC FUNCTION - Run this FIRST to identify the issue
 * This will help us understand your sheet structure and fix the problem
 */

function diagnoseClassFilterIssue() {
  Logger.log("=== DIAGNOSTIC REPORT ===");
  
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Check all sheet names
  Logger.log("\n1. ALL SHEET NAMES IN YOUR SPREADSHEET:");
  const sheets = ss.getSheets();
  sheets.forEach((sheet, index) => {
    Logger.log(`   Sheet ${index}: "${sheet.getName()}"`);
  });
  
  // Try to find the FEE STRUCTURE sheet
  Logger.log("\n2. LOOKING FOR FEE STRUCTURE SHEET:");
  let feeSheet = null;
  try {
    feeSheet = ss.getSheetByName("FEE STRUCTURE");
    if (feeSheet) {
      Logger.log("   ✓ Found sheet: 'FEE STRUCTURE'");
    }
  } catch(e) {
    Logger.log("   ✗ Cannot find sheet 'FEE STRUCTURE'");
  }
  
  if (!feeSheet) {
    Logger.log("   Trying alternative names...");
    const sheetNames = ["FEE_STRUCTURE", "Fee Structure", "SCHOOL_DATA", "Schools"];
    for (let name of sheetNames) {
      try {
        feeSheet = ss.getSheetByName(name);
        Logger.log(`   ✓ Found: '${name}'`);
        break;
      } catch(e) {
        Logger.log(`   ✗ Not found: '${name}'`);
      }
    }
  }
  
  if (!feeSheet) {
    Logger.log("   ✗ PROBLEM: No sheet found!");
    Logger.log("   Solution: Create or rename sheet to 'FEE STRUCTURE'");
    return;
  }
  
  // Get sheet data
  Logger.log("\n3. FEE STRUCTURE SHEET CONTENT:");
  const data = feeSheet.getDataRange().getValues();
  Logger.log(`   Total rows: ${data.length}`);
  Logger.log(`   Header row (Row 1):`);
  
  // Show headers
  if (data.length > 0) {
    data[0].forEach((header, index) => {
      Logger.log(`     Column ${String.fromCharCode(65 + index)} (index ${index}): "${header}"`);
    });
  }
  
  // Show first few data rows
  Logger.log(`\n   First 5 data rows (starting from Row 2):`);
  for (let i = 1; i < Math.min(6, data.length); i++) {
    Logger.log(`   Row ${i + 1}: ${data[i].map(cell => `"${cell}"`).join(", ")}`);
  }
  
  // Try to identify school column
  Logger.log("\n4. IDENTIFYING SCHOOL COLUMN:");
  let schoolCol = -1;
  let classCol = -1;
  
  if (data.length > 0) {
    data[0].forEach((header, index) => {
      const headerStr = String(header).toLowerCase();
      if (headerStr.includes("school")) {
        Logger.log(`   ✓ Found SCHOOL in Column ${String.fromCharCode(65 + index)} (index ${index}): "${header}"`);
        schoolCol = index;
      }
      if (headerStr.includes("class")) {
        Logger.log(`   ✓ Found CLASS in Column ${String.fromCharCode(65 + index)} (index ${index}): "${header}"`);
        classCol = index;
      }
    });
  }
  
  if (schoolCol === -1) {
    Logger.log(`   ✗ SCHOOL column not found`);
    Logger.log(`   Schools appear to be in Column A (index 0)`);
    schoolCol = 0;
  }
  
  if (classCol === -1) {
    Logger.log(`   ✗ CLASS column not found`);
    Logger.log(`   Need to identify where classes are`);
  }
  
  // Get unique schools
  Logger.log("\n5. UNIQUE SCHOOLS IN YOUR DATA:");
  const schools = new Set();
  for (let i = 1; i < data.length; i++) {
    if (data[i][schoolCol]) {
      schools.add(String(data[i][schoolCol]).trim());
    }
  }
  schools.forEach(school => {
    Logger.log(`   • "${school}"`);
  });
  
  // Check if getAvailableClasses function exists
  Logger.log("\n6. CHECKING FOR getAvailableClasses FUNCTION:");
  try {
    if (typeof getAvailableClasses === 'function') {
      Logger.log("   ✓ Function getAvailableClasses EXISTS");
      
      // Test it
      Logger.log("\n7. TESTING getAvailableClasses FUNCTION:");
      const firstSchool = Array.from(schools)[0];
      if (firstSchool) {
        Logger.log(`   Testing with school: "${firstSchool}"`);
        const result = getAvailableClasses({ school: firstSchool });
        Logger.log(`   Result: ${JSON.stringify(result)}`);
      }
    } else {
      Logger.log("   ✗ Function getAvailableClasses NOT FOUND");
      Logger.log("   Solution: Add the function from BACKEND_GET_AVAILABLE_CLASSES.js");
    }
  } catch(e) {
    Logger.log(`   ✗ Error: ${e.toString()}`);
  }
  
  Logger.log("\n=== END DIAGNOSTIC REPORT ===");
  Logger.log("\nRECOMMENDATIONS:");
  Logger.log("1. If SCHOOL column is not index 0, update schoolColumnIndex in getAvailableClasses");
  Logger.log("2. If CLASS column not found, identify which column has classes");
  Logger.log("3. Update columnIndex values in the backend function");
  Logger.log("4. Run test_getAvailableClasses to verify");
}
