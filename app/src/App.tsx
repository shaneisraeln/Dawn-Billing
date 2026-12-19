import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ForgotPasswordPage, RequireAuth, ResetPasswordPage, SignInPage } from './auth/AuthPages'
import { AuthProvider } from './auth/AuthProvider'
import { AppLayout } from './components/AppLayout'
import { I18nProvider } from './i18n/I18nProvider'
import { Dashboard } from './pages/Dashboard'
import { Placeholder } from './pages/Placeholder'
import { Settings } from './pages/Settings'
import { SharedDocument } from './pages/SharedDocument'

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public: sign-in screens and customer share links only */}
            <Route path="/sign-in" element={<SignInPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/s/:token" element={<SharedDocument />} />

            {/* Everything else requires a studio member */}
            <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
              <Route index element={<Dashboard />} />
              <Route path="bills/*" element={<Placeholder title="navBills" />} />
              <Route path="quotations/*" element={<Placeholder title="navQuotations" />} />
              <Route path="dues" element={<Placeholder title="navDues" />} />
              <Route path="events" element={<Placeholder title="navEvents" />} />
              <Route path="customers/*" element={<Placeholder title="navCustomers" />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  )
}
