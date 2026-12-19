// Creates a parent's login and adds them to the studio_members allowlist.
// Public sign-up is disabled, so this is the ONLY way an account gets in.
//
// Usage (PowerShell):
//   $env:SUPABASE_URL="https://<project>.supabase.co"
//   $env:SUPABASE_SERVICE_ROLE_KEY="<service role key - never commit it>"
//   node scripts/add-member.mjs <email> "<Display name>" [password]
//
// If no password is given, a strong one is generated and printed once.

import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'node:crypto'

const [email, name, givenPassword] = process.argv.slice(2)
const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!email || !name || !url || !serviceKey) {
  console.error('Usage: node scripts/add-member.mjs <email> "<Display name>" [password]')
  console.error('Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.')
  process.exit(1)
}

const password = givenPassword ?? randomBytes(9).toString('base64url') + '7a'
if (password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
  console.error('Password must be at least 10 characters with letters and digits.')
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
if (error) {
  console.error('Could not create user:', error.message)
  process.exit(1)
}

const { error: memberError } = await admin.from('studio_members').insert({ user_id: data.user.id, name })
if (memberError) {
  console.error('User created but could not add to studio_members:', memberError.message)
  process.exit(1)
}

console.log(`Added ${name} <${email}> as a studio member.`)
if (!givenPassword) console.log(`Generated password (shown once, write it down): ${password}`)
