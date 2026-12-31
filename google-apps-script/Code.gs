const SPREADSHEET_ID = '1OKrpcybB4opJPbnIraFnknG36hvCwsKEXG0_XVPKeqk';
const SHEET_NAME = 'Program RSVPs';
const GUEST_SHEET_NAME = 'Guest Details';
const API_VERSION = 'guest-details-tab-v3';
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
];
const GUEST_HEADERS = [
  'RSVP submitted at (UTC)',
  'Event name',
  'Inviter name',
  'Guest name',
  'Above 12?',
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
      sheet.appendRow(row);
      if (data.guests.length) {
        const guestRows = data.guests.map(function (guest) {
          return [
            submittedAt,
            safeCell(data.eventName),
            safeCell(guest.inviterName),
            safeCell(guest.guestName),
            guest.above12,
          ];
        });
        guestSheet.getRange(guestSheet.getLastRow() + 1, 1, guestRows.length, GUEST_HEADERS.length).setValues(guestRows);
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

function doGet() {
  return jsonResponse({
    ok: true,
    message: 'NIRAM RSVP endpoint is ready.',
    version: API_VERSION,
    guestDetailsSheet: GUEST_SHEET_NAME,
  });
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
  guestSheet.getRange(1, 1, 1, GUEST_HEADERS.length).setValues([GUEST_HEADERS]);
  if (guestSheet.getLastColumn() > GUEST_HEADERS.length) {
    guestSheet.getRange(1, GUEST_HEADERS.length + 1).setValue('Legacy age 4–11 answer (previous form)');
  }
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
        && ['Yes', 'No'].includes(guest.above12);
    });
    if (!validGuests) return;
    guests.forEach(function (guest) {
      migratedRows.push([
        row[0],
        safeCell(row[2]),
        safeCell(guest.inviterName || row[3]),
        safeCell(guest.guestName),
        guest.above12,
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
