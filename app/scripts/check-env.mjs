// Run before deploying: the live site must point at the online database,
// with the PUBLIC key only. Stops the deploy otherwise.
import { existsSync, readFileSync } from 'node:fs'

const file = new URL('../.env.production.local', import.meta.url)
if (!existsSync(file)) {
  console.error('Missing app/.env.production.local (see DEPLOY.md, step C2). Not deploying.')
  process.exit(1)
}
const env = Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l))
  .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const problems = []
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.VITE_SUPABASE_URL ?? '')) problems.push('VITE_SUPABASE_URL must look like https://abcd1234.supabase.co')
const key = env.VITE_SUPABASE_ANON_KEY ?? ''
if (!key) problems.push('VITE_SUPABASE_ANON_KEY is empty')
let role = ''
try { role = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()).role } catch { /* publishable keys are not JWTs */ }
if (key.startsWith('sb_secret_') || role === 'service_role') problems.push('VITE_SUPABASE_ANON_KEY is the SECRET key. Use the public "anon" / "publishable" key.')
if (problems.length) {
  console.error('Not deploying:\n - ' + problems.join('\n - '))
  process.exit(1)
}
console.log(`Deploying for ${env.VITE_SUPABASE_URL}`)
