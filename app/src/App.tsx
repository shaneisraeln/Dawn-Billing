import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ForgotPasswordPage, RequireAuth, ResetPasswordPage, SignInPage } from './auth/AuthPages'
import { AuthProvider } from './auth/AuthProvider'
import { AppLayout } from './components/AppLayout'
import { I18nProvider } from './i18n/I18nProvider'
import { BillDetail } from './pages/bills/BillDetail'
import { BillsList } from './pages/bills/BillsList'
import { NewCounterBill } from './pages/bills/NewCounterBill'
import { CustomerDetail } from './pages/customers/CustomerDetail'
import { CustomersList } from './pages/customers/CustomersList'
import { Dashboard } from './pages/Dashboard'
import { Dues } from './pages/Dues'
import { Events } from './pages/Events'
import { QuotationDetail } from './pages/quotations/QuotationDetail'
import { QuotationEditor } from './pages/quotations/QuotationEditor'
import { QuotationsList } from './pages/quotations/QuotationsList'
import { AccountSettings } from './pages/settings/AccountSettings'
import { ItemsSettings } from './pages/settings/ItemsSettings'
import { OptionsSettings } from './pages/settings/OptionsSettings'
import { PackageEditor, PackagesList } from './pages/settings/PackagesSettings'
import { SettingsLayout } from './pages/settings/SettingsLayout'
import { StudioSettings } from './pages/settings/StudioSettings'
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
              <Route path="bills" element={<BillsList />} />
              <Route path="bills/new" element={<NewCounterBill />} />
              <Route path="bills/:id" element={<BillDetail />} />
              <Route path="quotations" element={<QuotationsList />} />
              <Route path="quotations/new" element={<QuotationEditor key="new" />} />
              <Route path="quotations/:id" element={<QuotationDetail />} />
              <Route path="quotations/:id/edit" element={<QuotationEditor />} />
              <Route path="dues" element={<Dues />} />
              <Route path="events" element={<Events />} />
              <Route path="customers" element={<CustomersList />} />
              <Route path="customers/:id" element={<CustomerDetail />} />
              <Route path="settings" element={<SettingsLayout />}>
                <Route index element={<StudioSettings />} />
                <Route path="items" element={<ItemsSettings />} />
                <Route path="packages" element={<PackagesList />} />
                <Route path="packages/:id" element={<PackageEditor />} />
                <Route path="options" element={<OptionsSettings />} />
                <Route path="account" element={<AccountSettings />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  )
}
