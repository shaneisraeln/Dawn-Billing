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
This creates every table, rule and function (all the migrations). It does **not** copy the sample data.

## C. Put the app online (Cloudflare Pages, published from GitHub)

The code lives at https://github.com/shaneisraeln/Dawn-Billing. Cloudflare builds and publishes it **automatically on every push to `main`**.

1. Go to https://dash.cloudflare.com/sign-up and create a free account.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**. (If it offers to create a *Worker*, look for the **Pages** tab or "Looking to deploy Pages? Get started".)
3. Connect your **GitHub** account, allow access to the **Dawn-Billing** repository, select it, then **Begin setup**.
4. Fill in the build settings exactly:

   | Setting | Value |
   |---|---|
   | Project name | `dawn-billing` (this becomes the web address) |
   | Production branch | `main` |
   | Framework preset | `None` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory (advanced) | `app` |

5. Under **Environment variables (advanced)**, add these three. The two Supabase values are the **public** ones from step A4:

   | Variable | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://abcd1234.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | the **anon / publishable** key |
   | `NODE_VERSION` | `22` |

6. **Save and Deploy.** After 1–2 minutes it shows the address, e.g. `https://dawn-billing.pages.dev`. If that name was taken, Cloudflare adds letters; use what it shows.
7. Go back to step **A2 → URL Configuration** and enter that address (Site URL, and the `/reset-password` redirect).

The build stops with a clear message if the Supabase settings are missing, wrong, or the secret key by mistake, so a broken site is never published.

**Updates later:** commit and `git push`; Cloudflare publishes the new version in a minute or two. If the push includes new files in `supabase/migrations`, run `npx supabase db push --remote` **first**.

*Alternative without GitHub:* create `app\.env.production.local` with the two public values, then from `app`: `npx wrangler login` and `npm run deploy`.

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
- **Studio:** real name, address, phone, logo, default bill language, terms, footer, WhatsApp/email messages
- **Items:** real counter items and prices; mark the most-sold as *Quick button*
- **Packages:** real wedding packages
- **Options:** check item categories and event types

## G. Looking after it

| What | How often | How |
|---|---|---|
| **Backup** | Every week | Settings → Account → **Download backup**; keep the file in Google Drive. Restore (into an empty project) with `node scripts/restore-backup.mjs <file>`. |
| Forgotten password | When needed | `node scripts/reset-password.mjs <email>` (same `$env:` lines as step D). The app's "Forgot password?" email may not arrive: Supabase's free built-in email is very limited. |
| Lost phone | When needed | Settings → Account → **Sign out of all devices**, then reset that password. |
| Free plan pauses | If unused 7 days | Supabase pauses free projects after a week with no use. Daily use prevents it; if it happens, click **Restore** in the Supabase dashboard. |
| App updates | After each change | `git push` to `main`; Cloudflare publishes it automatically. Phones pick up the new version on the next open. |
| Database changes | When new migrations exist | From the project folder: `npx supabase db push --remote`, **before** pushing the app. |
