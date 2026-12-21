# Dawn Billing: Product Requirements Document

> **This file is the single source of truth for the project.**
> Read it before starting any work. Update it whenever a decision is made, a scope changes, or a milestone moves.
> Sections 12 (Decisions log), 13 (Open questions) and 14 (Progress) must always be current.

| | |
|---|---|
| Product | Dawn Billing (working name, after the project folder) |
| For | The family photography studio, used by the owner's parents |
| Status | Planning, nothing built yet |
| Version of this doc | 2.2 (2026-12-21): owner's signature, E&OE and jurisdiction on bills; one-click email drafts |
| Reference product | [PRO BILLING](https://bill.proproduct.in/), a SaaS for photo studios we studied for ideas. We are **not** copying its look, branding or code. |

---

## 1. Why we are building this

The studio bills on paper today. Two problems cost money and time:

1. **Missed payments.** Wedding customers pay an advance, then parts, and balances get forgotten. There is no single place that says who still owes what.
2. **Slow quotations.** Every wedding quote is written from scratch, by hand, and is hard to send to the customer.

The software must fix those two problems first. Everything else comes after.

## 2. Who uses it

| User | Notes |
|---|---|
| The two parents (owners) | The main users. Not technical. Comfortable with WhatsApp and UPI on a phone. Use Tamil and English. |
| Studio login (shared) | One extra login on the studio's own email, e.g. for the shop computer. Same access as the parents. Added 2026-12-21. |

No staff accounts, no customer logins. Customers only see read-only share links (quotation or bill).

### Design principles (apply to every screen)

1. **Minimal learning curve.** If a parent needs to be taught a screen twice, the screen is wrong.
2. **Looks like normal billing software.** A familiar, conventional business layout, nothing flashy or experimental:
   - Left sidebar menu on the computer (Dashboard, Bills, Quotations, Customers, Dues, Events, Settings); bottom bar on the phone.
   - Dashboard with summary cards (today's collection, total to collect, upcoming events) and recent bills/quotations.
   - Lists shown as tables with search, filters and status badges (Paid / Part paid / Unpaid, Draft / Sent / Accepted).
   - Bill and quotation forms laid out like an invoice: customer at the top, item table in the middle, totals on the right.
   - Neutral colours (white/light grey background, one accent colour), standard system font plus Noto Sans Tamil, clear primary buttons.
   - Readable sizes: 16px body text, larger for amounts; buttons and rows comfortably tappable on a phone (about 44px).
3. **No hidden menus.** Everything important is reachable from the home screen in one tap.
4. **Few required fields.** Ask only for what is needed. Sensible defaults (today's date, Cash, quantity 1).
5. **Bilingual.** Every label available in Tamil and English. Language toggle always visible. Printed documents can be in either language, chosen per document.
6. **Forgiving.** Everything can be edited or cancelled. Nothing is deleted without a clear "Are you sure?", and payments are cancelled rather than deleted, so history stays.
7. **Money is never wrong.** Totals and balances are always calculated, never typed by hand.

## 3. What the studio sells

| Type | Examples | How it is sold |
|---|---|---|
| **Counter sales** | Passport photos (various counts), photo frames (4×4, 12×10, 12×18 …) | Walk-in, paid immediately, usually cash or UPI. Customer name often unknown. |
| **Weddings and events** | Engagement, wedding, reception: photo, video, album | Quotation → customer agrees → advance → part payments → final payment. Spans weeks or months. |

## 4. Scope

> **Scope change 2026-12-20 (owner, after the first demo).** The studio needs to **make bills and share them**, nothing more:
> - **Removed:** discounts, all payment recording (advances, part payments, Paid/Unpaid status, UPI QR), and the Money to collect screen with its reminders.
> - **Added:** a free-text **description** on each bill explaining what it covers; sharing by **email** as well as WhatsApp (customer email stored); printing on **A5**.
> - Quotations stay; "Customer agreed" now simply **converts the quotation into a bill** (no advance).
> - The payment and discount tables/functions stay in the database unused (no data loss, easy to bring back), but nothing in the app shows them. Sections 5.4 and 5.5 below are kept for history only.


### In scope for version 1 (MVP)
- Sign in (the two parents, one shared studio)
- Home screen with the four main actions and money summary
- Customers (created on the fly, never a separate chore)
- Item catalogue (counter items) and package catalogue (wedding packages)
- Counter bill (quick-tap)
- Quotation with events, packages, extra items and discount
- Share quotation and bill as a link and PDF over WhatsApp, in Tamil or English
- Convert quotation → booking (a bill)
- Payments: advance, part and final, each by cash, UPI or bank transfer
- Money to collect (dues) with WhatsApp reminders
- Upcoming events list
- Printable bill and quotation with logo and UPI QR code
- Settings: studio details, logo, UPI ID, default terms, language
- Installable on phone and computer, synced online

### Later (version 2+, only after v1 is in daily use)
- Calendar month view
- Delivery tracker (shoot → editing → album → print → delivered)
- Expenses and monthly profit report
- Excel/CSV export and import
- Stock count for frames
- Birthday and anniversary wishes
- Event reminders to customers the day before
- Option A/B/C quotations (Silver / Gold / Platinum side by side)

### Out of scope (not planned)
- Multiple studios, subscriptions, payment for the software
- Staff accounts and permissions
- Online payment gateway (UPI QR is enough; payment is recorded by hand)
- Automatic WhatsApp sending (we use "tap to open WhatsApp with a ready message"; the parent presses Send)
- GST invoicing, **unless** the studio is GST-registered (see Open questions)

## 5. Key user flows

### 5.1 New bill (target: under 30 seconds). *Since v2.0: no payment step. Tap items, optional customer (name, phone, email) and description, **Save bill**, then Print / WhatsApp / Email.*

*Original v1 flow:*
1. Home → **New Bill**.
2. Grid of quick-tap items with price. Tap to add; tap again to add one more; a "−" to reduce.
3. Optional: customer name or phone (one field; matches existing customers as you type).
4. Total shown large. Tap **Paid by Cash** or **Paid by UPI** (shows the studio UPI QR for the exact amount on screen for the customer to scan).
5. Saved. Options: **Print**, **Send on WhatsApp**, **New bill**.
- If the customer will pay later, tap **Pay later**; the bill appears in Money to collect.

### 5.2 Wedding quotation (target: about a minute)
1. Home → **New Quotation**.
2. Customer: name + phone (required for quotations, for WhatsApp).
3. Events: add one or more (name, e.g. Engagement / Wedding / Reception, date, optional time and venue). Quick buttons for the common event names.
4. Pick a saved **package** → it is added as one line (package name and price) with its inclusions listed underneath. Add extra items or custom lines. Edit any line's text, inclusions, price or quantity.
5. Optional discount (amount or %). Total calculated.
6. Terms prefilled from Settings (editable). Valid until date (default +15 days).
7. **Save** → **Send on WhatsApp** (Tamil or English message with private link) or **Print**.
- Status: Draft → Sent → Accepted / Declined / Expired.

### 5.3 Customer agrees → Booking. *Since v2.0: **Convert to bill**, with no advance; the bill gets a description listing the events.*
1. Open the quotation → **Customer agreed**.
2. Enter the advance (amount + cash/UPI/bank). Can be zero.
3. A **booking bill** is created (number B-xxxx) with the same lines, events and total. The quotation becomes Accepted and is locked.
4. Events show in Upcoming events.

### 5.4 Taking a payment. *Removed in v2.0.*
1. From the bill, Money to collect, or customer → **Add payment**.
2. Amount (default = balance), method (Cash / UPI / Bank), date (default today), optional note.
3. Balance updates. Bill status: **Unpaid → Part paid → Paid**.
4. Option to send a receipt on WhatsApp.

### 5.5 Money to collect. *Removed in v2.0.*
- List of every bill with balance > 0, **oldest first**.
- Each row: customer, bill number, total, paid, **balance**, age in days, last reminder date.
- Red highlight when older than 30 days or past the event date.
- **WhatsApp reminder** button opens WhatsApp with a polite ready message (Tamil or English) containing the balance and the bill link (link page shows the UPI QR).
- Total to collect shown at the top.

## 6. Screens

| # | Screen | Purpose |
|---|---|---|
| S1 | Sign in | Email + password, remembered on the device |
| S2 | **Home** | 4 big buttons: New Bill · New Quotation · Money to collect · Upcoming events. Under them: today's collections, total to collect, next 3 events, recent bills/quotations |
| S3 | New / edit counter bill | Flow 5.1 |
| S4 | New / edit quotation | Flow 5.2 |
| S5 | Quotation detail | Status, share, print, **Customer agreed**, edit, decline |
| S6 | Bill detail | Lines, payments list, balance, add payment, share, print |
| S7 | Money to collect | Flow 5.5 |
| S8 | Upcoming events | Events from bookings, next 30 days first, then later |
| S9 | Customers | Search by name/phone; customer page shows their quotations, bills, balance |
| S10 | Lists | All bills, all quotations; search and filter by status/date |
| S11 | Settings | Studio details, logo, UPI ID, items, packages, terms, number prefixes, language |
| P1 | Public quotation page | Read-only, via private link, printable/save as PDF |
| P2 | Public bill page | Read-only, via private link, shows UPI QR for the balance |

Navigation: a standard left sidebar on the computer, a bottom bar on the phone (Home · Bills · Quotations · Dues · More, where More opens Upcoming events, Customers and Settings). The Home quick-action buttons (New Bill, New Quotation, Money to collect, Upcoming events) are the main path.

## 7. Printed / shared documents

*Since v2.0:* printed on **A5 portrait**; a bill shows studio, number, date, customer (name, phone, email), **description**, items, total. *Since v2.2:* ends with "For <studio>", the **owner's signature** and "Authorised Signatory" (right), the thank-you note, then **E&OE** (bottom left) and **Subject to <city> Jurisdiction** (bottom middle; city in Settings, default Coimbatore). No discount, paid, balance or UPI QR. Shared as a private link by **WhatsApp** or **email** (opens the phone's or computer's mail app with subject, message and link; the parent presses Send).


Both bill and quotation:
- Studio logo, name, address, phone
- Document title (BILL / QUOTATION, or Tamil), number, date
- Customer name and phone
- For weddings: list of events with dates and venues
- Lines: item, qty, rate, amount
- Subtotal, discount, **Total**, Paid, **Balance due**
- **UPI QR** for the balance (bill) or advance/total (quotation), plus the UPI ID in text
- Terms (quotation), thank-you note (footer)
- Prints well on A4 and A5. Thermal receipt layout is **TBD** (see Open questions)
- Tamil text must print correctly (use a Tamil-capable web font, e.g. Noto Sans Tamil)

UPI QR content: `upi://pay?pa=<UPI_ID>&pn=<STUDIO_NAME>&am=<AMOUNT>&cu=INR&tn=<BILL_NO>`

WhatsApp: `https://wa.me/91<phone>?text=<url-encoded message>`. Message templates are stored in Settings in both languages.

## 8. Data model

All money is stored as **integer paise** (₹1 = 100). All dates/times in **Asia/Kolkata**. Every table has `id uuid`, `created_at`, `updated_at`.

| Table | Key fields |
|---|---|
| `studio_settings` | single row: name, address, phone, logo_url, upi_id, default_language (`ta`/`en`), quotation_terms_en/ta, footer_note_en/ta, whatsapp templates (en/ta), quotation_valid_days |
| `customers` | name, phone (unique when present), address, notes |
| `item_categories` | name_en, name_ta, sort_order, active (editable list) |
| `items` | name_en, name_ta, category_id, price, unit, description, kind (`counter`/`wedding`), quick_tap (bool), sort_order, active |
| `packages` | name_en, name_ta, description_en/ta, price, sort_order, active. Price may be below the lines total (a built-in package discount). Saved with its lines in one transaction via `save_package()` |
| `package_lines` | package_id, description_en/ta, qty, rate, sort_order |
| `quotations` | number (Q-0001), customer_id, date, valid_until, status (`draft`/`sent`/`accepted`/`declined`/`expired`), discount, language, terms, notes, share_token, bill_id (set when accepted) |
| `bills` | number (B-0001), kind (`counter`/`booking`), customer_id (nullable for counter), quotation_id (nullable), date, discount, discount_label, language, notes, share_token, cancelled (bool), cancelled_at, cancel_reason |
| `doc_lines` | quotation_id **or** bill_id, item_id, package_id, description, details (multi-line inclusions, printed under the description), qty, rate, discount (per line, paise), sort_order (amount = qty × rate − discount, computed) |
| `events` | quotation_id and/or bill_id, name, date, start_time, end_time, venue, notes |
| `payments` | bill_id, date, amount, method (code from `payment_methods`), note, cancelled (bool), cancelled_at, cancel_reason. Added only through `add_payment()` / `accept_quotation()` / `create_counter_bill()`, which never allow more than the balance or a future date |
| `payment_methods` | code (stable, stored on payments), name_en, name_ta, shows_upi_qr, sort_order, active. Seeded: cash, upi, bank. Hidden, never deleted |
| `event_types` | name_en, name_ta, sort_order, active. Quick buttons when adding events. Seeded: Engagement, Wedding, Reception, Pre-wedding shoot, Baby shower, Birthday |
| `discount_presets` | name_en, name_ta, kind (`percent` in basis points / `amount` in paise), value, applies_to (`any`/`counter`/`wedding`), sort_order, active. When used, the resulting amount and its label (`discount_label`) are copied onto the bill or quotation, so editing a preset never changes old documents |
| `reminders` | bill_id, sent_at, language |
| `counters` | name (`quotation`/`bill`), next_value (numbers are given out in a database transaction, never reused) |

Derived (views or computed in queries, never stored by hand): subtotal, total, paid, balance, bill status (`unpaid`/`part_paid`/`paid`), age in days.

**Customizable by design.** Every list the parents choose from (item categories, items, packages, event types, payment methods, discounts) is a table edited from Settings, never hard-coded. Each has `name_en`, `name_ta`, `sort_order`, `active`. Things are hidden (`active = false`) rather than deleted when old documents may refer to them. Documents copy names and prices at the time they are made, so later edits never change old bills. To add a new kind of list: create a table with those four columns, apply the members-only policy, and add one `OptionList` config in `app/src/pages/settings/OptionsSettings.tsx`.

**Files:** the studio logo lives in the public Storage bucket `branding` (images only, 2 MB max; anyone can view, only members can upload or delete).

## 9. Technical design

| Part | Choice | Why |
|---|---|---|
| App | **React + TypeScript + Vite**, installable PWA (`vite-plugin-pwa`) | One codebase for phone and computer; installs like an app |
| Styling | Tailwind CSS | Fast to build large, clear UI |
| Database, sign-in, files | **Supabase** (Postgres, Auth, Storage), free tier | Online sync between devices, row-level security. Free tier may not include downloadable backups, so we plan our own (see Q10) |
| Hosting | **Cloudflare Pages**, free tier (Netlify as fallback) | Free tier allows business use; simple deploys from Git |
| Language | Simple JSON dictionaries `en.json` / `ta.json`, one `t()` helper | No heavy i18n library needed |
| QR codes | `qrcode` npm package | Generates UPI QR in the browser |
| Printing / PDF | Print-specific CSS, browser "Print / Save as PDF" | No server-side PDF needed |
| Public links | Postgres function (`security definer`) that returns one quotation/bill by `share_token` | Customers see only that document, nothing else |

### Authentication and access control
The app holds customer names, phone numbers and money records. **Nobody except the two parents may get in.**

**Who can sign in**
- Only the accounts the owner creates with `add-member.mjs`: one per parent plus one shared **studio** login (since 2026-12-21). No other accounts exist.
- **Public sign-up is disabled** in Supabase. The sign-in screen has no "Create account" link.
- An allowlist table `studio_members` (user_id, name, role = `owner`) lists the two parents. Being signed in is not enough: every database rule also checks the user is in `studio_members`. This protects the data even if sign-up were turned on by mistake.

**Signing in**
- Email + password (Supabase Auth). Minimum 10 characters for passwords.
- "Forgot password" sends a reset link to the parent's email.
- Supabase's built-in rate limits stop repeated password guessing; after 5 failed attempts the screen asks the user to wait before trying again.
- Optional later: two-step sign-in (authenticator app, Supabase MFA).

**Staying signed in**
- On their own phone and shop computer the parents stay signed in, so they don't type a password every day.
- **Sign out** button in Settings, plus **Sign out of all devices** (for a lost phone).
- If the session expires or is revoked, the app goes straight to the sign-in screen and unsaved work is kept on screen until they sign in again.

**What is protected**
- Every app page requires sign-in. Visiting any page while signed out goes to the sign-in screen.
- Row-level security on every table: read and write only for users in `studio_members`.
- The only things reachable without signing in are the customer share pages (P1, P2), and only through the share-token function, which returns that one document and nothing else. Tokens are long and random (≥ 22 chars) and can be regenerated from the document to kill an old link.
- Every record stores `created_by` (which parent made it).

**Keys and secrets**
- Only the public `anon` key goes in the app. The service-role key is never in the app or in Git.
- `.env` files are never committed.

**Acceptance tests (part of M0)**
- Opening any app URL while signed out shows the sign-in screen.
- A wrong password is refused; repeated wrong passwords are slowed down.
- A user who is signed in but not in `studio_members` sees no data and cannot write any.
- A share link shows only its own document; changing the token shows nothing.
- "Sign out of all devices" signs out the other device.

### Offline
- v1 needs internet to save. It shows a clear "No internet, not saved" message rather than failing silently.
- Offline queueing is a possible later improvement.

### Project layout (planned)
```
/PRD.md              this document
/CLAUDE.md           instructions for Claude sessions
/app                 the React app
/supabase            SQL migrations, seed data
```

## 10. Milestones

Each milestone ends with something the parents can try. Acceptance criteria must pass before the next starts.

| # | Milestone | Done when |
|---|---|---|
| M0 | Project setup + authentication | App runs locally; Supabase schema created by migration; sign-in and all authentication acceptance tests in §9 pass; Tamil/English toggle works |
| M1 | Settings + catalogue | Studio details, logo, UPI ID, items and packages can be added and edited |
| M2 | Counter bill | A passport photo bill can be made, paid by cash or UPI and printed in under 30 seconds |
| M3 | Quotations | A wedding quotation with 3 events and a package is made in about a minute and sent on WhatsApp; customer link opens on a phone |
| M4 | Bookings + payments | Accepting a quotation creates a booking; advance and part payments update the balance correctly |
| M5 | Money to collect + reminders | All unpaid bills listed oldest first; WhatsApp reminder opens with correct message, balance and link |
| M6 | Home + upcoming events | Home shows the summary and next events; everything reachable in one tap |
| M7 | Go live | Deployed online; installed on the parents' phone and shop computer; parents' accounts created; sign-up disabled; real items and packages entered |
| M8 | Two weeks of real use | Collect feedback from the parents, fix what confuses them, then pick v2 features |

## 11. Success measures
- A counter bill takes under 30 seconds.
- A wedding quotation takes about a minute and reaches the customer on WhatsApp.
- No paper bill book needed after M8.
- Every rupee owed is visible in Money to collect; no balance is forgotten.
- The parents can use it without asking for help after the first week.

## 12. Decisions log

| Date | Decision | Reason |
|---|---|---|
| 2026-12-19 | Build our own instead of using PRO BILLING | Tailored to the family studio; no subscription |
| 2026-12-19 | Only the two parents use it; no staff accounts | Stated by owner |
| 2026-12-19 | Tamil and English throughout, including prints | Stated by owner |
| 2026-12-19 | Payments: cash, UPI, bank; advances and part payments | Stated by owner |
| 2026-12-19 | Runs on phone **and** shop computer, synced online | Stated by owner |
| 2026-12-19 | Stack: React + TS + Vite PWA, Supabase, Cloudflare Pages | Free, one codebase for both devices, online sync |
| 2026-12-19 | All option lists are editable tables (categories, event types, payment methods, discount presets); line-level and document-level discounts both supported | Owner: "if in the future we need to add discounts or add more options we should be able to do so" |
| 2026-12-19 | Sample studio data lives in `supabase/seed.sql` (local only) until real details arrive | Lets M1–M6 be built and tested now |
| 2026-12-19 | Counter bills: Pay later requires a customer name or phone; part payment allowed at the counter; UPI is recorded only after the parent taps "Payment received" | So every unpaid rupee has someone to collect from, and UPI is never marked paid before the money arrives |
| 2026-12-19 | Customers are matched by phone (stored as 10 digits); a name-only customer is always new | Phone is the reliable identity; names repeat |
| 2026-12-19 | Bills are printed in the bill's own language (chosen per bill, default from Settings), independent of the screen language | A parent may work in Tamil but give an English bill, or the reverse |
| 2026-12-19 | A package goes on a quotation as one line (package price) with its inclusions listed under it, not as separate priced lines | Matches how studios quote; keeps the customer's view simple and the package price intact |
| 2026-12-19 | Quotations carry no UPI QR; payment QR appears on the booking bill after the customer agrees | No money should be taken against an unconfirmed quotation |
| 2026-12-19 | Sending a quotation on WhatsApp marks a draft as Sent; Declined locks it (Reopen to undo); Expired is computed from the valid-until date, never stored | Status stays true without extra taps |
| 2026-12-19 | Payments can never exceed the balance or be dated in the future; mistakes are fixed by cancelling the payment (kept in history), not editing or deleting it | Money records stay trustworthy and auditable |
| 2026-12-19 | A bill can be cancelled only after its payments are cancelled; cancelling a booking reopens its quotation (status Sent) | No money is silently lost; an accidental "Customer agreed" can be undone |
| 2026-12-19 | Overdue = more than 30 days since the bill date, or a booking whose last event date has passed | The two moments a missed payment is most likely |
| 2026-12-19 | A reminder is logged when the parent taps "WhatsApp reminder" (the app cannot see whether it was actually sent) | Good enough to show "last reminded" without WhatsApp Business API |
| 2026-12-19 | Upcoming events also shows dates from open (draft/sent, not expired) quotations, marked "Not confirmed" | Avoids double-booking a date while a customer is still deciding |
| 2026-12-19 | Deploy by direct upload (`wrangler pages deploy`) from this computer; no GitHub needed | Fewer accounts for the owner to manage |
| 2026-12-21 | Deploy changed to Cloudflare Pages **connected to GitHub** (`shaneisraeln/Dawn-Billing`, branch `main`, root `app`): every push publishes automatically. Vercel considered and rejected | Owner chose GitHub auto-deploy; Vercel's free plan is non-commercial only, Cloudflare's free plan allows business use. Build stops if the Supabase settings are missing or contain the secret key |
| 2026-12-21 | Owner's signature on every bill, uploaded in **Settings → Studio** (stored in the `branding` bucket), **never committed** to Git (`app/assets/` is ignored) | A signature image in a possibly public repo invites forgery; uploading keeps it changeable |
| 2026-12-21 | "E&OE" and "Subject to <city> Jurisdiction" printed at the end of bills, in English on Tamil bills too; city editable in Settings | Owner's request; standard wording on Indian bills ("Subject to", not "Subjected to") |
| 2026-12-21 | **One-click email drafts**: on a computer, Gmail (or Outlook) opens in the browser with recipient, subject and message, using the signed-in email's account (`authuser`); on a phone, the phone's mail app via `mailto:`. Per-device override in Settings → Account | Owner wants to send from the logged-in account with one click; web compose links are reliable on computers, app links on phones |
| 2026-12-21 | Third login added for the studio's own email (shared, same access as the parents) | Owner's choice. If its password is shared widely, reset it with `reset-password.mjs` (which also signs it out everywhere) |
| 2026-12-21 | Hosted as a Cloudflare **Worker with static assets** (`app/wrangler.jsonc`, single-page fallback, `_headers` for security) rather than a Pages project | Cloudflare's dashboard created a Worker; it serves the same site, is free for business use, and was tested locally with `wrangler dev` (deep links and security headers) |
| 2026-12-19 | Backups: weekly manual **Download backup** (JSON) kept in the owner's Google Drive; restore script for an empty project | Free Supabase plan cannot be relied on for backups |
| 2026-12-19 | Password resets by the owner with `reset-password.mjs`; app's email reset kept but not relied on | Supabase's free built-in email is heavily limited |
| 2026-12-20 | **Scope change:** bills only. Removed discounts, payments (and UPI QR) and Money to collect; added bill description, customer email and email sharing; print on A5 | Owner, after showing the first version: "we just need to generate bills and share them" |
| 2026-12-20 | Email sharing via a `mailto:` link (device's own mail app, link to the bill) rather than an email-sending service | Free, no extra account, works like the WhatsApp button; the customer opens the link to view, print or save the PDF |
| 2026-12-20 | Payment/discount tables and functions kept in the database but unused | No data lost; reversible if the studio wants them back |
| 2026-12-19 | Hosting moved from Vercel to Cloudflare Pages | Vercel's free Hobby plan is for non-commercial use; a studio billing app is business use |
| 2026-12-19 | Focus v1 on missed payments and slow quotations | The two stated pain points |
| 2026-12-19 | WhatsApp via tap-to-open links, not automated sending | Free, no WhatsApp Business API needed |
| 2026-12-19 | Proper authentication: two allowlisted accounts, no public sign-up, every page and table locked to `studio_members` (§9) | Owner: "we don't want everyone going there" |
| 2026-12-19 | Design: conventional billing-software look (sidebar, dashboard cards, tables, invoice-style forms) | Owner preference: keep it normal and familiar |

## 13. Open questions

| # | Question | Needed by |
|---|---|---|
| Q1 | What printer does the shop have: A4/A5 or a thermal receipt printer (58 mm / 80 mm)? A4/A5 layout is built; a receipt layout would be added if needed | M7 |
| Q2 | Studio name, address, phone, UPI ID, logo (sample data used for now; enter real ones in Settings) | M7 |
| Q3 | List of counter items with prices (sample list used for now) | M7 |
| Q4 | 2–3 wedding packages with contents and prices (sample Silver/Gold/Platinum used for now) | M7 |
| Q5 | Is the studio GST-registered? If yes, bills need GSTIN and tax lines (assumed **no** for now) | M7 |
| Q6 | Default language for printed bills: Tamil or English? (setting exists in Settings → Studio; sample default English) | M7 |
| Q7 | Usual quotation terms (advance %, delivery time, cancellation) (sample terms used; edit in Settings → Studio) | M7 |
| Q8 | Bill/quotation number format: B-0001 / Q-0001 OK, or per year (2027-001)? (B-0001 built) | M7 |
| Q9 | Final product name (keep "Dawn Billing"?) | M7 |
| ~~Q10~~ | ~~Backups~~ Resolved: weekly **Download backup** from Settings, restorable with `restore-backup.mjs` | Done |

## 14. Progress

| Milestone | Status | Notes |
|---|---|---|
| PRD | Done | v1.0 written 2026-12-19; v1.1 adds authentication and design direction |
| M0 | **Done** (2026-12-19; re-sign-in overlay confirmed by hand during M5) | React + Vite + Tailwind PWA in `/app`; full v1 schema in `/supabase/migrations`; sign-in, forgot/reset password, sign out, sign out of all devices, not-a-member screen, re-sign-in overlay that keeps unsaved work; Tamil/English toggle; sidebar (computer) and bottom bar (phone) layout. `npm run test:auth` runs 10 database-level auth tests, all passing; sign-in flows checked by hand in the browser. Not yet checked by hand: the re-sign-in overlay after a real session expiry, and the reset-password email link. |
| M1 | **Done** (2026-12-19) | Settings with tabs: Studio (details, logo upload/remove, UPI ID with test QR, language, quotation terms and footers), Items (searchable table, categories, add/edit/hide/delete), Packages (list with reorder; editor with lines, lines total, package price/discount), Options (categories, event types, payment methods, discounts, all add/rename/reorder/hide). Sample data in `supabase/seed.sql`. 15 database tests pass (adds non-member writes, logo storage, `save_package`, line discounts). All screens checked by hand in the browser, desktop and phone, English and Tamil. |
| M2 | **Done** (2026-12-19) | New Bill screen: quick-tap grid grouped by category, category chips, search, "Other item", +/− quantities, bill language (EN/TA), optional customer (name or phone; returning phone recognised), discount presets, big total. Pay by any active payment method (UPI opens a QR for the exact amount and waits for "Payment received"), part payment, or Pay later (needs a name or phone). Saved atomically by `create_counter_bill()`. Bill page with Print, Send on WhatsApp (editable EN/TA templates in Settings → Studio) and Copy link; bills list with search and status filter; customer share page renders the bill. Printed layout checked as a PDF (A4). Fastest bill measured at 2 taps / under 1 second to save. 21 database tests pass. Not yet built: adding a payment to an existing bill (M4), cancelling a bill (M4), thermal receipt layout (Q1). |
| M3 | **Done** (2026-12-19) | Quotation editor: phone + name (returning customer recognised), events via quick buttons from Event types (date, optional time and venue), packages as one line with inclusions, extra items, custom lines, reorder, discount preset or special amount, valid-until (default from Settings), terms (follow Settings and language unless edited), internal notes. Switching language re-translates untouched catalogue lines, events, terms and discount names. Saved atomically by `save_quotation()`. Quotation page: Send on WhatsApp (marks Sent; editable EN/TA template), Print, Copy link, Edit, Mark as sent, Customer declined (locks), Reopen. Quotations list with search, status filter and first event. Printed layout extended for quotations (events, inclusions, validity, terms, status stamps) and made phone-friendly for customer links. Checked: 3-event Gold-package quotation built and saved in about 20 s of driving; Tamil quotation printed to PDF on one A4 page. 26 database tests pass. "Customer agreed" is a disabled placeholder until M4. |
| M4 | **Done** (2026-12-19) | "Customer agreed" on a quotation opens a payment form (advance can be ₹0; UPI shows a QR) and creates a booking bill with the same lines, inclusions, events, discount and total via `accept_quotation()`; the quotation is locked as Accepted and links to its booking. Bill page: payments list (cancelled ones stay, crossed out, with reason), Add payment (defaults to the balance; amount, method, date, note; UPI QR), "Send receipt on WhatsApp" after a payment, Cancel payment, Cancel bill (only once payments are cancelled; cancelling a booking reopens its quotation). Counter bills left unpaid or part-paid in M2 can now be settled the same way. Checked in the browser: Q-0003 → B-0019 with ₹50,000 UPI advance, ₹30,000 cash added then cancelled, ₹65,000 paid → Paid; Cancel bill blocked while payments exist. 31 database tests pass. |
| M5 | **Done** (2026-12-19) | Money to collect screen: totals (to collect, bills, customers, overdue), search, age filter (all / 7+ / 30+ / overdue), every unpaid bill oldest first with balance, paid/total, age, "Event over", last reminder and count. Overdue (red) = older than 30 days or the booking's last event has passed (`dues_list` view). WhatsApp reminder opens the customer's chat with a polite EN/TA message (editable in Settings) with balance and link (link page shows the UPI QR), and logs the reminder. Add payment right from the list. Cards up to wide screens, table on wide screens. Also closed an M2 gap: a counter part payment now needs a customer, like Pay later. Checked in the browser; 35 database tests pass. |
| M6 | **Done** (2026-12-19) | Home: four big buttons (New Bill, New Quotation, Money to collect, Upcoming events); figures from `dashboard_summary()` (today's collection and payment count, total to collect with overdue, this month's collection, quotations awaiting reply and events in the next 7 days), each a tap-through; next events, recent bills and recent quotations. Upcoming events page (`event_list` view): grouped by day with Today/Tomorrow and weekday, time, venue, customer, tap-to-call, booking number and amount due; booked events plus dates from open quotations marked "Not confirmed" (toggle), ranges All upcoming / Next 30 days / Last 30 days. Figures cross-checked against the database; phone layout and Tamil checked. 38 database tests pass. Every v1 screen is now built except the Customers page (S9). |
| S9 Customers | **Done** (2026-12-19) | Customers list (search by name or phone, sort by recent / name / owes most, billed and owed per customer) from the `customer_list` view; Add customer. Customer page: details with Edit (duplicate phone refused), Call, WhatsApp, New Bill and New Quotation started with the customer filled in, billed / paid / owes, and their bills and quotations. Also: phone bottom bar now has a **More** menu (Upcoming events, Customers, Settings) so every screen is reachable on a phone; bills, quotations and customers lists fit a phone screen. 40 database tests pass. **All v1 screens are built.** |
| M7 | **Live** (2026-12-21) at https://dawn-billing.shaneisrael2006.workers.dev, Supabase project `ojpkgtbftljnmfjifvlb` (Mumbai), auto-deployed from GitHub `main`. Logins created for both parents and the studio email; Supabase URL configuration set; all 6 `check:prod` checks pass. Preparation notes: | Ready to deploy; needs the owner's free Supabase and Cloudflare accounts (see [DEPLOY.md](DEPLOY.md)). Built: Cloudflare Pages routing (`_redirects`) and strict security headers (`_headers`: no framing, no referrer, CSP limited to the app and Supabase); PNG app icons for Android/iPhone install; **Download backup** in Settings → Account (all tables to one JSON file) and `scripts/restore-backup.mjs` (empty project only; round trip tested: export → wipe → restore gave identical counts, rupee totals and document numbering); `scripts/reset-password.mjs` (also signs that login out everywhere); `scripts/check-env.mjs` guard so `npm run deploy` refuses a missing or secret key; `npm run check:prod` read-only live checks (sign-up off, anonymous reads nothing, migrations present, routes, headers, no secret key in the published app). 40 database tests pass. |
| v2.0 scope change | **Done** (2026-12-20) | Bills only: New Bill has one **Save bill** button (no discount, no payment), optional customer name/phone/**email** and a **description**; `create_bill()` saves it. Bill page: WhatsApp, **Email** (mailto with subject, message and link), Print, Copy link, editable description, Cancel bill. Printout on **A5** (checked: 148 × 210 mm, one page) with description and email; no discount, paid, balance or UPI QR. Quotations: discount removed, optional customer email, Email button, **Convert to bill** (no advance; description filled from the events). Removed screens/settings: Money to collect, payment methods, discounts, UPI ID, reminder messages. Dashboard shows today's and this month's billing. Customers show email and amount billed (no "owes"). Database keeps the old payment/discount tables and functions unused. 42 database tests pass. |
| M8 | Not started | |

### How to run locally
1. Start Docker, then from the project root: `npx supabase start` (applies migrations).
2. `cd app`, copy `.env.example` to `.env.local` and paste the publishable key printed by `supabase start`.
3. `npm run dev`, then open http://localhost:5173.
4. Local test accounts are in `supabase/local-dev-users.txt` (not committed). After `npx supabase db reset` (which reloads the sample data and wipes accounts) run `npm run dev:users` to recreate them. Create real accounts with `node scripts/add-member.mjs` (see the file header).
5. `npm run test:auth` runs the database security and data tests. Note: one test checks "sign out of all devices", so it also signs the browser out of the test account; sign in again afterwards.
