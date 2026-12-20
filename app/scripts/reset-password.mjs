// Sets a new password for a parent's login, and signs that login out on every
// device. Use when "Forgot password?" emails do not arrive (Supabase's
// built-in email is very limited without your own email provider).
//
// Usage (PowerShell):
//   $env:SUPABASE_URL="https://<project>.supabase.co"
//   $env:SUPABASE_SERVICE_ROLE_KEY="<service role key - never commit it>"
//   node scripts/reset-password.mjs <email> [new password]
//
// If no password is given, a strong one is generated and printed once.

import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'node:crypto'

const [email, given] = process.argv.slice(2)
const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!email || !url || !key) {
  console.error('Usage: node scripts/reset-password.mjs <email> [new password]  (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)')
  process.exit(1)
}
const password = given ?? randomBytes(9).toString('base64url') + '7a'
if (password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
  console.error('Password must be at least 10 characters with letters and digits.')
  process.exit(1)
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

let user
for (let page = 1; !user; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
  if (error) { console.error(error.message); process.exit(1) }
  user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
  if (data.users.length < 200) break
}
if (!user) {
  console.error(`No login found for ${email}.`)
  process.exit(1)
}

const { error } = await admin.auth.admin.updateUserById(user.id, { password })
if (error) {
  console.error('Could not set the password:', error.message)
  process.exit(1)
}
// Old sessions stop working; every device asks for the new password.
await admin.auth.admin.signOut(user.id, 'global').catch(() => {})
console.log(`Password changed for ${email}.`)
if (!given) console.log(`New password (shown once, give it to them privately): ${password}`)
