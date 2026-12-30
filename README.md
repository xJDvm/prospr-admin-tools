# PROSPR Admin Tools

Password-protected Admin menu, monthly budget report and bulk deployment for PROSPR plan spreadsheets.

## How it fits together

| Folder | Apps Script project | Purpose |
| --- | --- | --- |
| `library/` | `ProsprAdmin` library | All the logic: access, report, sheet and email draft |
| `client/` | Bound to each client spreadsheet | A few functions that call the library |
| `deployer/` | Bound to the registry spreadsheet | Installs `client/` in a list of spreadsheets |

The PROSPR template already calls a central library (`ProsprScript`) from thin client files. This project follows the same pattern and does not modify that library.

## Design decisions

- **Access is checked in every action**, not only in the menu. The code is stored as a salted hash in the library's script properties. A session lasts 30 minutes and belongs to one user and one spreadsheet. Five failed attempts block access for 10 minutes.
- **The code is asked for in a standard prompt**, so it is visible while typing. A masked HTML dialog would run as the browser's default Google account, which fails for people with several accounts open.
- **The budget is read by its labels**, not by row numbers, so items can be added or removed. Text where a number is expected stops the report and names the cell.
- **A category is flagged** when it differs by at least 15% and $50. Both limits are in `library/Config.js`.
- **Drivers** are the items that moved in the same direction as their category and also reach both limits.
- **Emails are only drafts.** They are never sent by the script.
- **The deployer creates a separate project in each spreadsheet**, because Google has no way to list the scripts a spreadsheet already has. The project ID is saved in the registry, so running it again updates that project instead of creating another.

## Known limits

- The admin code prevents accidental use. It is not strong security: anyone who can edit a spreadsheet can also read its data and add their own scripts.
- `GmailApp` requires the broad Gmail permission, even though the script only creates drafts.
- Each user must authorize the script the first time they use it in a spreadsheet.
- Installing takes about 15 seconds per client, and Google stops a script after 6 minutes. Longer lists need several runs: the rest is marked as Pending and goes first next time.
- A category that stays within the limits is not flagged, even if its items cancel each other out.

## Setup

1. Turn on the Apps Script API at <https://script.google.com/home/usersettings>.
2. Push `library/` to a standalone Apps Script project and create a version.
3. In that project, add an `ADMIN_CODE` script property and run `saveAdminCode`. The plain code is deleted.
4. Share the library with view access with everyone who will use the menu.
5. Put the library's script ID and version in `deployer/Config.js`, and push `deployer/` to a project bound to the registry spreadsheet.
6. Link the deployer to a standard Google Cloud project, because the default one cannot call the Apps Script API:
   - In [Google Cloud](https://console.cloud.google.com), choose or create a project and enable the **Apps Script API**.
   - Configure its OAuth consent screen. In Google Workspace, choose **Internal**. Otherwise choose **External** and add the people who will deploy as test users; Google asks test users to authorize again from time to time.
   - In the deployer's **Project settings**, choose **Change project** and enter the project number. This cannot be undone for that script.
7. In that spreadsheet, choose **Deployment > Set up registry**, add the clients, and run **Preview** before **Deploy**.

To release a change: create a new library version, update `version` in `deployer/Config.js`, and deploy again.

## Tests

```bash
npm test
```

The rules, access control and deployer are tested in Node, without a Google account. All figures in the tests are invented.
