const SPREADSHEET_ID = "1ivHpf9y14mHXxcCaeTAWE3-WZ4iJCqiE4G6cLg2Mmto";

// ── Spreadsheet accessor ─────────────────────────────────────
// Re-opens the spreadsheet on every script execution (no caching).
function getSpreadsheet() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

// ── Read a single sheet (direct, no cache) ───────────────────
function readSheet(sheetName) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error("Sheet '" + sheetName + "' not found");

  // For FMS read columns A–W (23 cols) to cover all pages:
  // NewLead uses A-M (1-13), CallTracker uses N-O (14-15),
  // ReceivedPatient uses R,T,U,W (18,20,21,23)
  if (sheetName === "FMS") {
    const lastRow = sheet.getLastRow();
    if (lastRow < 1) return [];
    return sheet.getRange(1, 1, lastRow, 23).getDisplayValues();
  }

  return sheet.getDataRange().getDisplayValues();
}

// ── doGet ────────────────────────────────────────────────────
function doGet(e) {
  try {
    const action = e.parameter.action || "single";

    // ── MULTI: fetch multiple sheets in one round-trip ──────
    if (action === "multi") {
      const sheetsParam = e.parameter.sheets || "";
      const sheetNames = sheetsParam.split(",").map(function(s) { return s.trim(); }).filter(Boolean);

      if (sheetNames.length === 0) return jsonError("No sheets specified");

      const result = {};
      for (var i = 0; i < sheetNames.length; i++) {
        result[sheetNames[i]] = readSheet(sheetNames[i]);
      }

      return ContentService.createTextOutput(
        JSON.stringify({ success: true, data: result })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    // ── SINGLE: original single-sheet fetch ─────────────────
    const sheetName = e.parameter.sheet || "Data";
    const data = readSheet(sheetName);

    return ContentService.createTextOutput(
      JSON.stringify({
        success: true,
        updated: new Date().toISOString(),
        rows: data.length,
        data: data
      })
    ).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return jsonError(err.message || "Server error");
  }
}

// ── doPost ───────────────────────────────────────────────────
function doPost(e) {
  try {
    const params = e.parameter;
    const action = params.action || "insert";

    if (action === "uploadFile") return handleFileUpload(e);

    const sheetName = params.sheetName;
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) throw new Error("Sheet '" + sheetName + "' not found");

    // ── INSERT ────────────────────────────────────────────────
    // For FMS: LockService + auto-generate Lead No (unique, concurrent-safe)
    // For all other sheets: plain appendRow, no Lead No generation
    if (action === "insert") {
      const rowData = JSON.parse(params.rowData);

      // FMS only — generate unique Lead No under a script lock
      if (sheetName === "FMS") {
        const lock = LockService.getScriptLock();
        try {
          lock.waitLock(15000);

          const DATA_START_ROW = 7;
          const lastRow = sheet.getLastRow();
          let nextNum = 1;

          if (lastRow >= DATA_START_ROW) {
            const colB = sheet
              .getRange(DATA_START_ROW, 2, lastRow - DATA_START_ROW + 1, 1)
              .getValues();
            for (var i = colB.length - 1; i >= 0; i--) {
              const cell = String(colB[i][0]).trim();
              if (cell) {
                const match = cell.match(/(\d+)$/);
                if (match) { nextNum = parseInt(match[1]) + 1; }
                break;
              }
            }
          }

          const leadNo = "LD-" + String(nextNum).padStart(3, "0");
          rowData[1] = leadNo;

          sheet.appendRow(rowData);
          SpreadsheetApp.flush();

          return jsonSuccess("Data inserted successfully", { leadNo: leadNo });

        } finally {
          lock.releaseLock();
        }
      }

      // All other sheets — just append the row exactly as sent
      sheet.appendRow(rowData);
      SpreadsheetApp.flush();
      return jsonSuccess("Data inserted successfully");
    }

    // ── UPDATE ───────────────────────────────────────────────
    if (action === "update") {
      const rowIndex = parseInt(params.rowIndex);
      const rowData = JSON.parse(params.rowData);
      if (isNaN(rowIndex) || rowIndex < 2) throw new Error("Invalid row index");

      const existingData = sheet.getRange(rowIndex, 1, 1, rowData.length).getValues()[0];
      const mergedData = existingData.map(function(v, i) {
        return (rowData[i] !== "" && rowData[i] !== undefined) ? rowData[i] : v;
      });
      sheet.getRange(rowIndex, 1, 1, mergedData.length).setValues([mergedData]);
      SpreadsheetApp.flush();
      return jsonSuccess("Data updated successfully");
    }

    // ── UPDATE BY LEAD NO (Specific Columns Only) ────────────
    if (action === "updateByLeadNo") {
      const leadNo = params.leadNo;
      const updates = JSON.parse(params.updates); // Expected format: { "18": "Value" } (1-based col index)
      if (!leadNo) throw new Error("Missing leadNo parameter");

      // Search Column B for Lead No
      const data = sheet.getDataRange().getValues();
      let targetRowIndex = -1;
      for (let i = 0; i < data.length; i++) {
        if (data[i][1] === leadNo) {
          targetRowIndex = i + 1; // 1-based row index for Google Sheets
          break;
        }
      }

      if (targetRowIndex === -1) throw new Error("Lead No " + leadNo + " not found");

      // Update specifically requested columns without touching others
      Object.keys(updates).forEach(colStr => {
        const colIndex = parseInt(colStr);
        if (colIndex > 0) {
          sheet.getRange(targetRowIndex, colIndex).setValue(updates[colStr]);
        }
      });

      SpreadsheetApp.flush();
      return jsonSuccess("Columns updated successfully");
    }


    // ── UPDATE CELL ──────────────────────────────────────────
    if (action === "updateCell") {
      const rowIndex = parseInt(params.rowIndex);
      const columnIndex = parseInt(params.columnIndex);
      const value = params.value;
      if (isNaN(rowIndex) || rowIndex < 1 || isNaN(columnIndex) || columnIndex < 1)
        throw new Error("Invalid row or column index");

      sheet.getRange(rowIndex, columnIndex).setValue(value);
      SpreadsheetApp.flush();
      return jsonSuccess("Cell updated successfully");
    }

    // ── DELETE ───────────────────────────────────────────────
    if (action === "delete") {
      const rowIndex = parseInt(params.rowIndex);
      if (isNaN(rowIndex) || rowIndex < 2) throw new Error("Invalid row index");
      sheet.deleteRow(rowIndex);
      SpreadsheetApp.flush();
      return jsonSuccess("Row deleted successfully");
    }

    // ── MARK DELETED ─────────────────────────────────────────
    if (action === "markDeleted") {
      const rowIndex = parseInt(params.rowIndex);
      const columnIndex = parseInt(params.columnIndex);
      const value = params.value || "Yes";
      if (isNaN(rowIndex) || rowIndex < 2) throw new Error("Invalid row index");
      if (isNaN(columnIndex) || columnIndex < 1) throw new Error("Invalid column index");

      sheet.getRange(rowIndex, columnIndex).setValue(value);
      SpreadsheetApp.flush();
      return jsonSuccess("Row marked as deleted successfully");
    }

    // ── BATCH INSERT ─────────────────────────────────────────
    if (action === "batchInsert") {
      const rowsData = JSON.parse(params.rowsData);
      if (!Array.isArray(rowsData) || rowsData.length === 0)
        throw new Error("Invalid rows data for batch insert");

      const lastRow = sheet.getLastRow();
      sheet.getRange(lastRow + 1, 1, rowsData.length, rowsData[0].length).setValues(rowsData);
      SpreadsheetApp.flush();
      return jsonSuccess("Batch insert successful", { rowsInserted: rowsData.length });
    }

    throw new Error("Unknown action: " + action);

  } catch (error) {
    console.error("Error in doPost:", error);
    return ContentService.createTextOutput(
      JSON.stringify({ success: false, error: error.toString() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

// ── File Upload ───────────────────────────────────────────────
function handleFileUpload(e) {
  try {
    const params = e.parameter;
    if (!params.base64Data || !params.fileName || !params.mimeType || !params.folderId)
      throw new Error("Missing required parameters for file upload");

    const fileUrl = uploadFileToDrive(params.base64Data, params.fileName, params.mimeType, params.folderId);
    if (!fileUrl) throw new Error("Failed to upload file to Google Drive");

    return ContentService.createTextOutput(
      JSON.stringify({ success: true, fileUrl: fileUrl, message: "File uploaded successfully" })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    console.error("Error in handleFileUpload:", error);
    return ContentService.createTextOutput(
      JSON.stringify({ success: false, error: error.toString() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function uploadFileToDrive(base64Data, fileName, mimeType, folderId) {
  try {
    var fileData = base64Data;
    if (base64Data.indexOf("base64,") !== -1) fileData = base64Data.split("base64,")[1];

    const decoded = Utilities.base64Decode(fileData);
    const blob = Utilities.newBlob(decoded, mimeType, fileName);
    const folder = DriveApp.getFolderById(folderId);
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return "https://drive.google.com/uc?export=view&id=" + file.getId();
  } catch (error) {
    console.error("Error in uploadFileToDrive:", error);
    return null;
  }
}

// ── Shared response helpers ───────────────────────────────────
function jsonError(msg) {
  return ContentService.createTextOutput(
    JSON.stringify({ success: false, error: msg })
  ).setMimeType(ContentService.MimeType.JSON);
}

function jsonSuccess(msg, additionalData) {
  const response = Object.assign({ success: true, message: msg }, additionalData || {});
  return ContentService.createTextOutput(
    JSON.stringify(response)
  ).setMimeType(ContentService.MimeType.JSON);
}
