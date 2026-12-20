# Putting Dawn Billing online (Milestone 7)

About 45 minutes the first time. You need: this computer, an email address for yourself, and your parents' two email addresses.

**Golden rules**
- Two things are **secret**: the database password and the **service role / secret key**. Keep them in a password manager. Never paste them into chat, WhatsApp, a document or Git.
- Two things are **public and safe to share**: the **Project URL** and the **anon / publishable key**. They only let someone *ask* to sign in; the database rules (PRD §9) refuse everyone who is not one of the two parents.
- Commands below are run in **PowerShell**, starting from the project folder `E:\Porygon\Dawn Billing Software`.

---

## A. Create the online database (Supabase)

1. Go to https://supabase.com and sign up (free plan) with **your** email.
2. Create a new project:
   - Name: `dawn-billing`
   - Region: **South Asia (Mumbai)** (closest to Coimbatore, fastest)
   - Database password: click *Generate*, then **save it in your password manager**.
3. Wait about two minutes for it to finish.
4. Open **Project Settings → API** (or **Connect**) and note:
   - **Project URL**, like `https://abcd1234.supabase.co`, *public*
   - **anon / publishable key**, *public*
   - **service_role / secret key**, *SECRET*
   - The **project ref**: the `abcd1234` part of the URL.

### A2. Lock down sign-in (Supabase dashboard)

**Authentication → Sign In / Providers**
- **Allow new users to sign up: OFF**  ← most important setting
- Email provider: on. "Confirm email": off.

**Authentication → Policies / Passwords** (wording may differ slightly)
- Minimum password length: **10**
- Password requirements: **letters and digits**

**Authentication → URL Configuration** (fill in after step C3, when you know the site address)
- Site URL: `https://<your-site>.pages.dev`
- Redirect URLs: add `https://<your-site>.pages.dev/reset-password`

## B. Put the database structure online

```powershell
npx supabase login
```
(A browser window opens: sign in to Supabase and approve.)

```powershell
npx supabase link --project-ref <project-ref>
```
(It asks for the **database password** from step A2. Type it into the terminal yourself.)

```powershell
npx supabase db push --remote
```
This creates every table, rule and function, all 8 migrations. It does **not** copy the sample data.

## C. Put the app online (Cloudflare Pages)

1. Go to https://dash.cloudflare.com/sign-up and create a free account.
2. Create the settings file `app\.env.production.local` with the two **public** values from step A4:
   ```
   VITE_SUPABASE_URL=https://abcd1234.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon / publishable key>
   ```
   This file is never committed (it is in `.gitignore`).
3. Log in to Cloudflare and deploy:
   ```powershell
   cd app
   ```
   ```powershell
   npx wrangler login
   ```
   ```powershell
   npm run deploy
   ```
   The first time, it asks to create the project `dawn-billing`: say yes, production branch `main`. It prints the address, e.g. `https://dawn-billing.pages.dev` (if that name is taken, Cloudflare adds letters; use what it prints).
4. Go back to step **A2 → URL Configuration** and enter that address.

The deploy command refuses to run if the settings file is missing or holds the secret key by mistake.

## D. Create your parents' logins

Only these two accounts can ever get in. Run once per parent (from the `app` folder), typing the **secret key** into your own terminal:

```powershell
$env:SUPABASE_URL="https://abcd1234.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="<secret key>"
node scripts/add-member.mjs amma@example.com "Amma"
node scripts/add-member.mjs appa@example.com "Appa"
```

Each prints a strong password **once**. Write it down and give it to that parent privately (not over WhatsApp groups). Then close the terminal so the secret key is forgotten.

## E. Check everything (read-only, changes nothing)

```powershell
npm run check:prod -- https://<your-site>.pages.dev
```

It confirms:
- sign-up is off
- signed-out visitors can read nothing
- the database is up to date
- every page opens
- the security headers are present
- the published app holds no secret key

Fix anything marked FAIL before your parents start.

## F. Set up the devices

On **each phone** (Chrome) and the **shop computer** (Chrome or Edge):
1. Open the site address and sign in with that parent's email and password.
2. Install it: phone, ⋮ → **Add to Home screen / Install app**; computer, the install icon in the address bar.

Then, once, in **Settings**:
- **Studio:** real name, address, phone, logo, **UPI ID** (scan the test QR with a UPI app to check the name), default bill language, terms, footer, WhatsApp messages
- **Items:** real counter items and prices; mark the most-sold as *Quick button*
- **Packages:** real wedding packages
- **Options:** check event types, payment methods, discounts

## G. Looking after it

| What | How often | How |
|---|---|---|
| **Backup** | Every week | Settings → Account → **Download backup**; keep the file in Google Drive. Restore (into an empty project) with `node scripts/restore-backup.mjs <file>`. |
| Forgotten password | When needed | `node scripts/reset-password.mjs <email>` (same `$env:` lines as step D). The app's "Forgot password?" email may not arrive: Supabase's free built-in email is very limited. |
| Lost phone | When needed | Settings → Account → **Sign out of all devices**, then reset that password. |
| Free plan pauses | If unused 7 days | Supabase pauses free projects after a week with no use. Daily use prevents it; if it happens, click **Restore** in the Supabase dashboard. |
| App updates | After each change | From `app`: `npm run deploy`. Phones pick up the new version on the next open. |
| Database changes | When new migrations exist | From the project folder: `npx supabase db push --remote`, **before** `npm run deploy`. |
