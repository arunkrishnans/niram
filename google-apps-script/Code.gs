const SPREADSHEET_ID = '1OKrpcybB4opJPbnIraFnknG36hvCwsKEXG0_XVPKeqk';
const SHEET_NAME = 'Program RSVPs';
const GUEST_SHEET_NAME = 'Guest Details';
const API_VERSION = 'required-food-v11';
const RESPONSE_ID_HEADER = 'Response ID';
const HEADERS = [
  'Submitted at (UTC)',
  'Event key',
  'Event name',
  'Full name',
  'Attending',
  'Individuals over 12 (including submitter)',
  'Children aged 4–11',
  'Main food preference',
  'Bringing a guest',
  'Guest count',
  'Guest details moved to Guest Details tab',
  RESPONSE_ID_HEADER,
];
const GUEST_HEADERS = [
  'RSVP submitted at (UTC)',
  'Event name',
  'Inviter name',
  'Guest name',
  'Above 12?',
  'Between 4–11?',
];

function doPost(e) {
  try {
    if (!SPREADSHEET_ID || SPREADSHEET_ID === 'PASTE_YOUR_GOOGLE_SHEET_ID_HERE') {
      throw new Error('Set SPREADSHEET_ID in Code.gs before deploying.');
    }
    const rawPayload = e && e.parameter && e.parameter.payload;
    if (!rawPayload || rawPayload.length > 30000) {
      throw new Error('Missing or oversized RSVP payload.');
    }
    const data = JSON.parse(rawPayload);
    validatePayload(data);

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
      let sheet = spreadsheet.getSheetByName(SHEET_NAME);
      if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME);
      if (sheet.getLastRow() === 0) {
        sheet.appendRow(HEADERS);
        sheet.setFrozenRows(1);
      }
      let guestSheet = spreadsheet.getSheetByName(GUEST_SHEET_NAME);
      if (!guestSheet) guestSheet = spreadsheet.insertSheet(GUEST_SHEET_NAME);
      if (guestSheet.getLastRow() === 0) {
        guestSheet.appendRow(GUEST_HEADERS);
        guestSheet.setFrozenRows(1);
      }
      setGuestHeaders(guestSheet);
      migrateLegacyGuestRows(sheet, guestSheet);
      const responseIdColumn = ensureHeaderColumn(sheet, RESPONSE_ID_HEADER);
      const guestResponseIdColumn = ensureHeaderColumn(guestSheet, RESPONSE_ID_HEADER);
      const submittedAt = new Date();
      const row = [
        submittedAt,
        safeCell(data.eventKey),
        safeCell(data.eventName),
        safeCell(data.fullName),
        data.attending,
        data.adultCount,
        data.childCount,
        data.foodPreference,
        data.bringingGuest,
        data.guests.length,
        '',
      ];
      while (row.length < sheet.getLastColumn()) row.push('');
      row[responseIdColumn - 1] = data.responseId;
      const existingRsvpRow = findRowByValue(sheet, responseIdColumn, data.responseId);
      if (existingRsvpRow) {
        sheet.getRange(existingRsvpRow, 1, 1, row.length).setValues([row]);
      } else {
        sheet.appendRow(row);
      }

      if (existingRsvpRow) deleteGuestRowsForResponse(guestSheet, guestResponseIdColumn, data.responseId);
      if (data.guests.length) {
        const guestRows = data.guests.map(function (guest) {
          const guestRow = [
            submittedAt,
            safeCell(data.eventName),
            safeCell(guest.inviterName),
            safeCell(guest.guestName),
            guest.above12,
            guest.age4to11,
          ];
          while (guestRow.length < guestSheet.getLastColumn()) guestRow.push('');
          guestRow[guestResponseIdColumn - 1] = data.responseId;
          return guestRow;
        });
        guestSheet.getRange(guestSheet.getLastRow() + 1, 1, guestRows.length, guestSheet.getLastColumn()).setValues(guestRows);
      }
    } finally {
      lock.releaseLock();
    }
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return jsonResponse({ ok: false, error: 'Unable to save this RSVP.' });
  }
}

function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};
  if (params.action === 'status') {
    const callback = String(params.callback || '');
    const responseId = String(params.responseId || '');
    if (!/^__[A-Za-z0-9_]{1,100}$/.test(callback) || !/^[A-Za-z0-9_-]{10,120}$/.test(responseId)) {
      return jsonResponse({ ok: false, error: 'Invalid status check.' });
    }
    let found = false;
    try {
      const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
      if (sheet) {
        const responseColumn = findHeaderColumn(sheet, RESPONSE_ID_HEADER);
        if (responseColumn) found = Boolean(findRowByValue(sheet, responseColumn, responseId));
      }
    } catch (error) {
      console.error(error && error.stack ? error.stack : error);
    }
    return ContentService.createTextOutput(callback + '(' + JSON.stringify({ ok: true, found: found, responseId: responseId }) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return jsonResponse({
    ok: true,
    message: 'NIRAM RSVP endpoint is ready.',
    version: API_VERSION,
    guestDetailsSheet: GUEST_SHEET_NAME,
  });
}

function findHeaderColumn(sheet, header) {
  const lastColumn = sheet.getLastColumn();
  if (!lastColumn) return 0;
  const headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  return headers.findIndex(function (value) { return value.trim() === header; }) + 1;
}

function ensureHeaderColumn(sheet, header) {
  const existing = findHeaderColumn(sheet, header);
  if (existing) return existing;
  const column = Math.max(sheet.getLastColumn(), 0) + 1;
  sheet.getRange(1, column).setValue(header);
  return column;
}

function findRowByValue(sheet, column, value) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const match = sheet.getRange(2, column, lastRow - 1, 1).createTextFinder(value).matchEntireCell(true).findNext();
  return match ? match.getRow() : 0;
}

function deleteGuestRowsForResponse(sheet, responseIdColumn, responseId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const matches = sheet.getRange(2, responseIdColumn, lastRow - 1, 1).getDisplayValues();
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    if (matches[index][0] === responseId) sheet.deleteRow(index + 2);
  }
}

// Run once from the Apps Script editor to move guest JSON from older RSVP rows.
function migrateExistingGuestRows() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const rsvpSheet = spreadsheet.getSheetByName(SHEET_NAME);
    if (!rsvpSheet) throw new Error('The Program RSVPs sheet does not exist yet.');
    let guestSheet = spreadsheet.getSheetByName(GUEST_SHEET_NAME);
    if (!guestSheet) guestSheet = spreadsheet.insertSheet(GUEST_SHEET_NAME);
    if (guestSheet.getLastRow() === 0) {
      guestSheet.appendRow(GUEST_HEADERS);
      guestSheet.setFrozenRows(1);
    }
    setGuestHeaders(guestSheet);
    const moved = migrateLegacyGuestRows(rsvpSheet, guestSheet);
    console.log('Migrated ' + moved + ' legacy guest record(s).');
  } finally {
    lock.releaseLock();
  }
}

function setGuestHeaders(guestSheet) {
  GUEST_HEADERS.forEach(function (header, index) { guestSheet.getRange(1, index + 1).setValue(header); });
  ensureHeaderColumn(guestSheet, RESPONSE_ID_HEADER);
}

function migrateLegacyGuestRows(rsvpSheet, guestSheet) {
  const lastRow = rsvpSheet.getLastRow();
  const lastColumn = rsvpSheet.getLastColumn();
  if (lastRow < 2 || lastColumn < 1) return 0;

  const headers = rsvpSheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  const guestColumn = headers.findIndex(function (header) {
    return ['Guest details (JSON)', 'Guest details (see Guest Details tab)', 'Guest details moved to Guest Details tab'].includes(header.trim());
  }) + 1;
  if (!guestColumn) return 0;

  const rows = rsvpSheet.getRange(2, 1, lastRow - 1, lastColumn).getValues();
  const migratedRows = [];
  const migratedCellRows = [];
  rows.forEach(function (row, index) {
    const cell = row[guestColumn - 1];
    if (typeof cell !== 'string' || !cell.trim()) return;
    let guests;
    try {
      guests = JSON.parse(cell);
    } catch (error) {
      return;
    }
    if (!Array.isArray(guests) || !guests.length) return;
    const validGuests = guests.every(function (guest) {
      return guest && typeof guest.guestName === 'string' && guest.guestName.trim()
        && ['Yes', 'No'].includes(guest.above12)
        && (!Object.prototype.hasOwnProperty.call(guest, 'age4to11') || ['Yes', 'No'].includes(guest.age4to11));
    });
    if (!validGuests) return;
    guests.forEach(function (guest) {
      migratedRows.push([
        row[0],
        safeCell(row[2]),
        safeCell(guest.inviterName || row[3]),
        safeCell(guest.guestName),
        guest.above12,
        ['Yes', 'No'].includes(guest.age4to11) ? guest.age4to11 : '',
      ]);
    });
    migratedCellRows.push(index + 2);
  });

  if (!migratedRows.length) return 0;
  guestSheet.getRange(guestSheet.getLastRow() + 1, 1, migratedRows.length, GUEST_HEADERS.length).setValues(migratedRows);
  migratedCellRows.forEach(function (rowNumber) {
    rsvpSheet.getRange(rowNumber, guestColumn).clearContent();
  });
  rsvpSheet.getRange(1, guestColumn).setValue('Guest details moved to Guest Details tab');
  return migratedRows.length;
}

function validatePayload(data) {
  if (!data || typeof data !== 'object') throw new Error('Invalid payload.');
  if (typeof data.responseId !== 'string' || !/^[A-Za-z0-9_-]{10,120}$/.test(data.responseId)) throw new Error('Invalid response ID.');
  ['eventKey', 'eventName', 'fullName'].forEach(function (key) {
    if (typeof data[key] !== 'string' || !data[key].trim() || data[key].length > 300) {
      throw new Error('Invalid field: ' + key);
    }
  });
  if (data.attending !== 'Yes' && data.attending !== 'No') throw new Error('Invalid attendance choice.');
  if (!Number.isInteger(data.adultCount) || data.adultCount < 0 || data.adultCount > 50) throw new Error('Invalid adult count.');
  if (!Number.isInteger(data.childCount) || data.childCount < 0 || data.childCount > 50) throw new Error('Invalid child count.');
  if (data.attending === 'Yes' && data.adultCount < 1) throw new Error('At least one adult attendee is required.');
  if (data.attending === 'No' && (data.adultCount !== 0 || data.childCount !== 0)) throw new Error('Attendance counts must be zero for a declined RSVP.');
  if (!['', 'Vegetarian', 'Non-Vegetarian'].includes(data.foodPreference)) throw new Error('Invalid food preference.');
  if (data.attending === 'Yes' && !data.foodPreference) throw new Error('Food preference is required for an attending RSVP.');
  if (data.bringingGuest !== 'Yes' && data.bringingGuest !== 'No') throw new Error('Invalid guest choice.');
  if (!Array.isArray(data.guests) || data.guests.length > 12) throw new Error('Invalid guest list.');
  if (data.attending !== 'Yes' && (data.bringingGuest !== 'No' || data.guests.length)) throw new Error('Guests require an attending RSVP.');
  if (data.bringingGuest === 'Yes' && !data.guests.length) throw new Error('Guest details are required.');
  if (data.guests.length && data.bringingGuest !== 'Yes') throw new Error('Unexpected guest details.');
  data.guests.forEach(function (guest) {
    if (!guest || typeof guest.guestName !== 'string' || !guest.guestName.trim() || guest.guestName.length > 120) {
      throw new Error('A guest name is required.');
    }
    if (!['Yes', 'No'].includes(guest.above12)) throw new Error('Guest over-12 answer is required.');
    if (guest.above12 === 'No' && !['Yes', 'No'].includes(guest.age4to11)) {
      throw new Error('Guest 4–11 answer is required when the guest is not above 12.');
    }
    if (guest.above12 === 'Yes' && guest.age4to11 !== '') {
      throw new Error('The 4–11 answer should be blank when the guest is above 12.');
    }
    if (typeof guest.inviterName !== 'string' || !guest.inviterName.trim() || guest.inviterName.length > 120) {
      throw new Error('The inviting person name is required.');
    }
  });
}

function safeCell(value) {
  const text = String(value == null ? '' : value);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function jsonResponse(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
