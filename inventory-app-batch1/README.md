# Inventory App

A mobile web app for weekly restaurant inventory, supplier orders and
previous reports.

Built with Next.js, TypeScript, Tailwind CSS, Supabase (database) and
Vercel (hosting). The code lives on GitHub.

## What the app does

- **Start Weekly Inventory** – first choose what you count:
  - **Main list** (once a week): every supplier except Omar.
  - **Omar** (3 times a week, before each Tue / Thu / Sun delivery): only the
    Omar products.
  They are counted and finished separately, and both can be open at the same
  time. An employee picks their name and counts category by category.
  Numbers save by themselves.
- **Finish** – locks the inventory for good and prepares one draft order per
  supplier.
- **Order Summary** – shows what to order from Omar, Restaurant Depot, Sysco,
  Costco, Company and Online. Reminders: Sysco needs at least 20 items
  (the sum of the To order quantities; a reminder only, it does not block);
  Omar's list goes to the Manager before 12:00 PM; Omar delivers on Tue, Thu
  and Sun. The app never sends anything by itself. Copy the list or print it.
- **Previous Reports** – search and filter old inventories, search one
  product over time, compare two weeks, save a report as PDF.
- **Admin Panel** (administrator code) – products, units, categories,
  suppliers' rules, employees and the history of changes.

Two access codes protect the app: one for employees, one for the
administrator. The administrator code also opens the employee screens.
An optional third code opens the test profile (section 4).

---

## 1. First-time setup

### 1.1 Upload the code to GitHub
Upload the contents of the project folder (the folders `db`, `public`, `src`,
`tools` and the loose files) to your GitHub repository with
**Add file → Upload files**, then **Commit changes**.
When you upload a zip's contents, drag the **inside** of the folder, not the
outer folder, so that `package.json` stays at the top level of the project.

### 1.2 Prepare the database (Supabase → SQL Editor)
Run these files **one at a time**, in this order. Open the file, copy all the
text, paste it into the SQL Editor and press **Run**.

| Order | File | What it does |
|---|---|---|
| 1 | `db/schema.sql` | Creates the tables. Run it only once. |
| 2 | `db/migrations/001_additions.sql` | History of changes, "one unfinished inventory at a time", correct dates. |
| 3 | `db/migrations/002_grants.sql` | Lets the app's server use the tables. |
| 4 | `db/seed.sql` | Loads the 31 categories and 197 products. First check `select count(*) from products;` shows `0`. |
| 5 | `db/add_employees_template.sql` | Add the real employee names first (edit the file), then run it. |
| 6 | `db/migrations/003_admin_delete_inventory.sql` | Lets the administrator delete a whole report (inventory with its orders). Needed for the "Delete this report" button. |
| 7 | `db/migrations/004_par_levels.sql` | Adds the par level to each product (set it in Admin → Products). Needed for the "worth a check" hints on orders. |
| 8 | `db/migrations/005_omar_count.sql` | Gives Omar its own count (3 times a week), separate from the weekly inventory. Run it **before** deploying the new app version. |
| 9 | `db/migrations/006_item_notes.sql` | Adds the note to each item of a count. Without it the inventory does not open. Does nothing if the note is already there. |
| 10 | `db/migrations/007_register_reports.sql` | Creates the table for the saved Money Calculator reports. Without it they cannot be saved. Does nothing if the table is already there. |
| 11 | `db/migrations/008_telegram_reminders.sql` | Telegram reminders: the settings and the automatic check every 5 minutes. Without it only the reminders do not work. |
| 12 | `db/migrations/009_reminder_text.sql` | Lets the administrator change the text of the Telegram reminders. Without it the standard text is sent. |
| 13 | `db/migrations/010_manager_message.sql` | Lets the manager get a private Telegram message when a list is finished. |

Check after step 4:

```sql
select (select count(*) from categories) as categories,
       (select count(*) from products) as products;
```

It should show `31` and `197`.

### 1.3 Make the two access codes
1. Double-click `tools/hash-code.html` on your computer (it works offline).
2. Type a code, press the button, and copy the long text that starts with
   `pbkdf2$sha256$`.
3. Do this twice: once for employees, once for the administrator.
4. Write the real codes down somewhere safe. Only the scrambled versions go
   to Vercel. Use long codes that are hard to guess.

### 1.4 Connect Vercel to Supabase
Vercel → your project → **Settings → Environment Variables**. Add exactly
these five names (capital letters, underscores):

| Name | Value |
|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL, like `https://abcdefgh.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → the `service_role` secret key |
| `SESSION_SECRET` | A long random text, at least 32 characters |
| `EMPLOYEE_ACCESS_CODE_HASH` | The scrambled employee code |
| `ADMIN_CODE_HASH` | The scrambled administrator code |

After adding or changing a variable, open **Deployments**, choose the
three dots on the latest deployment and press **Redeploy**.

### 1.5 Check that it works
Open `https://YOUR-SITE.vercel.app/api/setup-check`. It says which setting is
missing or wrong, without showing any secret. Then open the site and sign in.

---

## 2. Every week

**Before each Omar delivery (Tue, Thu, Sun):** Start Weekly Inventory →
**Omar** → choose your name → count the Omar products → Finish. Then open the Omar order in
Order Summary, tap the delivery day and send it to the Manager before
12:00 PM. ("Another delivery day" still works if one count should cover two
deliveries.)

**Once a week (all the other suppliers):**

1. Start Weekly Inventory → **Main list** → choose your name → count each category.
   On a phone, swipe an item from left to right to copy its In Stock number from
   the last finished report. **Undo** brings the old number back.
2. Review → Finish inventory.
3. Order Summary → open each supplier, check the numbers.
   - **Sysco:** needs 20 items. The best day to prepare the list is Friday.
4. Press **Mark as ready**, then **Copy list** and send it to the Manager or
   supplier. A ready order is locked.

Only one weekly inventory and one Omar count can be unfinished at a time. If someone started one by
mistake, the administrator can cancel it (with a reason) before finishing.
Finished inventories cannot be deleted.

## 3. Add the app to a phone

Open the site in Safari (iPhone) or Chrome (Android), then:
- iPhone: Share button → **Add to Home Screen**.
- Android: three dots → **Install app**.

The app needs the internet. The same instructions are inside the app
(home screen → "Add this app to your phone").

## 4. Administrator tasks

| Task | Where |
|---|---|
| Fill in or change units (case, lb, pcs …) | Admin → Products (type next to the product) |
| Add a product | Admin → Products → "Add a product" |
| Stop using a product | Admin → Products → Deactivate (products are never deleted) |
| Add or rename an employee | Admin → Employees |
| Change Sysco minimum, Omar delivery days, reminders | Admin → Suppliers |
| See who changed what | Admin → History of changes |
| Telegram reminders: group, days, times, repeat, text | Admin → Telegram reminders |
| Delete a report (for example a test inventory) | Previous Reports → "Delete this report" (administrator only; needs a reason; permanent) |

Changes to products, categories or units apply to the **next** inventories.
Finished inventories keep what they had, so old reports never change.

### Changing an access code
1. Make a new scrambled code with `tools/hash-code.html`.
2. In Vercel replace `EMPLOYEE_ACCESS_CODE_HASH` or `ADMIN_CODE_HASH`.
3. Redeploy. The old code stops working. Tell your team the new code.

### Test profile
A separate place to try anything: counts, orders, products, the Admin Panel.
It has its own copy of the data, so nothing there reaches the real counts,
orders, reports or products. A yellow **TEST PROFILE** line is on every screen.

Set it up once:
1. Supabase → SQL Editor: run `db/test_profile.sql`. It only reads the real data.
2. Supabase → Project Settings → Data API → **Exposed schemas**: add
   `inventory_test` and save. It stays private: only the app's server can use it.
3. Make a third code with `tools/hash-code.html`. It must differ from the other
   two. In Vercel add it as `TEST_ACCESS_CODE_HASH`, then Redeploy.

To enter, sign out and type the test code on the normal sign-in screen. It opens
both the employee and the administrator screens for 12 hours. To go back, sign
out and type your usual code.

Run `db/test_profile.sql` again to start from zero (it deletes everything made
in the test profile), and after every new migration, so the test profile gets
the same change.

### Telegram reminders
The bot writes to one shared group when an inventory is not finished on its day.
The Main list and Omar have their own days, time and repeat. No message comes
if the inventory was finished that day or the day before.

Set it up once:
1. Supabase → SQL Editor: run `db/migrations/008_telegram_reminders.sql`.
2. Vercel → Settings → Environment Variables: add `TELEGRAM_BOT_TOKEN` with the
   token from BotFather, then Redeploy. Never put the token in GitHub or a chat.
3. Add the bot to the Telegram group.
4. On the live site: Admin → Telegram reminders → **Find group** → **Connect** →
   **Send a test message**. Then switch the reminders on and press **Save**.

To change the text of the messages, run `db/migrations/009_reminder_text.sql`
once, then edit it on the same page (**Message text**). Names in braces, like
`{day}` or `{left}`, are filled in by the app.

To tell the manager when the Main list or Omar is finished, run
`db/migrations/010_manager_message.sql` once. The manager opens the bot in
Telegram and presses **Start** (a bot may not write first). Then on the same
page: **Find manager** → **Connect** → **Send a test message**.

The check runs in Supabase every 5 minutes, because Vercel's free plan allows
only one automatic run a day. The page shows the time of the last check.

To sign everyone out at once, change `SESSION_SECRET` and redeploy.

## 5. Safety rules

- Never put the `service_role` key, `SESSION_SECRET` or the real access codes
  in GitHub, in a chat or in a screenshot. If one was shared, replace it.
- If a real code or key was ever pasted into a chat, replace it now.
- Wrong codes are limited, per device: the 10th wrong try locks sign-in for
  5 minutes, the 20th for 15 minutes, and after that every further 10 wrong
  tries lock it for 15 minutes again. A correct sign-in resets the count, and
  wrong tries older than 24 hours are forgotten. The app tells the person how
  many minutes to wait.
- The database is private. Only the app's server can reach it.

## 6. Backups

Your inventory history lives only in Supabase. Look in Supabase → Database →
Backups to see what your plan includes. You can also export a table at any
time: Table Editor → choose a table → Export. Do this for
`inventory_sessions`, `inventory_session_items`, `supplier_orders` and
`supplier_order_items` once in a while.

Free Supabase projects can be paused after a long time without use. If the
app shows "The database could not be reached", open Supabase and press the
restore button if the project is paused.

Vercel's free Hobby plan is meant for non-commercial use. For a business,
check Vercel's current terms and consider a paid plan.

## 7. If something goes wrong

| What you see | What to do |
|---|---|
| "The app is not set up correctly yet" | Open `/api/setup-check` and fix what it lists. |
| `Missing environment variable: NAME` | Add `NAME` in Vercel and Redeploy. |
| `permission denied for table …` | Run `db/migrations/002_grants.sql`. |
| `Invalid supabaseUrl` | `SUPABASE_URL` must look like `https://abcdefgh.supabase.co`. |
| "That code is not correct" | Check that the code matches its scrambled version (`tools/hash-code.html` has a checker). Wait a few minutes if there were many wrong tries. |
| Build failed on Vercel: "Module not found" | A file did not upload. Compare the folders on GitHub with the project and upload the missing file. |
| Nothing changed after an upload | Check Vercel → Deployments for a red Error, and check that the new files are in the same folder as `package.json`. |
| Locked out by wrong tries and cannot wait | In Supabase → SQL Editor run `delete from auth_attempts;` (it only clears the list of sign-in tries). |
| No Telegram reminders | Admin → Telegram reminders shows what is wrong. Try **Send a test message**. |
| History of changes is empty | Run `db/migrations/001_additions.sql`. |

## 8. For developers

```
src/app            pages and server actions (Next.js App Router)
src/components     screens' building blocks
src/lib            data access, rules (order rules, comparing, ordering)
src/middleware.ts  first lock: redirects visitors without a valid sign-in
db/                schema, migrations, seed data
public/icons       app icons for the phone
tests/             automated tests (npm test)
tools/             offline helper to make access-code hashes
```

Notes:
- Server-only code uses the Supabase `service_role` key; row-level security
  is on with no public policies.
- Inventory sessions copy the catalog when they start (snapshot), and
  finished sessions and ready orders are locked by database triggers.
- Server actions return a result and the browser navigates itself
  (server-side `redirect()` in actions failed on Vercel).
- Run locally with `npm install`, a `.env.local` with the five variables,
  then `npm run dev`.

### Tests

`npm test` runs the tests once (`npm run test:watch` keeps them running).
No Supabase account or `.env.local` is needed.

- `tests/orderRules.test.ts` checks the order rules in `src/lib/orderRules.ts`:
  Sysco's 20-item minimum and "ready before Tuesday", Omar's Tue / Thu / Sun
  delivery days and the 12:00 PM cut-off, and the business time zone.
- `tests/lastCounts.test.ts` checks which number a swipe fills in: the newest
  report that has one for the item.
- `tests/registerReports.test.ts` checks the table of the Money Calculator reports:
  the server can save, read and delete them, the public keys cannot.
- `tests/reminders.test.ts` checks when a Telegram reminder is due, its text, how
  the group is found, and the call the database makes to the app.
- `tests/testProfile.test.ts` runs `db/test_profile.sql` and checks that work in
  the test profile leaves the real tables untouched.
- `tests/completeInventory.test.ts` loads the real `db/` files into an
  in-memory Postgres (PGlite) and finishes a count, to check the draft orders
  it creates: one per supplier, only lines with an order quantity, Omar with
  no day yet, Sysco drafted even under 20 items (the minimum is only a
  reminder, counted as the sum of the To order quantities), and the locks.
