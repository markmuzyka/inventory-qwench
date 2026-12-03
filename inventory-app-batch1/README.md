# Inventory App

A mobile web app for weekly inventory, supplier orders and previous reports.

Built with Next.js, TypeScript, Tailwind CSS, Supabase and Vercel.

**Batch 1 (this upload) contains:** the project setup, the access-code
screen, the administrator sign-in, the home screen, and the database
additions. The inventory, orders, reports and admin screens arrive in the
next batches. Until then those buttons open a "coming soon" page.

---

## Step 1. Upload the files to GitHub

1. Unzip the file on your Mac. Open the folder that appears.
2. Some files start with a dot (for example `.gitignore`) and Finder hides
   them. Press **Cmd + Shift + .** (period) to show hidden files.
3. On your repository page in GitHub, click **Add file → Upload files**.
4. Select everything inside the folder and drag it into the browser window
   (the folders `db`, `src`, `tools` and the loose files).
5. Wait for the upload bar to finish, then click **Commit changes**.

If `.gitignore` does not upload, that is fine for now.

## Step 2. Prepare the database (Supabase)

Open Supabase → **SQL Editor**. Run these files **one at a time**, in this
order. For each one: open the file from the `db` folder, copy all of its
text, paste it into the SQL Editor and press **Run**.

1. `db/schema.sql` — **already done. Do not run it again.**
2. `db/seed.sql` — loads the categories and products.
   Before running, check that products is empty. Run:
   `select count(*) from products;` — it must say `0`.
3. `db/migrations/001_additions.sql` — small additions (audit log, one
   unfinished inventory at a time, correct dates).
4. `db/placeholder_employees.sql` — three temporary employee names.

After step 2, this should show `31` and `197`:

```sql
select (select count(*) from categories) as categories,
       (select count(*) from products) as products;
```

## Step 3. Make the two access codes

You need two codes: one for **employees** and a different one for
**administrators**.

1. Open the file `tools/hash-code.html` by double-clicking it on your Mac.
2. Type a code and press **Make the scrambled version**.
3. Copy the long text that appears (it starts with `pbkdf2$sha256$`).
4. Repeat for the second code.

Keep a note of each real code in a safe place. Only the scrambled versions
go into Vercel.

## Step 4. Connect Vercel to Supabase

In Vercel, open your project → **Settings → Environment Variables** and add
these five. Use **Production** (and Preview if you like).

| Name | Value |
|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → `service_role` key (a secret) |
| `SESSION_SECRET` | Any long random text, at least 32 characters |
| `EMPLOYEE_ACCESS_CODE_HASH` | The scrambled employee code from Step 3 |
| `ADMIN_CODE_HASH` | The scrambled administrator code from Step 3 |

**Never** put any of these in GitHub. The `service_role` key gives full
access to the database, so keep it only in Vercel.

## Step 5. Deploy

Vercel deploys by itself every time you commit to GitHub. After changing
environment variables, open **Deployments** and choose **Redeploy** on the
latest one.

If a deployment shows **Error**, open it, copy the red error text and send
it to Claude. It is usually a small fix.

## Step 6. Check that it works

1. Open your app link and enter the employee code. You should see the home
   screen.
2. Open `your-app-link/api/health` in the same browser. It should show
   `"ok":true` with `suppliers 6`, `categories 31`, `products 197` and
   `employees 3`.
3. Open `your-app-link/admin/login` and enter the administrator code. You
   should reach the Admin Panel page. (The Admin Panel button on the home
   screen only appears after you sign in as administrator.)

## Security in simple words

- Access codes are never stored. Only scrambled versions are.
- The browser never talks to the database directly. Only the app's server
  does, using the secret key kept in Vercel.
- Wrong guesses are limited: after 5 wrong codes from one device, the app
  waits 15 minutes.
- Administrator sign-in lasts 2 hours. Employee sign-in lasts 30 days.
- Everyone who has the shared code can choose any employee name.
