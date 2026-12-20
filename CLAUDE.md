# Dawn Billing

Billing software for a family photography studio (weddings, passport photos, frames), used by two non-technical parents on a phone and a shop computer.

## Always
- **Read [PRD.md](PRD.md) before any work.** It is the single source of truth: scope, flows, data model, stack, milestones.
- **Keep PRD.md current.** After any decision, scope change or finished milestone, update the Decisions log (§12), Open questions (§13) and Progress (§14) in the same change.
- Build milestone by milestone (§10). Don't start v2 features until v1 is in real use.
- Follow the design principles in §2: conventional billing-software look, simple, bilingual (Tamil + English), few required fields.
- Authentication rules in §9 are mandatory: no public sign-up, every page needs sign-in, every table locked to `studio_members`.
- Money is integer paise; dates are Asia/Kolkata; totals and balances are always computed, never stored by hand.
- Never commit Supabase service keys or `.env` files.
- Going live and day-to-day running (deploy, logins, backups, password resets) are in [DEPLOY.md](DEPLOY.md). Never ask the owner to paste the database password or service/secret key into chat.
