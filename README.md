# Bloom

A personal job application tracker with a rolling seven-day goal, search, status filters and a calendar for interviews and follow-ups.

## Start tracking

Open Settings to replace Mia and set a goal. Use Clear sample data at the bottom to remove examples. Editing an example turns it into a personal entry. Add a next step and calendar date to schedule an event. Calendar entries are in-app only. Saved jobs are excluded from submitted counts.

The app stores records locally in the current browser profile and origin. Anyone with access to that profile can read them. Clearing site data removes records. Settings offers a JSON export for safekeeping. There is no import or automatic sync. Local file storage varies by browser, so use the same hosted URL for ongoing tracking.

## GitHub Pages

The ready-to-host single file is in docs/index.html. Push this project to a new repository. Under Settings → Pages, choose Deploy from a branch, then main and /docs. Only the app and example records belong in the repository. Keep personal exports private.

## Development

Use Node 24. Run npm ci and npm run dev. With the server running on port 3000, run npm test. Set CHROME to the Chromium executable if it differs from /usr/bin/chromium.

Run npm run build and copy dist/Bloom.html to docs/index.html after changes.
