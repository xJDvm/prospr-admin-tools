# PROSPR Admin Tools

Password-protected Admin menu, monthly budget report (on demand or automatic) and bulk deployment for PROSPR plan spreadsheets.

## How it fits together

| Folder | Apps Script project | Purpose |
| --- | --- | --- |
| `library/` | `ProsprAdmin` library | All the logic: access, report, sheet and email draft |
| `client/` | Bound to each client spreadsheet | A few functions that call the library |
| `deployer/` | Bound to the registry spreadsheet | Installs `client/` in a list of spreadsheets and runs the automatic monthly reports |

The PROSPR template already calls a central library (`ProsprScript`) from thin client files. This project follows the same pattern and does not modify that library.

## Design decisions

- **Access is checked in every action**, not only in the menu. The code is stored as a salted hash in the library's script properties. A session lasts 30 minutes and belongs to one user and one spreadsheet. Five failed attempts block access for 10 minutes.
- **The code is asked for in a standard prompt**, so it is visible while typing. A masked HTML dialog would run as the browser's default Google account, which fails for people with several accounts open.
- **The budget is read by its labels**, not by row numbers, so items can be added or removed. Text where a number is expected stops the report and names the cell.
- **A category is flagged** when it differs by at least 15% and $50. Both limits are in `library/Config.js`.
- **Drivers** are the items that moved in the same direction as their category and also reach both limits.
- **Emails are only drafts.** They are never sent by the script.
- **The deployer creates a separate project in each spreadsheet**, because Google has no way to list the scripts a spreadsheet already has. The project ID is saved in the registry and in the spreadsheet itself, so running it again updates that project instead of creating another, even if the row was deleted and added again.

## Automatic monthly reports

Everything is controlled from the registry spreadsheet. Nothing extra is installed in the client's file.

1. One person chooses **Client tools > Set up**. The drafts will arrive in that person's Gmail.
2. Check **Monthly report** for each client that wants it and fill in **Client email** (optional). Uncheck it to stop. The checkbox appears when the client's name is written.

From day 3 of each month, at about 6:00, each checked client gets a report tab for the previous month and an email draft. An advisor reviews and sends it. **Last report** and **Report result** show what happened. Both are cleared at the start of each run and are only informative: the last finished month is stored separately, so clearing them never creates a second draft. **Run monthly reports now...** does the same for any month.

- **One daily check looks for missing reports**, instead of one trigger per client. It does nothing if no box is checked. An error or a list too long for one run is picked up again the next day, and no month is repeated.
- **The month selector is changed for a few seconds and then restored**, because "Monthly Budget" calculates one month at a time. Someone looking at that tab at that moment will see it change.
- **No draft is created** if the plan does not cover that year or the month has no transactions.
- The admin code is not asked for here. Access depends on who can edit the registry and the client spreadsheets.

The start day and the hour are in `deployer/Config.js`.

## Who needs access to what

| Person | Needs |
| --- | --- |
| Whoever sets up the registry or deploys | Edit access to the registry and to each client spreadsheet (being the owner is not required), and view access to the library |
| Whoever opens the Admin menu | Edit access to the spreadsheet and view access to the library. Without the library, the menu does not appear |

### Who should own what

For this evaluation, the library can be viewed by anyone with the link, so reviewers can use the menu without asking for access. It contains only the code in this repository: no `ProsprScript` code, client data or admin code.

In production, the library, the registry and the Google Cloud project should belong to a company account, and the library should be shared only with the advisors or the company domain. Whoever cannot view the library does not see the Admin menu.

| The spreadsheet belongs to | What changes |
| --- | --- |
| The company | The company controls the file and the script inside it. If the client only needs to look, give them view access |
| The client | The company needs edit access, and the client can remove it, change the script or delete it. Create the reports from the registry instead of the menu |

### The Google permission screen

The Admin menu asks for three permissions, declared in `client/appsscript.json`:

| Permission | Used for |
| --- | --- |
| `spreadsheets.currentonly` | Read the budget and write the report, only in the open spreadsheet |
| `script.container.ui` | Show the menu, the code prompt and messages |
| `mail.google.com` | Create the email draft. `GmailApp` has no narrower permission |

The registry also needs to open the client spreadsheets, call the Apps Script API, manage its own daily check and update script projects. See `deployer/appsscript.json`.

**Keep the menu in its own project.** Google adds up the permissions of every library in a project. Inside the PROSPR project, next to `ProsprScript`, the same menu asked for ten permissions, including all of Drive, Docs, Slides and Forms.

- It appears the first time each person uses the menu in each spreadsheet, and the first time they use the registry. **Check every box.** If one is missing, the script asks again before doing anything.
- It opens in a new window. If the browser blocks it, Google Sheets only shows a generic error that asks to reload: allow pop-ups for `docs.google.com` and try again.
- It may say that Google has not verified the app. This is normal for an internal script that has not gone through Google's review: choose **Advanced > Go to Prospr Admin Tools**. It should not appear when the spreadsheet belongs to a Google Workspace account and is used by people of the same company.
- It shows the **owner of the spreadsheet** as the developer, because a script inside a spreadsheet belongs to its owner. If the client owns the file, the client's email appears there.
- Anyone who can edit a spreadsheet can also change the script inside it, and that script runs with the permissions of whoever opens the menu, including Gmail. If clients can edit their file, prefer the reports from the registry: that code stays under the company's control.

### Trying the deployment

The [evaluation list](https://docs.google.com/spreadsheets/d/1a-Ms8ZnDoEhrnPCuBAl3xo6DaWIaje5dKgvEH4giLzI/edit) is already linked to a Google Cloud project, so nothing needs to be configured there.

1. Make a copy of each sample, which have no Admin menu: [sample 1](https://docs.google.com/spreadsheets/d/1IUuhbE_0AQY-5ytS14dVmQkrR3h4MGYLh9jEeVB3e2k/copy) and [sample 2](https://docs.google.com/spreadsheets/d/1DqiDHBN-QHPvdmG28ByS-GavzzxXI1uJi0OpbT-HiS0/copy).
2. Turn on the Apps Script API once at <https://script.google.com/home/usersettings>. Otherwise, **Deploy** fails with `Apps Script API error 403: User has not enabled the Apps Script API`. **Preview** does not detect it.
3. Add the name and the link of your copies to the list.
4. Choose **Client tools > Preview deployment**, accept the permissions and choose it again. Then choose **Deploy to clients**.
5. Reload your copies: they now have the Admin menu.

Use the list itself, not a copy: a copy goes back to the default Google Cloud project, which cannot call the Apps Script API.

**The list is open on purpose, only for this evaluation.** Anyone with the link can see it, edit it and change its script, which runs with the permissions of whoever uses it. Do not add real clients, prefer a test account, and compare the script with `deployer/` first. It will be deleted afterwards.

## Known limits

- The admin code prevents accidental use. It is not strong security: anyone who can edit a spreadsheet can also read its data and add their own scripts.
- `GmailApp` requires the broad Gmail permission, even though the script only creates drafts.
- The deployer cannot detect an Admin menu created by another project. The original PROSPR template has one in its `Code.gs`: remove it first, or the spreadsheet will show two.
- Copying a spreadsheet also copies its scripts, so deploying to a copy of a spreadsheet that has the menu adds a second one. Create new clients from a template without the Admin menu; otherwise the copy gets a second installation.
- With an **External** consent screen in testing, Google authorizations expire after 7 days, which stops the automatic reports. Use an **Internal** one (Google Workspace) in production.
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
   - Configure its OAuth consent screen. In Google Workspace, choose **Internal**. Otherwise choose **External** and add the people who will deploy as test users.
   - In the deployer's **Project settings**, choose **Change project** and enter the project number. This cannot be undone for that script.
7. In that spreadsheet, choose **Client tools > Set up**, add the clients, and run **Preview deployment** before **Deploy to clients**.

To release a change: create a new library version, update its version in `deployer/Config.js` and `deployer/appsscript.json`, and deploy again.

## Panel demo

`demo/` is an optional web panel, only to show how the registry could look: <https://admin-tools-demo.xjdvm.workers.dev>. The clients are invented and it does not connect to Google. It runs the real report and email code from `library/`, and simulates the deployments.

It can also load a client list from a CSV file (`name`, `link` and optional `details`) or from pasted links, and change the day of the automatic reports. The page is in English and Spanish (`?lang=es`); reports and emails stay in English because they come from the real code. Loading a list and changing the day are only in the demo: in the registry, the links are pasted into the sheet and the day is `firstDayOfMonth` in `deployer/Config.js`.

A real panel should be an Apps Script web app inside the registry project, limited to the company domain. A page outside Google would need its own access to the spreadsheets and Gmail.

`npm run demo:deploy` publishes it to Cloudflare.

## Tests

```bash
npm test
```

The rules, access control, deployer and report schedule are tested in Node, without a Google account. All figures in the tests are invented.
