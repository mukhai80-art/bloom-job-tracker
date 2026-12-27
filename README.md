# Bloom

A job application tracker with a rolling seven-day goal, search, a table and a board, star ratings, checklists, a progress chart, job comparison, follow-up reminders and messages, an Interviews page with rounds, and a calendar.

## Enable hosting and sync

1. Open [GitHub Pages settings](https://github.com/mukhai80-art/bloom-job-tracker/settings/pages). Choose **Deploy from a branch**, **main**, **/docs** and save. The expected address is https://mukhai80-art.github.io/bloom-job-tracker/.
2. Open [Firestore Rules](https://console.firebase.google.com/project/pocket-money-tracker-a8d31/firestore/databases/-default-/rules) in the Firebase project used by Workspace Hub. Copy [this additional match block](bloom-rule.txt) inside the existing `match /databases/{database}/documents` block, alongside the workspace and pocket matches. Keep all existing rules. Review for overlapping permissive wildcard rules before publishing. [firestore.rules](firestore.rules) shows how it fits with the version from Workspace Hub. Preserve the Bloom block in future rules deployments from either project.
3. Confirm Google is enabled under [Authentication providers](https://console.firebase.google.com/project/pocket-money-tracker-a8d31/authentication/providers) and `mukhai80-art.github.io` is an [authorized domain](https://console.firebase.google.com/project/pocket-money-tracker-a8d31/authentication/settings).
4. Open Settings in Bloom and sign in with Google. Create a test entry, wait for **Synced with Firebase**, then open the site in another browser with the same account and verify the entry appears.

## Data and privacy

The tracker starts empty. Use Settings to edit your name and goal. Choosing an application opens its details to read, with a button to edit it. Change a status or set a follow-up straight from the table. Applications with the Interview status appear on the Interviews page, where you can keep the date, meeting link, company notes, links and files. Calendar events are in-app only.

- **Job details:** each application can hold a closing date, salary, location, office or remote, and the resume that was sent. Closing dates are in the calendar while the status is Saved or Applied. Changing Saved to Applied sets the date to today.
- **Contact person:** a name, email and phone per application. The Follow up window opens its message in email (Gmail on computers, the mail app on phones) or WhatsApp. Bloom sends nothing itself. Phone numbers without a country code are taken as Malaysian.
- **Rounds:** an interview can have several, each with its own date, people, preparation and notes on how it went. Records from before rounds existed count as the first round and are converted when one is edited or added.
- **No reply:** after 7 quiet days without a reminder, Bloom suggests following up. After two follow-ups, or 45 days, it suggests moving on, which sets the status to Done.
- **Stars:** one to five for how much a job is wanted. The table and the board can show favourites first.
- **Checklist:** steps per application, with ideas for each stage. Every change is saved at once.
- **Progress:** how many sent applications got an interview and an offer. A closed application remembers how far it got. Saved jobs and companies that came without an application are not counted.
- **Compare:** two or three jobs side by side, starting with the offers.
- **Bunny and meadow:** the bunny on the Overview reacts to offers, interviews, the goal and quiet weeks. Each sent application is a flower: white, pink after an interview, yellow after an offer.
- **Board:** applications in columns by status. Drag a card, or use its status menu on phones. The choice of table or board is kept per browser.

Signing in moves what was saved in that browser to the account: applications with their rounds and files and, for a new account, the name and goal. They leave the browser's own list only once Firestore has confirmed them. Sample applications stay behind, and so does another version of an application the account already has. After signing out the tracker is empty until the next sign-in.

To move from the original site, download a JSON backup from Settings there. On the new site, sign in, wait for sync, then choose Restore backup. Restoring replaces the current tracker. Keep exports private.

Bloom uses a named Firebase app and one versioned document at `bloom/{uid}` per Google account, separate from Workspace Hub. Rules restrict access to the matching Google UID and check revision increments. If edits conflict, download a backup and choose which copy to keep in Settings. The upload limit is 950,000 bytes. Attached files (up to 5 MB each) stay in the browser and, once signed in, are copied to `bloom/{uid}/files` in pieces. They are not part of the JSON backup. Local copies remain on this device after sign-out. Clearing browser data removes guest records and unsynced changes. GitHub Pages projects under the same host share a browser origin, so use a trusted browser profile.

## Development

Use Node 24. Run npm ci and npm run dev. With the server running on port 3000, run npm test. Set CHROME to the Chromium executable if it differs from /usr/bin/chromium. The sync and sign-in tests use the pretend Firebase in fake-cloud.mjs. Live sign-in needs the configuration above.

Run npm run build and copy dist/Bloom.html to docs/index.html after changes. Google sign-in and cloud sync load the Firebase SDK from Google's CDN.
