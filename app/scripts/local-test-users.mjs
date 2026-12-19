// LOCAL ONLY: (re)creates the test accounts listed in ../supabase/local-dev-users.txt
// after `npx supabase db reset`. Usage: npm run dev:users
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const URL = 'http://127.0.0.1:54321'
// Well-known service key of the LOCAL Supabase demo stack (same on every machine; useless online).
const LOCAL_SERVICE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

const text = readFileSync(new globalThis.URL('../../supabase/local-dev-users.txt', import.meta.url), 'utf8')
const rows = [...text.matchAll(/^(member|not member):\s+(\S+)\s+\/\s+(\S+)/gm)]
const admin = createClient(URL, LOCAL_SERVICE_KEY, { auth: { persistSession: false } })

for (const [, kind, email, password] of rows) {
  const { data: list } = await admin.auth.admin.listUsers()
  let user = list.users.find((u) => u.email === email)
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    user = data.user
  }
  if (kind === 'member') {
    await admin.from('studio_members').upsert({ user_id: user.id, name: 'Test Parent' })
  }
  console.log(`${kind}: ${email} ready`)
}
