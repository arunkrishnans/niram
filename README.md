# NIRAM Program RSVP

A single mobile-friendly RSVP page for the three yearly celebrations. The event title, theme, and optional banner are selected from one editable config; a Google Apps Script endpoint appends submissions to a Google Sheet. No separate guest form or database is used.

## Included questions

Main food preference is mandatory when attending. A declined RSVP keeps this question disabled and does not require an answer.

The RSVP follows the questions in the published NIRAM form: full name; attendance; count of family members over 12 (including the submitter); count of children aged 4–11; main food preference; and whether guests are coming. A “Yes” to guests expands guest-name plus the “above 12?” and “between 4–11?” Yes/No questions inline. Both guest age responses are required and stored in the `Guest Details` tab. The submitter’s full name is recorded as the inviter. The form supports multiple guests.

## Choose the program and banner

Edit `config.js` and set `CURRENT_EVENT` to one of:

- `christmasNewYear`
- `vishuEasterEid`
- `onam`

Each entry has a `name`, `description`, `theme`, `greeting`, and optional `bannerImageUrl`. Set a publicly accessible HTTPS image URL to use it as the page background, or leave it blank to use the built-in themed background. The URL must remain accessible to guests.

## Connect the form to Google Sheets

1. The supplied spreadsheet is already selected in `google-apps-script/Code.gs`; the sheet ID is configured there.
2. Sign in to your Google account, open [Google Apps Script](https://script.google.com/), create a project, and replace the starter code with the contents of `google-apps-script/Code.gs`.
3. Select **Deploy → New deployment → Web app**. Set **Execute as** to your account and **Who has access** to **Anyone**, then deploy and approve the requested spreadsheet access.
4. Copy the deployed web app URL ending in `/exec` into `GOOGLE_APPS_SCRIPT_URL` in `config.js` and save/publish the site.
5. Submit a test RSVP and confirm it appears in `Program RSVPs`. The script creates that tab and the separate `Guest Details` tab with headers automatically. Each guest gets a row linked to the RSVP by submission time, event, and inviter name.
6. Verify the deployed `/exec` URL returns JSON containing `"version":"required-food-v11"`. If it shows an earlier version, in Apps Script replace `Code.gs` with this repository’s `google-apps-script/Code.gs`, then choose **Deploy → Manage deployments → Edit → New version → Deploy**.
7. To move guest JSON already stored in older RSVP rows, select `migrateExistingGuestRows` in the Apps Script function dropdown and click **Run** once. Approve access if prompted. It copies valid guest records to `Guest Details`, clears old JSON cells after copying, and renames that column. New submissions also migrate legacy rows automatically. Legacy submissions that do not contain the restored 4–11 response leave that new column blank.

The Apps Script endpoint is public so invitees can submit without signing into Google. Keep the spreadsheet private; do not put credentials in the front-end. Re-deploy the Apps Script when changing the backend code. If you edit the questions, keep the matching field names and validations in the Apps Script in sync. Google account authorization and deployment must be completed by the spreadsheet owner while signed in; the deployed `/exec` URL is required to finish connecting the form.

## Publish with GitHub Pages

1. Create a GitHub repository and upload the project files to its root (including `index.html`, `styles.css`, `config.js`, and `app.js`).
2. In the repository, open **Settings → Pages**. Choose **Deploy from a branch**, select the `main` branch and `/ (root)`, then save.
3. Open the published Pages URL on a phone and test all paths: attending / not attending, bringing no guest, and adding one or more guests.

No build command or package installation is required. GitHub Pages serves these static files directly.

## Notes

- A submitted RSVP creates one row in `Program RSVPs`; each guest is stored as an individual row in `Guest Details`. The 4–11 question appears only when the guest is not above 12, and an answer is required then.
- The RSVP is saved in this browser's local storage for 40 days. It's device/browser-specific; clearing site data removes it. The stable response ID lets Apps Script v8 update the existing RSVP and replace its guest rows rather than create duplicates.
- The form submits cross-origin and verifies the write through the Apps Script status endpoint. Replace `google-apps-script/Code.gs`, deploy a new version, and confirm the `/exec` response includes `"version":"required-food-v11"`. The web app must execute as the sheet owner and allow access to anyone so invitees can submit without Google sign-in.
- Event title, theme, and artwork are public page content. Do not place private details or credentials in `config.js`.
- While a valid RSVP is sending and being confirmed, an animated full-screen modal blocks extra clicks and keyboard edits. It closes on success or failure, keeps existing answers intact, and respects reduced-motion preferences.
