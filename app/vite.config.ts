import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// On Cloudflare builds (Workers: WORKERS_CI=1, Pages: CF_PAGES=1) the build must point at the online
// database with the PUBLIC key; otherwise stop, rather than publish a site
// that cannot sign in or, worse, contains the secret key.
function checkCloudflareEnv(mode: string) {
  if (process.env.WORKERS_CI !== '1' && process.env.CF_PAGES !== '1') return
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const url = env.VITE_SUPABASE_URL ?? ''
  const key = env.VITE_SUPABASE_ANON_KEY ?? ''
  const problems: string[] = []
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) problems.push('VITE_SUPABASE_URL must be set to https://<ref>.supabase.co')
  if (!key) problems.push('VITE_SUPABASE_ANON_KEY must be set (the public anon / publishable key)')
  let role = ''
  try { role = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()).role } catch { /* publishable keys are not JWTs */ }
  if (key.startsWith('sb_secret_') || role === 'service_role') problems.push('VITE_SUPABASE_ANON_KEY is the SECRET key: replace it with the public anon / publishable key')
  if (problems.length) throw new Error('Cloudflare build settings:\n - ' + problems.join('\n - '))
}

export default defineConfig(({ mode }) => {
  checkCloudflareEnv(mode)
  return {
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Dawn Billing',
        short_name: 'Dawn Billing',
        description: 'Billing for the studio',
        theme_color: '#1e5a8a',
        background_color: '#f5f6f8',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never cache API calls: billing data must always be live.
        navigateFallbackDenylist: [/^\/auth/, /^\/rest/],
      },
    }),
  ],
}
})
