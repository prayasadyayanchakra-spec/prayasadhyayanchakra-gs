/**
 * GET AVAILABLE CLASSES - Backend Function
 * 
 * This function should be added to your Google Apps Script project.
 * It returns all unique classes for a selected school from the FEE_STRUCTURE sheet.
 * 
 * HOW TO IMPLEMENT:
 * 1. Open your Google Apps Script project (linked to the Google Sheet)
 * 2. Create a new file or add this function to your existing code.gs
 * 3. Update the column indices to match your FEE_STRUCTURE sheet structure
 * 4. Test by calling it from the Sheet or console
 */

function getAvailableClasses(payload) {
  try {
    // Input validation
    if (!payload || !payload.school) {
      return { error: 'School parameter is required', classes: [] };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const feeStructureSheet = ss.getSheetByName('FEE_STRUCTURE');
    
    if (!feeStructureSheet) {
      return { error: 'FEE_STRUCTURE sheet not found', classes: [] };
    }

    // Get all data from FEE_STRUCTURE sheet
    const data = feeStructureSheet.getDataRange().getValues();
    
    if (data.length < 2) {
      return { error: 'FEE_STRUCTURE sheet is empty', classes: [] };
    }

    // Define column indices (adjust these to match your sheet structure)
    // Row 0 is headers, so data[i][colIndex] gets the value
    // Update these indices based on your FEE_STRUCTURE sheet columns
    const schoolColumnIndex = 0;    // Column A: School Key/Name
    const classColumnIndex = 1;     // Column B: Class Name
    
    // Extract unique classes for the selected school
    const classes = new Set();
    
    for (let i = 1; i < data.length; i++) {  // Start from row 1 to skip headers
      const row = data[i];
      
      // Check if row has data
      if (!row || row.length < 2) continue;
      
      const schoolKey = String(row[schoolColumnIndex]).trim();
      const className = String(row[classColumnIndex]).trim();
      
      // Match the requested school
      if (schoolKey === payload.school && className) {
        classes.add(className);
      }
    }

    // Convert Set to sorted array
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


/**
 * ALTERNATIVE VERSION - If you have a different sheet structure
 * Use this if schools and classes are in separate sheets or columns
 */

function getAvailableClasses_Alternative(payload) {
  try {
    if (!payload || !payload.school) {
      return { error: 'School parameter is required', classes: [] };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // Try to get CLASS_STRUCTURE sheet if it exists
    let classSheet = null;
    try {
      classSheet = ss.getSheetByName('CLASS_STRUCTURE');
    } catch (e) {
      // If CLASS_STRUCTURE doesn't exist, use FEE_STRUCTURE
    }
    
    const sourceSheet = classSheet || ss.getSheetByName('FEE_STRUCTURE');
    
    if (!sourceSheet) {
      return { error: 'Required sheet not found', classes: [] };
    }

    const data = sourceSheet.getDataRange().getValues();
    
    if (data.length < 2) {
      return { error: 'Sheet is empty', classes: [] };
    }

    // Adjust column indices for your structure
    const schoolColumnIndex = 0;
    const classColumnIndex = 1;
    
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


/**
 * TEST FUNCTION - Run this to verify getAvailableClasses works
 */
function test_getAvailableClasses() {
  // Test with each school
  const schools = ['bokakhat', 'brahmaputra', 'mohuramukh'];
  
  schools.forEach(school => {
    const result = getAvailableClasses({ school: school });
    Logger.log('School: ' + school);
    Logger.log('Classes: ' + JSON.stringify(result.classes));
    Logger.log('---');
  });
}
