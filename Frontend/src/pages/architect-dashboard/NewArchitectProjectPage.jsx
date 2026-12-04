import { Link, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext.jsx";
import { getUserDisplay } from "../../auth/userDisplay.js";
import NotificationsDrawer from "../../components/EnvironmentNotificationsDrawer.jsx";
import Loader from "../../components/ui/Loader/Loader.jsx";
import { useDashboardNavigation } from "../../hooks/useDashboardNavigation.js";
import InternalDashboardLayout from "../../layouts/InternalDashboardLayout.jsx";
import useProjectConfiguration from "../project-configuration/hooks/useProjectConfiguration.js";
import ProjectConfigurationEditor from "../project-configuration/components/ProjectConfigurationEditor.jsx";
import "./NewArchitectProjectPage.css";

const NO_PROJECT_ROWS = [];

/** Abre el editor administrativo, con el shell compartido y acceso directo a un borrador persistido. */
export default function NewArchitectProjectPage() {
  const { user } = useAuth();
  const currentUser = getUserDisplay(user);
  const navigation = useDashboardNavigation({ projectRows: NO_PROJECT_ROWS, roleCode: currentUser.roleCode });
  const { projectId: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const projectId = routeId ? Number(routeId) : null;
  const canCreate = currentUser.roleCode === "admin";
  const invalidId = Boolean(routeId) && (!Number.isSafeInteger(projectId) || projectId < 1);
  const workflow = useProjectConfiguration(canCreate && !invalidId ? projectId : null);
  const error = invalidId ? "No existe ese proyecto." : workflow.error?.message;
  const readOnly = workflow.configuration && !workflow.configuration.editable;
  return (
    <InternalDashboardLayout currentUser={currentUser} navigation={navigation} activeItemId="projects" showGreeting={false}
      onNotificationsToggle={() => navigation.setIsNotificationsDrawerOpen((open) => !open)}>
      <section className="project-creation-layout mx-auto w-full max-w-[1200px] px-[16px] pb-[24px] sm:px-[24px] lg:px-[48px]">
        {!canCreate || error || readOnly ? (
          <div className="flex flex-col items-start gap-[16px]">
            <h1 className="text-heading-3">Nuevo Proyecto</h1>
            <p role="status">{!canCreate ? "Solo los administradores pueden crear y configurar proyectos." : error || "Este proyecto ya salió de borrador."}</p>
            <Link className="underline" to={canCreate ? "/gestion-proyectos" : "/dashboard-arquitecto"}>Volver</Link>
          </div>
        ) : workflow.loading ? (
          <Loader preset="projectConfiguration" section={searchParams.get("etapa")} label="Cargando borrador del proyecto" />
        ) : (
          <ProjectConfigurationEditor key={projectId ?? "new"} projectId={projectId} workflow={workflow} />
        )}
      </section>
      <NotificationsDrawer open={navigation.isNotificationsDrawerOpen}
        onClose={() => navigation.setIsNotificationsDrawerOpen(false)} />
    </InternalDashboardLayout>
  );
}
