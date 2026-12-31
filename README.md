# NIRAM Program RSVP

A single mobile-friendly RSVP page for the three yearly celebrations. The event title, theme, and optional banner are selected from one editable config; a Google Apps Script endpoint appends submissions to a Google Sheet. No separate guest form or database is used.

## Included questions

The RSVP follows the questions in the published NIRAM form: full name; attendance; count of family members over 12 (including the submitter); count of children aged 4–11; main food preference; and whether guests are coming. A “Yes” to guests expands guest-name and “Is the guest above 12 years old?” Yes/No choices inline. The 4–11 guest question was removed. The submitter’s full name is recorded as the inviter. The form supports multiple guests.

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
6. Verify the deployed `/exec` URL returns JSON containing `"version":"guest-details-tab-v5"`. If it shows an earlier version, in Apps Script choose **Deploy → Manage deployments → Edit → New version → Deploy**.
7. To move guest JSON already stored in older RSVP rows, select `migrateExistingGuestRows` in the Apps Script function dropdown and click **Run** once. Approve access if prompted. It copies valid guest records to `Guest Details`, clears old JSON cells after copying, and renames that column. New submissions also migrate legacy rows automatically. The old age 4–11 values are retained in the existing Guest Details tab under a legacy column, but are no longer collected for new RSVPs.

The Apps Script endpoint is public so invitees can submit without signing into Google. Keep the spreadsheet private; do not put credentials in the front-end. Re-deploy the Apps Script when changing the backend code. If you edit the questions, keep the matching field names and validations in the Apps Script in sync. Google account authorization and deployment must be completed by the spreadsheet owner while signed in; the deployed `/exec` URL is required to finish connecting the form.

## Publish with GitHub Pages

1. Create a GitHub repository and upload the project files to its root (including `index.html`, `styles.css`, `config.js`, and `app.js`).
2. In the repository, open **Settings → Pages**. Choose **Deploy from a branch**, select the `main` branch and `/ (root)`, then save.
3. Open the published Pages URL on a phone and test all paths: attending / not attending, bringing no guest, and adding one or more guests.

No build command or package installation is required. GitHub Pages serves these static files directly.

## Notes

- A submitted RSVP creates one row in `Program RSVPs`; each guest is stored as an individual row in `Guest Details`.
- The RSVP is saved in the current browser's local storage for 40 days, so the same person can return on the same device/browser to edit it. It is device-specific and cleared with browser site data. The stable response ID lets Apps Script v5 update the existing spreadsheet row and replace its guest rows instead of duplicating them. Replacing `google-apps-script/Code.gs` in Apps Script and deploying a new version is required to enable server-side updating and verified submission status.
- The browser keeps the current event RSVP in local storage for 40 days so the attendee can return on the same browser/device and edit it. The client uses a persistent response ID; once the Apps Script v5 is deployed, resubmitting updates the existing RSVP and replaces its guest rows instead of adding duplicate entries. Browser storage is device-specific; clearing site data or using another browser loses the saved copy.
- The form confirms a write by checking the deployed Apps Script status endpoint before showing success. Deploy `google-apps-script/Code.gs` as a new web app version and verify `"version":"guest-details-tab-v5"` before relying on editing/upserts. Keep the web app accessible to anyone, executing as the sheet owner.
- The web app uses a cross-origin, no-cors submission so invitees do not need Google sign-in. The browser cannot read the Apps Script response in this mode; after configuring the endpoint, verify the first test RSVP directly in the Sheet.
- Event title, theme, and artwork are public page content. Do not place private details or credentials in `config.js`.
