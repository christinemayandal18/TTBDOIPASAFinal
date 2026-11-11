import { createBrowserRouter, Navigate, Outlet, useLocation } from "react-router";
import { useEffect } from "react";

// Admin Role Components (Supervisory & Case Assignment)
import AdminHomePage from "./components/admin/AdminHomePage";
import AdminDashboard from "./components/admin/AdminDashboard";
import ApplicationsDatabase from "./components/admin/ApplicationsDatabase";
import PreProtectionDashboard from "./components/admin/PreProtectionDashboard";
import ProsecutionDashboard from "./components/admin/ProsecutionDashboard";
import CompleteCasesDashboard from "./components/admin/CompleteCasesDashboard";
import AllCasesDashboard from "./components/admin/AllCasesDashboard";
import CaseHandlersPage from "./components/admin/CaseHandlersPage";

// Case Handler Role Components (Active Workspace)
import CHHomePage from "./components/ch/CHHomePage";
import CaseHandlerDashboard from "./components/ch/CaseHandlerDashboard";
import CHPreProtectionDashboard from "./components/ch/CHPreProtectionDashboard";
import CHProsecutionDashboard from "./components/ch/CHProsecutionDashboard";
import CHCompletedCasesDashboard from "./components/ch/CHCompletedCasesDashboard";
import CHAllCasesDashboard from "./components/ch/CHAllCasesDashboard";

// Applicant Role Components (Portal & Disclosure Submissions)
import ApplicantHome from "./components/applicant/ApplicantHome";
import ApplicantMyApplications from "./components/applicant/ApplicantMyApplications";
import ApplicantSubmitDisclosure from "./components/applicant/ApplicantSubmitDisclosure";
import ApplicantResources from "./components/applicant/ApplicantResources";
import ProjectDetailPage from "./components/ProjectDetailPage";

// Shared / Portal Management Components
import SettingsPage from "./components/SettingsPage";
import LandingPage from "./components/LandingPage";

function RootLayout() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return <Outlet />;
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      // Public / Authentication
      { path: "/",                             Component: LandingPage },
      { path: "/login",                        Component: LandingPage },

      // Admin routes (Control Center & Supervision)
      { path: "/admin/home",                   Component: AdminHomePage },
      { path: "/admin/dashboard",              Component: AdminDashboard },
      { path: "/admin/incoming",               Component: ApplicationsDatabase },
      { path: "/admin/pre-protection",         Component: PreProtectionDashboard },
      { path: "/admin/prosecution",            Component: ProsecutionDashboard },
      { path: "/admin/complete",               Component: CompleteCasesDashboard },
      { path: "/admin/all-cases",              Component: AllCasesDashboard },
      { path: "/admin/royalty",                Component: () => <Navigate to="/admin/home" replace /> },
      { path: "/admin/case-handlers",          Component: CaseHandlersPage },
      { path: "/admin/settings",               Component: SettingsPage },

      // Case Handler routes (CH Workspace)
      { path: "/handler/home",                 Component: CHHomePage },
      { path: "/handler/dashboard",            Component: CaseHandlerDashboard },
      { path: "/handler/pre-protection",       Component: CHPreProtectionDashboard },
      { path: "/handler/prosecution",          Component: CHProsecutionDashboard },
      { path: "/handler/complete",             Component: CHCompletedCasesDashboard },
      { path: "/handler/all-cases",            Component: CHAllCasesDashboard },
      { path: "/handler/royalty",              Component: () => <Navigate to="/handler/home" replace /> },
      { path: "/handler/settings",             Component: SettingsPage },

      // Applicant routes (Applicant Portal)
      { path: "/applicant/home",               Component: ApplicantHome },
      { path: "/applicant/applications",       Component: ApplicantMyApplications },
      { path: "/applicant/applications/:id",   Component: ProjectDetailPage },
      { path: "/applicant/case/:id",           Component: ProjectDetailPage },
      { path: "/applicant/projects",           Component: () => <Navigate to="/applicant/applications" replace /> },
      { path: "/applicant/submit",             Component: ApplicantSubmitDisclosure },
      { path: "/applicant/resources",          Component: ApplicantResources },
      { path: "/applicant/settings",           Component: SettingsPage },
    ],
  },
]);
