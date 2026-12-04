import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Outlet, Route, RouterProvider, createBrowserRouter, createRoutesFromElements } from "react-router-dom";
import "./index.css";
import { AuthProvider } from "./auth/AuthContext.jsx";
import { RecentProjectsProvider } from "./auth/RecentProjectsContext.jsx";
import ProtectedRoute from "./auth/ProtectedRoute.jsx";
import PublicOnlyRoute from "./auth/PublicOnlyRoute.jsx";
import RouteErrorPage from "./components/RouteErrorPage.jsx";
import ThemeSync from "./components/ui/ThemeSync.jsx";
// Carga diferida con recuperación ante módulos eliminados por una nueva publicación.
import { lazyWithRetry as lazy } from "./utils/lazyWithRetry.js";
import {
  ADMIN_PROJECT_REQUEST_EDIT_ROUTE,
  ADMIN_PROJECT_REQUEST_ROUTE,
  CLIENT_PROJECT_REQUEST_ROUTE,
} from "./utils/projectRequestRoutes.js";

const InternalDashboardRouter = lazy(
  () => import("./pages/internal-dashboard/InternalDashboardRouter.jsx"),
);
const AdminUsersPage = lazy(
  () => import("./pages/admin-users/AdminUsersPage.jsx"),
);
const AdminProjectsPage = lazy(() => import("./pages/admin-projects/AdminProjectsPage.jsx"));
const AdminProjectRequestPage = lazy(
  () => import("./pages/admin-project-request/AdminProjectRequestPage.jsx"),
);
const AdminProjectRequestEditPage = lazy(
  () => import("./pages/admin-project-request-edit/AdminProjectRequestEditPage.jsx"),
);
const AdminFilesPage = lazy(
  () => import("./pages/admin-files/AdminFilesPage.jsx"),
);
const AdminServicesQuotesPage = lazy(
  () => import("./pages/admin-services-quotes/AdminServicesQuotesPage.jsx"),
);
const CreateAccount = lazy(() => import("./pages/auth/CreateAccount.jsx"));
const CreatePassword = lazy(() => import("./pages/auth/CreatePassword.jsx"));
const EmptyArchitectDashboardExample = lazy(
  () => import("./pages/examples/EmptyArchitectDashboardExample.jsx"),
);
const EmptyProjectDocumentsExample = lazy(
  () => import("./pages/examples/EmptyProjectDocumentsExample.jsx"),
);
const EmptyProjectInfoExample = lazy(
  () => import("./pages/examples/EmptyProjectInfoExample.jsx"),
);
const EmptyProjectRendersExample = lazy(
  () => import("./pages/examples/EmptyProjectRendersExample.jsx"),
);
const EmptyProjectTrackingExample = lazy(
  () => import("./pages/examples/EmptyProjectTrackingExample.jsx"),
);
const EmptyProjectWarrantiesExample = lazy(
  () => import("./pages/examples/EmptyProjectWarrantiesExample.jsx"),
);
const EmptyProjectsExample = lazy(
  () => import("./pages/examples/EmptyProjectsExample.jsx"),
);
const Requests = lazy(() => import("./pages/Home.jsx"));
const Home = lazy(() => import("./pages/Home.jsx"));
const InactiveAccount = lazy(() => import("./pages/auth/InactiveAccount.jsx"));
const Login = lazy(() => import("./pages/auth/Login.jsx"));
const NewArchitectProjectPage = lazy(
  () => import("./pages/architect-dashboard/NewArchitectProjectPage.jsx"),
);
const NewPassword = lazy(() => import("./pages/auth/NewPassword.jsx"));
const ProjectDetails = lazy(() => import("./pages/projects/ProjectDetailsPage.jsx"));
const PublicProjectsGallery = lazy(
  () => import("./pages/projects/PublicProjectsGallery.jsx"),
);
const ProjectRequestPage = lazy(() => import("./pages/ProjectRequestPage.jsx"));
const ProjectRequestStatusPage = lazy(() => import("./pages/ProjectRequestStatusPage.jsx"));
const RecoverAccount = lazy(() => import("./pages/auth/RecoverAccount.jsx"));
const Settings = lazy(() => import("./pages/settings/SettingsPage.jsx"));

function RouteFallback() {
  return <main className="min-h-screen bg-[var(--color-neutral-bg)]" />;
}

/**
 * Raíz de todas las rutas: sincroniza el tema y muestra el fallback mientras carga la página
 * diferida, igual que lo hacían ThemeSync y Suspense alrededor de las rutas.
 *
 * @returns {import("react").ReactElement} Ruta activa con su tema.
 */
function AppRoot() {
  return (
    <>
      <ThemeSync />
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    </>
  );
}

// Data router (mismo árbol de rutas que el antiguo BrowserRouter): habilita useBlocker, que
// protege los formularios con cambios sin guardar (useUnsavedChangesGuard).
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<AppRoot />} errorElement={<RouteErrorPage />}>
            <Route element={<PublicOnlyRoute />}>
              <Route path="/" element={<Login />} />
              <Route path="/login" element={<Login />} />
              <Route path="/crear-cuenta" element={<CreateAccount />} />
              <Route path="/crear-contrasena" element={<CreatePassword />} />
            </Route>

            <Route path="/cuenta-inactiva" element={<InactiveAccount />} />
            <Route path="/recuperar-cuenta" element={<RecoverAccount />} />
            <Route path="/nueva-contraseña" element={<NewPassword />} />
            <Route path="/activar-cuenta" element={<NewPassword variant="activation" />} />

            <Route element={<ProtectedRoute allowedRoles={["client"]} />}>
              <Route path="/dashboard-clientes" element={<Home />} />
              <Route path="/solicitudes" element={<Requests view="requests" />} />
              <Route path="/solicitudes/nueva" element={<ProjectRequestPage />} />
              {/* «nueva» es un segmento estático: React Router lo prioriza sobre el id. */}
              <Route path={CLIENT_PROJECT_REQUEST_ROUTE} element={<ProjectRequestStatusPage />} />
              <Route
                path="/dashboard-clientes-vacio"
                element={<EmptyProjectsExample />}
              />
            </Route>

            <Route
              element={<ProtectedRoute allowedRoles={["admin", "architect"]} />}
            >
              <Route
                path="/dashboard-arquitecto"
                element={<InternalDashboardRouter />}
              />
              <Route
                path="/dashboard-arquitecto/nuevo-proyecto"
                element={<NewArchitectProjectPage />}
              />
              <Route
                path="/dashboard-arquitecto-vacio"
                element={<EmptyArchitectDashboardExample />}
              />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
              <Route path="/dashboard-arquitecto/nuevo-proyecto/:projectId" element={<NewArchitectProjectPage />} />
              <Route path="/archivos" element={<AdminFilesPage />} />
              <Route path="/usuarios" element={<AdminUsersPage />} />
              <Route path="/gestion-proyectos" element={<AdminProjectsPage />} />
              <Route path={ADMIN_PROJECT_REQUEST_ROUTE} element={<AdminProjectRequestPage />} />
              <Route path={ADMIN_PROJECT_REQUEST_EDIT_ROUTE} element={<AdminProjectRequestEditPage />} />
              {/* Las subrutas del módulo conservan el elemento activo del riel. */}
              <Route
                path="/servicios-cotizaciones/*"
                element={<AdminServicesQuotesPage />}
              />
              <Route
                path="/usuarios-vacio"
                element={<AdminUsersPage empty />}
              />
              <Route
                path="/dashboard-admin-vacio"
                element={<InternalDashboardRouter empty />}
              />
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route path="/proyectos" element={<PublicProjectsGallery />} />
              <Route path="/proyectos/:projectId" element={<ProjectDetails />} />
              <Route path="/configuraciones" element={<Settings />} />
              <Route
                path="/proyectos/quinta-bella-vista/renders-imagenes-vacio"
                element={<EmptyProjectRendersExample />}
              />
              <Route
                path="/proyectos/quinta-bella-vista/informacion-general-vacio"
                element={<EmptyProjectInfoExample />}
              />
              <Route
                path="/proyectos/quinta-bella-vista/documentos-vacio"
                element={<EmptyProjectDocumentsExample />}
              />
              <Route
                path="/proyectos/quinta-bella-vista/seguimiento-vacio"
                element={<EmptyProjectTrackingExample />}
              />
              <Route
                path="/proyectos/quinta-bella-vista/garantias-vacio"
                element={<EmptyProjectWarrantiesExample />}
              />
            </Route>
    </Route>,
  ),
  { basename: import.meta.env.BASE_URL },
);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthProvider>
      <RecentProjectsProvider>
        <RouterProvider router={router} />
      </RecentProjectsProvider>
    </AuthProvider>
  </StrictMode>,
);
