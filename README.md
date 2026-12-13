# Family Santa

A family wish list that starts as a text. Anyone can open `/text`, pick their name, and tell Santa what they want. Parents use `/dashboard` to prep a store cart and approve it before anyone checks out.

No accounts and no API keys are required to run the demo. Wishes are stored in an embedded Postgres database (PGlite) at `.pglite/`, and a readable JSON snapshot is written to `data/store.json` after each change. On [Grok Build](https://cursor.com) hosting, the same schema uses Postgres so the list survives restarts.

## Run it locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Text Santa** is linked from the home page and lives at `/text`.
- **Parent dashboard** is at `/dashboard`.
- The sample family is Maya Chen, Leo Chen, Grandma Rose, and Uncle Sam, with eight wishes and two carts (one pending, one approved).
- **Reset demo** on the dashboard restores that sample family.

```bash
npm test
npm run lint
npm run build
```

## Text a wish

On a phone or in a browser, open `/text`, pick a name (or type a new one), and send something like:

> I really want the LEGO Star Wars Millennium Falcon, around $150, high priority!

Santa replies in the thread with the item, category, priority, price, and store. Ask `what's on my list?` to hear the list back. The quick-tap chips at the bottom of the thread are there for a live demo.

To add money to the holiday pot, text a line such as `Add $150 from Mrs. Claus via X Money`, `Fund $100 from Grandma Rose via Venmo for stocking stuffers`, or `+$75 Apple Cash from Uncle Sam`. The chip **Add $100 via X Money** does this in one tap. Santa confirms the amount, the source, and the new overall budget. The same texts work through the Twilio webhook. Sources are Venmo, X Money, Apple Cash, Bank Transfer, Zelle, and Other. A pledge stays pending until it is received.

The parser fills in `itemName`, `category`, `priority` (`High`, `Medium`, or `Low`), `estimatedPrice`, `store`, `productUrl`, and `notes`.

## Twilio WhatsApp or SMS

`POST /api/webhook/twilio` accepts a normal Twilio `application/x-www-form-urlencoded` body (`From`, `Body`, `ProfileName`, and optional `MessageSid`) and answers with TwiML:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<Response><Message>...</Message></Response>
```

It uses the same parser and database as the on-screen thread. `ProfileName` or the phone number is matched to a family member. A new sender is added with a $150 budget.

Try it from the **Test the Twilio webhook** panel on the dashboard, or with curl:

```bash
curl -s -X POST http://localhost:3000/api/webhook/twilio \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "From=+15555501999" \
  --data-urlencode "ProfileName=Aunt June" \
  --data-urlencode "Body=I really want a red telescope, around $80, high priority!"
```

### Connect the WhatsApp sandbox later

1. Create a Twilio account and open **Messaging → Try it out → Send a WhatsApp message**.
2. Join the sandbox from your phone with the `join` code Twilio shows.
3. Set the sandbox **When a message comes in** webhook to `https://<your-host>/api/webhook/twilio`, method **POST**.
4. Text a wish. No code changes.

To reject unsigned requests in production, set:

```bash
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_WEBHOOK_URL=https://<your-host>/api/webhook/twilio
```

`TWILIO_WEBHOOK_URL` must be the exact URL configured in Twilio, because that is the URL Twilio signs. Leave both unset for local tests. Repeated deliveries of the same `MessageSid` do not create a second wish.

## Parent dashboard

`/dashboard` shows:

- Total wishes, estimated cost, carts waiting for approval, approved/purchased total, and remaining family budget.
- A budget card per person, with a progress bar. The budget amount is editable.
- A wish table you can filter by person, status (`New`, `Researched`, `Cart Prepped`, `Approved`, `Purchased`), and priority. Price, store, product link, and status save inline.
- **Prep cart** for the wishes you select, or **Auto-group by store** for every open wish (or just the selection).
- **Approve cart**, **Request changes**, and **Mark purchased**. Approving or purchasing updates every item in the cart. Requesting changes sends them back to `Researched`.
- A live feed of recent texts.
- A link to `/funding`, the holiday pot.

## Budget funding

`/funding` shows the overall budget (each person’s spending plan plus money already received), funded and pending totals, and the unallocated extra. It also lists who gave what, and through which source. Seeded gifts come from Mrs. Claus and Mr. Claus, with one pending Venmo note from Grandma Rose. The approved sample cart is signed by Mrs. Claus.

## Google Sheets

`GET /api/sheets` returns the five tabs as JSON. Download them as CSV or TSV zip files from the dashboard, or one tab at a time:

```bash
curl -s "http://localhost:3000/api/sheets?format=csv" -o family-santa-csv.zip
curl -s "http://localhost:3000/api/sheets?format=tsv&tab=Wish%20List" -o wish-list.tsv
```

| Tab | Columns |
| --- | --- |
| Wishers | Wisher ID, Name, Group, Contact / Handle, Budget Limit, Notes |
| Wish List | Wish ID, Timestamp, Wisher, Raw Text, Item Name, Category, Priority, Product URL, Store, Est. Price, Status, Cart ID, Notes |
| Prepped Carts | Cart ID, Store, Wish IDs, Wishers, Items Summary, Est. Total, Cart URL, Approval Status, Approved By, Approved At |
| Budget Summary | Wisher ID, Name, Group, Budget Limit, Wish Count, Estimated Total, Approved Total, Purchased Total, Pending Cart Total, Remaining Budget |
| Budget Funding | Funding ID, Timestamp, Contributor, Amount, Source, Status, Note, Raw Text, Wisher ID |

### Service account

1. In Google Cloud, enable the Google Sheets API and create a service account.
2. Create a spreadsheet and share it with the service account email as an **Editor**.
3. Copy the spreadsheet id from the URL (`/spreadsheets/d/<id>/edit`).
4. Set the environment variables and click **Sync sheets**:

```bash
GOOGLE_SHEET_ID=the_spreadsheet_id
GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account","client_email":"...","private_key":"..."}'
```

Keep the JSON on one line. The private key's `\n` escapes are fine inside the JSON string.

### Apps Script webhook

If you would rather not use a service account, deploy this as a web app (**Execute as me**, **Anyone with the link**) and set `GOOGLE_APPS_SCRIPT_URL` to the `/exec` URL. Optional: set `GOOGLE_SHEET_ID`, or store it as a script property named `SHEET_ID`.

```javascript
function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  const id = body.spreadsheetId || PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  const ss = SpreadsheetApp.openById(id);
  Object.keys(body.tabs).forEach((name) => {
    let sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    sheet.clearContents();
    const rows = body.tabs[name];
    if (rows && rows.length) {
      sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    }
  });
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

If both a service account and an Apps Script URL are set, the service account is used.

## 1Password

The demo runs with no 1Password account. The credential, when you add one, is the environment variable `OP_SERVICE_ACCOUNT_TOKEN` in the environment this program runs under. Create a vault named `santas-helper`, then a service account that can read it.

That vault is only for **fake store logins and fake payment instruments** during the hackathon. Do not put real store passwords, real card numbers, or real bank details in it.

Install the [1Password CLI](https://developer.1password.com/docs/cli/get-started/) and sign in once as yourself (`op signin`) before the commands below. The service-account token is shown only once. It starts with `ops_`. Do not commit it.

### Create the vault

In the 1Password web app:

1. Sign in at [1Password.com](https://my.1password.com).
2. Open the vault menu and choose **New Vault**.
3. Name it `santas-helper` and save it.

Or, after `op signin`:

```bash
op vault create santas-helper
```

### Create the service account

In the 1Password web app:

1. In the sidebar, open **Developer**.
2. Open **Service Accounts** and create one named `santas-helper-app`.
3. Give it access to the `santas-helper` vault with the **Read Items** permission.
4. Copy the token from the confirmation screen. 1Password does not show it again.

Or with the CLI:

```bash
op service-account create "santas-helper-app" --vault santas-helper:read_items
```

Copy the token from that command’s output.

### Put the token in this app’s environment

`op` authenticates as the service account when `OP_SERVICE_ACCOUNT_TOKEN` is set. This program reads that same name from its environment and only reports whether it is set. It never prints the token and never sends it to the browser. The parent dashboard then shows that the `santas-helper` vault is available for fake store logins and payment instruments.

In the project directory, add the token to `.env.local`. That file is gitignored. Next.js loads it into the server process for `npm run dev` and `npm start`:

```bash
OP_SERVICE_ACCOUNT_TOKEN=ops_your_token_here
```

A terminal session does not load `.env.local` for the `op` CLI on its own. Export the variable in the shell you use to run the app, then start the server there:

```bash
export OP_SERVICE_ACCOUNT_TOKEN='ops_your_token_here'
npm run dev
```

To load every variable in `.env.local` into that shell:

```bash
set -a
source .env.local
set +a
npm run dev
```

On Vercel, or any other host, add `OP_SERVICE_ACCOUNT_TOKEN` as an environment variable for the deployment. Do not paste the token into the repository.

## Deploy on Vercel

1. Push this project to GitHub and import it in Vercel. Framework preset: **Next.js**. The build command is already `next build && node scripts/migrate.mjs`.
2. Add the Google, Twilio, and `OP_SERVICE_ACCOUNT_TOKEN` environment variables above if you want them. The demo runs without them.
3. Vercel’s filesystem is ephemeral. This app keeps the local database in `/tmp` there, so a warm instance remembers new wishes and a cold start shows the sample family again. For a list that sticks, turn on Google Sheets sync, or host it where `DATABASE_URL` is set (Grok Build does this from `cursor-app.json`).

## Data

Statuses are `New`, `Researched`, `Cart Prepped`, `Approved`, and `Purchased`. Priorities are `High`, `Medium`, and `Low`.

Approved and purchased wishes count against a person’s budget. Carts that are only prepped do not, until a parent approves them.

Delete `.pglite/` and restart to reseed. Only one dev server should use that folder at a time.
