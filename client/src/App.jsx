import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider } from '@/context/AuthContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { RoleDashboardShellPage } from '@/pages/RoleDashboardShellPage';
import { StaffManagementPage } from '@/pages/admin/StaffManagementPage';
import { ServiceCatalogPage } from '@/pages/admin/ServiceCatalogPage';
import { DepartmentManagementPage } from '@/pages/admin/DepartmentManagementPage';
import { DoctorManagementPage } from '@/pages/admin/DoctorManagementPage';
import { DoctorDirectoryPage } from '@/pages/public/DoctorDirectoryPage';
import { DoctorPublicProfilePage } from '@/pages/public/DoctorPublicProfilePage';
import { PatientsDirectoryPage } from '@/pages/patients/PatientsDirectoryPage';
import { PatientDetailPage } from '@/pages/patients/PatientDetailPage';
import { MyPatientProfilePage } from '@/pages/patients/MyPatientProfilePage';
import { AppointmentsPage } from '@/pages/appointments/AppointmentsPage';
import { PatientAppointmentsPage } from '@/pages/appointments/PatientAppointmentsPage';
import { DoctorEmrPage } from '@/pages/emr/DoctorEmrPage';
import { AdmissionsPage } from '@/pages/admissions/AdmissionsPage';
import { WardsAndBedsPage } from '@/pages/admissions/WardsAndBedsPage';
import { BillingPage } from '@/pages/billing/BillingPage';
import { LabsPage } from '@/pages/labs/LabsPage';
import { PharmacyCatalogPage } from '@/pages/pharmacy/PharmacyCatalogPage';
import { PharmacyDispensePage } from '@/pages/pharmacy/PharmacyDispensePage';
import { AuditLogsPage } from '@/pages/reports/AuditLogsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { HospitalSettingsPage } from '@/pages/settings/HospitalSettingsPage';
import { PrescriptionsPage } from '@/pages/prescriptions/PrescriptionsPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { HelpPage } from '@/pages/HelpPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';

function ScrollManager() {
  const { pathname, search, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [pathname, search, hash]);

  return null;
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
      <ScrollManager />
      <LanguageProvider>
        <AuthProvider>
        <ToastContainer position="top-right" autoClose={3500} newestOnTop />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/doctors" element={<DoctorDirectoryPage />} />
          <Route path="/doctors/:id" element={<DoctorPublicProfilePage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/app/profile" element={<ProfilePage />} />
            <Route path="/app/help" element={<HelpPage />} />

            <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
              <Route path="/app/admin" element={<RoleDashboardShellPage />} />
              <Route path="/app/admin/users" element={<StaffManagementPage />} />
              <Route path="/app/admin/departments" element={<DepartmentManagementPage />} />
              <Route path="/app/admin/doctors" element={<DoctorManagementPage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={[ROLES.DOCTOR]} />}>
              <Route path="/app/doctor" element={<RoleDashboardShellPage />} />
              <Route path="/app/emr" element={<DoctorEmrPage />} />
              <Route path="/app/prescriptions" element={<PrescriptionsPage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={[ROLES.RECEPTIONIST]} />}>
              <Route path="/app/receptionist" element={<RoleDashboardShellPage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={[ROLES.NURSE]} />}>
              <Route path="/app/nurse" element={<RoleDashboardShellPage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={[ROLES.ACCOUNTANT]} />}>
              <Route path="/app/accountant" element={<RoleDashboardShellPage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.RECEPTIONIST,
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                    ROLES.ACCOUNTANT,
                  ]}
                />
              }
            >
              <Route path="/app/patients" element={<PatientsDirectoryPage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.RECEPTIONIST,
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                    ROLES.ACCOUNTANT,
                  ]}
                />
              }
            >
              <Route path="/app/patients/:id" element={<PatientDetailPage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.RECEPTIONIST,
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                  ]}
                />
              }
            >
              <Route path="/app/appointments" element={<AppointmentsPage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.ACCOUNTANT,
                    ROLES.RECEPTIONIST,
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                  ]}
                />
              }
            >
              <Route path="/app/services" element={<ServiceCatalogPage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={[ROLES.DOCTOR, ROLES.NURSE]} />}>
              <Route path="/app/labs" element={<LabsPage />} />
              <Route path="/app/pharmacy/dispense" element={<PharmacyDispensePage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.ACCOUNTANT,
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                  ]}
                />
              }
            >
              <Route path="/app/pharmacy/catalog" element={<PharmacyCatalogPage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.ACCOUNTANT,
                    ROLES.RECEPTIONIST,
                    ROLES.DOCTOR,
                  ]}
                />
              }
            >
              <Route path="/app/reports" element={<ReportsPage />} />
            </Route>

            <Route
              element={
                <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT]} />
              }
            >
              <Route path="/app/settings" element={<HospitalSettingsPage />} />
              <Route path="/app/audit-logs" element={<AuditLogsPage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                    ROLES.RECEPTIONIST,
                    ROLES.ACCOUNTANT,
                  ]}
                />
              }
            >
              <Route path="/app/wards" element={<WardsAndBedsPage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                    ROLES.RECEPTIONIST,
                    ROLES.ACCOUNTANT,
                    ROLES.PATIENT,
                  ]}
                />
              }
            >
              <Route path="/app/admissions" element={<AdmissionsPage />} />
            </Route>

            <Route
              element={
                <RoleRoute
                  allowedRoles={[ROLES.ACCOUNTANT, ROLES.RECEPTIONIST, ROLES.PATIENT]}
                />
              }
            >
              <Route path="/app/billing" element={<BillingPage />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={[ROLES.PATIENT]} />}>
              <Route path="/app/patient" element={<RoleDashboardShellPage />} />
              <Route path="/app/patient/record" element={<MyPatientProfilePage />} />
              <Route path="/app/patient/appointments" element={<PatientAppointmentsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
