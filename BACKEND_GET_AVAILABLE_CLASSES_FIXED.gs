/**
 * GET AVAILABLE CLASSES - CORRECTED FOR YOUR SHEET STRUCTURE
 * 
 * Your sheet: "FEE STRUCTURE" (note: with space and capital letters)
 * Schools: In column A (rows 2-20)
 * This version handles your specific sheet structure
 */

function getAvailableClasses(payload) {
  try {
    // Input validation
    if (!payload || !payload.school) {
      Logger.log('getAvailableClasses: No school parameter provided');
      return { error: 'School parameter is required', classes: [] };
    }

    Logger.log('getAvailableClasses called with school: ' + payload.school);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // Try exact name first
    let feeStructureSheet = null;
    
    // Try "FEE STRUCTURE" (with space and caps)
    try {
      feeStructureSheet = ss.getSheetByName('FEE STRUCTURE');
      Logger.log('Found sheet: FEE STRUCTURE');
    } catch (e) {
      Logger.log('Not found: FEE STRUCTURE, trying alternatives...');
    }
    
    // Try alternative names
    if (!feeStructureSheet) {
      const names = ['FEE_STRUCTURE', 'Fee Structure', 'SCHOOL_DATA', 'Schools'];
      for (let name of names) {
        try {
          feeStructureSheet = ss.getSheetByName(name);
          Logger.log('Found sheet: ' + name);
          break;
        } catch (e) {
          // Continue to next
        }
      }
    }
    
    if (!feeStructureSheet) {
      Logger.log('ERROR: FEE STRUCTURE sheet not found');
      return { error: 'FEE STRUCTURE sheet not found', classes: [] };
    }

    // Get all data
    const data = feeStructureSheet.getDataRange().getValues();
    Logger.log('Sheet has ' + data.length + ' rows');
    
    if (data.length < 2) {
      Logger.log('ERROR: Sheet is empty (no data rows)');
      return { error: 'FEE STRUCTURE sheet is empty', classes: [] };
    }

    // Define column indices based on your structure
    // You mentioned schools in column A (index 0)
    // We need to find where classes are
    
    // Auto-detect columns from header
    let schoolColumnIndex = 0;    // Default: Column A for schools
    let classColumnIndex = -1;     // Will detect from header
    
    // Look for headers
    const headers = data[0];
    headers.forEach((header, index) => {
      const headerLower = String(header).toLowerCase();
      if (headerLower.includes('class')) {
        classColumnIndex = index;
        Logger.log('Found CLASS column at index ' + index + ': ' + header);
      }
      if (headerLower.includes('school')) {
        schoolColumnIndex = index;
        Logger.log('Found SCHOOL column at index ' + index + ': ' + header);
      }
    });
    
    // If class column not found, try common positions
    if (classColumnIndex === -1) {
      Logger.log('CLASS column not found in headers, trying common positions...');
      // Check if column B might have classes
      if (data[1] && data[1].length > 1) {
        classColumnIndex = 1; // Column B
        Logger.log('Assuming CLASS is in Column B (index 1)');
      }
    }
    
    if (classColumnIndex === -1) {
      Logger.log('ERROR: Cannot find CLASS column');
      return { error: 'Cannot find CLASS column in sheet', classes: [] };
    }
    
    Logger.log('Using schoolColumnIndex=' + schoolColumnIndex + ', classColumnIndex=' + classColumnIndex);
    
    // Extract unique classes for the selected school
    const classes = new Set();
    
    // Start from row 2 (index 1) to skip header
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      
      // Check if row has data
      if (!row || row.length < Math.max(schoolColumnIndex, classColumnIndex) + 1) {
        continue;
      }
      
      const schoolKey = String(row[schoolColumnIndex]).trim();
      const className = String(row[classColumnIndex]).trim();
      
      Logger.log(`Row ${i + 1}: School="${schoolKey}", Class="${className}"`);
      
      // Match the requested school (case-insensitive comparison)
      if (schoolKey.toUpperCase() === payload.school.toUpperCase() && className) {
        classes.add(className);
        Logger.log(`  ✓ Added class: "${className}"`);
      }
    }

    const sortedClasses = Array.from(classes).sort();
    
    Logger.log('Found ' + sortedClasses.length + ' classes for school: ' + payload.school);
    sortedClasses.forEach(cls => Logger.log('  - ' + cls));

    return {
      classes: sortedClasses,
      school: payload.school,
      count: sortedClasses.length,
      success: true
    };

  } catch (error) {
    Logger.log('ERROR in getAvailableClasses: ' + error.toString());
    return { 
      error: error.toString(),
      classes: [],
      success: false
    };
  }
}


/**
 * TEST FUNCTION - Run this to verify everything works
 * 
 * HOW TO RUN:
 * 1. In Google Apps Script editor, select "test_getAvailableClasses" from dropdown
 * 2. Click the blue Run (▶️) button
 * 3. Click View → Logs to see results
 */
function test_getAvailableClasses() {
  Logger.log('=== TEST getAvailableClasses ===\n');
  
  // Test with known schools from your data
  const schools = [
    'BOKAKHAT JATIYA BIDYALAY',
    'BRAHMAPUTRA ATIYA BIDYALAY', 
    'MOHURAMUKH ATIYA BIDYALAY'
  ];
  
  schools.forEach(school => {
    Logger.log('\nTesting: ' + school);
    Logger.log('─'.repeat(50));
    const result = getAvailableClasses({ school: school });
    Logger.log('Result: ' + JSON.stringify(result));
  });
  
  Logger.log('\n=== END TEST ===');
}


/**
 * ALTERNATIVE TEST - If above school names don't work
 * This will show you the EXACT school names in your data
 */
function test_showAllSchools() {
  Logger.log('=== ALL SCHOOL VALUES IN YOUR DATA ===\n');
  
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Find the sheet
  let feeSheet = null;
  try {
    feeSheet = ss.getSheetByName('FEE STRUCTURE');
  } catch (e) {
    // Try alternatives
    const names = ['FEE_STRUCTURE', 'Fee Structure'];
    for (let name of names) {
      try {
        feeSheet = ss.getSheetByName(name);
        break;
      } catch (e) {}
    }
  }
  
  if (!feeSheet) {
    Logger.log('ERROR: Cannot find FEE STRUCTURE sheet');
    return;
  }
  
  const data = feeSheet.getDataRange().getValues();
  const schools = new Set();
  
  // Assuming schools in column A
  for (let i = 1; i < data.length; i++) {
    if (data[i][0]) {
      schools.add(String(data[i][0]).trim());
    }
  }
  
  Logger.log('Unique schools in your data:');
  Array.from(schools).forEach(school => {
    Logger.log(`  • "${school}"`);
  });
  
  Logger.log('\nCopy exactly one of these school names and use in test');
}
