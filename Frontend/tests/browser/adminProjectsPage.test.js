import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { getBrowserTestCacheDir } from "../helpers/browserViteCache.js";
import { applyBrowserTimeouts, NAVIGATION_TIMEOUT_MS } from "../helpers/browserTimeouts.js";

const WIDTHS = [320, 375, 430, 768, 1024, 1279, 1280, 1440, 1920];
const PROJECTS = Array.from({ length: 12 }, (_, index) => ({
  id: index + 30, name: `Proyecto ${index + 1}`, publicSlug: `proyecto-${index + 1}`,
  status: ["in_process", "finished", "pending", "archived"][index % 4],
  progress: index % 4 === 1 ? 100 : 50, isPublic: index % 4 === 1,
  client: { id: 90 + index, name: "Cliente del proyecto" },
  assignees: [{ id: 9, name: "Laura Rivas" }],
}));
let server;
let browser;
let origin;

before(async () => {
  server = await createServer({ root: fileURLToPath(new URL("../../", import.meta.url)), cacheDir: getBrowserTestCacheDir(import.meta.url), configFile: false, envDir: false,
    plugins: [react(), tailwindcss()], define: { "import.meta.env.VITE_API_URL": JSON.stringify("/api") },
    server: { host: "127.0.0.1", port: 0, hmr: false } });
  await server.listen();
  origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: process.env.ARCA_TEST_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined) });
});
after(async () => { await browser?.close(); await server?.close(); });

/**
 * Abre la ruta real aislando HTTP. Las mutaciones solo se aceptan si el test declara
 * `onMutation`; cualquier otra mutación o lectura no prevista falla el test.
 * @param {Object} context - Contexto de node:test.
 * @param {Object} [options] - Tema, datos y manejador de mutaciones.
 * @returns {Promise<import("playwright").Page>} Página lista con la tabla cargada.
 */
async function openPage(context, { theme = "light", projects = PROJECTS, requests = [], fail = false, hold = false, assignees = [], onMutation, onRead, viewport = { width: 1440, height: 1200 } } = {}) {
  const session = await browser.newContext({ viewport });
  const page = applyBrowserTimeouts(await session.newPage());
  const errors = [];
  await page.addInitScript((theme) => localStorage.setItem("arca-theme", theme), theme);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const { pathname } = new URL(route.request().url());
    if (route.request().method() !== "GET") {
      if (!onMutation) {
        errors.push(`Mutación no autorizada: ${pathname}`);
        return route.abort();
      }
      const isJson = route.request().headers()["content-type"]?.includes("application/json");
      const response = await onMutation({
        method: route.request().method(), pathname, query: new URL(route.request().url()).searchParams,
        body: isJson ? route.request().postDataJSON() : route.request().postDataBuffer(),
      });
      return route.fulfill(response);
    }
    if (pathname === "/api/projects") {
      if (hold) return;
      return route.fulfill(fail ? { status: 503, json: { message: "No disponible" } } : { json: { projects, nextCursor: null } });
    }
    const payload = onRead?.(pathname) ?? {
      "/api/auth/me": { user: { id: 1, firstName: "Admin", lastName: "Prueba", email: "admin@example.test", role: "admin", status: "active" } },
      "/api/admin/dashboard-metrics": { metrics: { requests: { total: 18 } } },
      "/api/admin/dashboard-overview": { overview: { recentActivity: [], newRequests: [] } },
      "/api/project-requests/review-queue": { projectRequests: requests, nextCursor: null },
      "/api/admin/assignees": { assignees },
      "/api/admin/quotes/clients": { clients: [], nextCursor: null },
      "/api/geoapify/address-suggestions": { suggestions: [] },
    }[pathname];
    if (!payload) errors.push(`Lectura no prevista: ${pathname}`);
    return route.fulfill({ status: payload ? 200 : 404, json: payload || {} });
  });
  context.after(async () => { await session.close(); assert.deepEqual(errors, []); });
  await page.goto(`${origin}/gestion-proyectos`);
  await page.getByRole("heading", { name: "Gestión de proyectos", exact: true }).waitFor({ timeout: NAVIGATION_TIMEOUT_MS });
  if (!hold) await page.getByText(fail ? "No se pudieron cargar los proyectos" : projects.length ? projects[0].name : "No hay proyectos", { exact: true }).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** Espera la geometría final del sidebar sin eliminar sus animaciones. */
async function setSidebar(page, width, expanded) {
  if (width < 768) return;
  const toggle = page.locator('aside[aria-label="Navegación lateral"]:visible').getByRole("button", { name: /^(Contraer|Expandir) navegación lateral$/ });
  if (await toggle.getAttribute("aria-expanded") !== String(expanded)) await toggle.click();
  await page.waitForFunction((expected) => {
    const rail = [...document.querySelectorAll('aside[aria-label="Navegación lateral"]')].find((element) => element.getClientRects().length);
    return Math.abs(rail.getBoundingClientRect().width - expected) < 0.5;
  }, expanded ? (width >= 1024 ? 312 : 234) : 76);
}

for (const theme of ["light", "dark"]) {
  test(`Gestión ${theme}: responsive, sidebar, indicadores y scroll interno con contenido extenso`, async (context) => {
    const longProjects = PROJECTS.map((project) => ({ ...project, name: `${project.name} con una descripción extensa`, client: { ...project.client, name: "Cliente con un nombre completo muy extenso" } }));
    const page = await openPage(context, { theme, projects: longProjects });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), theme === "dark");
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 1200 });
      for (const expanded of width < 768 ? [false] : [false, true]) {
        await setSidebar(page, width, expanded);
        const result = await page.evaluate(() => {
          const content = document.querySelector("main > div > .overflow-y-auto");
          const table = document.querySelector("table");
          const viewport = table.parentElement;
          const controls = [...document.querySelectorAll('[data-selection-footer] button')].map((element) => element.getBoundingClientRect());
          return {
            document: document.documentElement.scrollWidth - innerWidth,
            content: content.scrollWidth - content.clientWidth,
            columns: [...table.querySelectorAll("thead th")].map((cell) => cell.getBoundingClientRect().width),
            rows: table.querySelectorAll("tbody tr").length,
            rowHeights: [...table.querySelectorAll("tbody tr")].map((row) => row.getBoundingClientRect().height),
            headerHeight: table.querySelector("thead").getBoundingClientRect().height,
            internalScroll: viewport.scrollWidth > viewport.clientWidth,
            controlsInside: controls.every((rect) => rect.left >= 0 && rect.right <= innerWidth),
            metricRows: [...document.querySelectorAll('[aria-label="Indicadores de proyectos"] article')].map((article) => article.getBoundingClientRect().top),
          };
        });
        assert.equal(result.document, 0, `${width}px, sidebar ${expanded}: documento`);
        assert.equal(result.content, 0, `${width}px, sidebar ${expanded}: shell`);
        assert.equal(result.rows, 10);
        assert.equal(result.headerHeight, 49);
        assert.ok(result.rowHeights.every((height) => height === 68), `${width}px: altura de filas`);
        assert.ok(result.columns.every((value, index) => value >= [48, 155, 184, 300, 117, 117, 172][index] - 0.1));
        assert.equal(result.controlsInside, true);
        if (width < 768) assert.equal(new Set(result.metricRows).size, 4);
        if (width === 1024 && !expanded || width >= 1280) assert.equal(new Set(result.metricRows).size, 1, `${width}px: cuatro indicadores en una fila`);
        if (width <= 1024 || (width === 1280 && expanded)) assert.equal(result.internalScroll, true);
        if (process.env.ARCA_PROJECT_CAPTURE_DIR && [375, 1024, 1440].includes(width)) {
          await mkdir(process.env.ARCA_PROJECT_CAPTURE_DIR, { recursive: true });
          await page.evaluate(() => document.querySelector("main > div > .overflow-y-auto").scrollTop = 0);
          await page.setViewportSize({ width, height: width < 768 ? 1600 : 1280 });
          await page.mouse.move(width - 1, 0);
          // La captura espera las transiciones existentes; no desactiva animaciones.
          await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running" || animation.effect.getTiming().iterations === Infinity));
          await page.screenshot({ path: join(process.env.ARCA_PROJECT_CAPTURE_DIR, `management-${width}-${theme}-${expanded ? "expanded" : "collapsed"}.png`) });
          await page.setViewportSize({ width, height: 1200 });
        }
        const select = page.getByRole("checkbox", { name: `Seleccionar ${longProjects[0].name}`, exact: true });
        await select.check();
        assert.equal(await page.getByRole("button", { name: "Archivar", exact: true }).isDisabled(), true);
        assert.equal(await page.locator('[data-selection-footer]').evaluate((footer) => {
          const elements = [footer, ...footer.querySelectorAll("button")];
          return elements.every((element) => {
            const rect = element.getBoundingClientRect();
            return rect.left >= 0 && rect.right <= innerWidth;
          }) && document.documentElement.scrollWidth === innerWidth;
        }), true, `${width}px: footer con selección`);
        await select.uncheck();
      }
    }
    const metrics = page.locator('[aria-label="Indicadores de proyectos"] article strong');
    assert.deepEqual(await metrics.allTextContents(), ["12", "3", "3", "18"]);
    await page.setViewportSize({ width: 375, height: 1200 });
    const viewport = page.locator("table").locator("..");
    await viewport.evaluate((element) => element.scrollLeft = element.scrollWidth);
    assert.ok(await viewport.evaluate((element) => element.scrollLeft > 0));
    assert.equal(await page.getByRole("button", { name: `Editar ${longProjects[0].name}`, exact: true }).isDisabled(), true);
  });
}

test("Gestión: filtros, selección, paginación, foco y navegación existentes sin mutaciones", async (context) => {
  const page = await openPage(context);
  assert.equal(await page.getByText("Laura Rivas", { exact: true }).count(), 10);
  assert.equal(await page.getByRole("textbox", { name: "Responsables de Proyecto 1", exact: true }).isEnabled(), true);
  assert.equal(await page.getByRole("textbox", { name: "Responsables de Proyecto 2. Asignación deshabilitada", exact: true }).isDisabled(), true);
  await page.getByRole("checkbox", { name: "Seleccionar Proyecto 1", exact: true }).check();
  await page.getByText("1 de 10 seleccionados", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Archivar", exact: true }).isDisabled(), true);
  await page.getByRole("button", { name: "Ir a la página siguiente de proyectos", exact: true }).click();
  await page.getByText("0 de 2 seleccionados", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Ir a la página anterior de proyectos", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Buscar proyectos", exact: true });
  await search.fill("Proyecto 12");
  await page.getByText("0 de 1 seleccionados", { exact: true }).waitFor();
  await search.fill("sin coincidencias");
  await page.getByText("No hay coincidencias", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Quitar filtros", exact: true }).click();
  await page.getByRole("button", { name: "Filtrar proyectos por status", exact: true }).click();
  await page.locator(".admin-active-projects__filter-menu button").filter({ hasText: "Finalizado" }).click();
  await page.keyboard.press("Escape");
  await page.getByText("0 de 3 seleccionados", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Quitar filtros", exact: true }).click();
  const create = page.getByRole("button", { name: "Nuevo", exact: true });
  await create.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(`${origin}/dashboard-arquitecto/nuevo-proyecto`);
  await page.getByRole("heading", { name: "Nuevo Proyecto", exact: true }).waitFor();
});

test("Nuevo Proyecto: Guardar y continuar exige los asteriscos, Guardar y salir conserva el borrador parcial", async (context) => {
  const clients = [{ id: 7, name: "María Parra" }];
  const writes = [];
  const page = await openPage(context, {
    onRead(pathname) {
      if (pathname === "/api/admin/quotes/clients") return { clients, nextCursor: null };
      return undefined;
    },
    async onMutation({ pathname, body }) {
      assert.equal(pathname, "/api/admin/projects/drafts");
      writes.push(body);
      return { status: 201, json: {
        projectId: 420,
        configuration: { ...body.general, name: body.name, clientId: body.clientId,
          client: clients[0], assignees: [], status: "draft", editable: true,
          stages: [], milestones: [], warranties: [] },
      } };
    },
  });
  await page.getByRole("button", { name: "Nuevo", exact: true }).click();
  await page.getByRole("textbox", { name: "Nombre del proyecto" }).fill("Borrador incompleto");
  const client = page.getByRole("combobox", { name: "Cliente del proyecto" });
  await client.fill("María");
  await page.getByText("María Parra", { exact: true }).click();

  await page.getByRole("button", { name: "Guardar y continuar" }).click();
  assert.equal(writes.length, 0, "no debe crear el proyecto ni avanzar con campos requeridos vacíos");
  for (const message of [
    "Asigna al menos un responsable.", "Selecciona el tipo de proyecto.",
    "Indica el área general.", "Indica el área de construcción.",
    "Indica una ubicación de al menos 5 caracteres.", "Describe la zonificación.",
  ]) {
    await page.getByText(message, { exact: true }).waitFor();
  }
  assert.match(page.url(), /\/nuevo-proyecto$/);
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "¿Deseas salir del proyecto?" });
  await dialog.getByText("Si optas por salir sin cancelar, se guardará el progreso de tu proyecto y se almacenará en Drafts, permitiéndote retomarlo más tarde.", { exact: true }).waitFor();
  assert.equal(await dialog.getByRole("button", { name: "Volver" }).isVisible(), true);
  await dialog.getByRole("button", { name: "Guardar y salir" }).click();
  await page.waitForURL(`${origin}/gestion-proyectos`);
  assert.equal(writes.length, 1, "se permite crear un solo borrador parcial");
  assert.deepEqual({ name: writes[0].name, clientId: writes[0].clientId }, {
    name: "Borrador incompleto", clientId: 7,
  });
  assert.equal(writes[0].general.generalArea, null);
  assert.deepEqual(writes[0].general.assigneeIds, []);
});

test("Nuevo Proyecto: valida, conserva errores y crea un solo borrador antes de continuar por las etapas", async (context) => {
  const clients = [{ id: 7, name: "María Parra" }];
  const assignees = [{ id: 9, name: "Sofía Tapia", roleCode: "architect", roleName: "Arquitecta" }];
  const longAssignee = { id: 10, name: "Sebastián Adrián Villanueva de la Fuente", roleCode: "architect", roleName: "Arquitecto" };
  const suffix = "/api/admin/projects/420/configuration";
  const writes = [];
  let configuration;
  const storedFiles = [];
  const page = await openPage(context, {
    theme: process.env.ARCA_CONFIGURATION_CAPTURE ? "dark" : "light",
    viewport: { width: 1440, height: 1050 },
    assignees: [...assignees, longAssignee],
    onRead(path) {
      if (path === "/api/admin/quotes/clients") return { clients, nextCursor: null };
      if (path === "/api/geoapify/address-suggestions") return { suggestions: [
        { formattedAddress: "Calle 78, Maracaibo", latitude: 10.6652778, longitude: -71.5958333, placeId: "place-78" },
      ] };
      if (path === suffix) return { configuration };
      if (path === `${suffix}/files`) return { files: storedFiles, folders: [] };
      return undefined;
    },
    async onMutation({ pathname, body }) {
      writes.push({ pathname, body });
      if (pathname === "/api/admin/projects/drafts") {
        if (writes.length === 1) return { status: 400, json: {
          code: "VALIDATION_ERROR", message: "Revisa los datos.", fields: { "body.general.generalArea": "Corrige el área general." },
        } };
        configuration = {
          ...body.general, name: body.name, client: clients[0], clientId: body.clientId, assignees, id: 420,
          status: "draft", editable: true, stages: [], milestones: [], warranties: [],
        };
        return { status: 201, json: { projectId: 420, configuration } };
      }
      if (pathname === `${suffix}/general`) {
        configuration = { ...configuration, ...body };
        return { json: { configuration } };
      }
      if (pathname === `${suffix}/tracking`) {
        configuration = { ...configuration, ...body, stages: body.stages.map((stage) => ({ ...stage, id: 32 })) };
        return { json: { configuration } };
      }
      if (pathname === `${suffix}/files`) {
        assert.match(body.toString(), /^%PDF-/);
        const file = { id: 81, folderId: null, size: body.length, name: "propuesta.pdf", fileType: "pdf", version: 1 };
        storedFiles.push(file);
        return { status: 201, json: { file } };
      }
      if (pathname === `${suffix}/warranties`) {
        configuration = { ...configuration, warranties: body.warranties.map((warranty) => ({ ...warranty, id: 27 })) };
        return { json: { configuration } };
      }
      assert.equal(pathname, `${suffix}/finalize`);
      return { json: { configuration: { ...configuration, status: "pending", editable: false } } };
    },
  });
  await page.getByRole("button", { name: "Nuevo", exact: true }).click();
  const name = page.getByRole("textbox", { name: "Nombre del proyecto" });
  const save = page.getByRole("button", { name: "Guardar y continuar" });
  await save.click();
  assert.equal(await name.getAttribute("aria-invalid"), "true");
  assert.equal(await page.getByRole("button", { name: "Gestión de archivos", exact: true }).isDisabled(), true);
  assert.equal(writes.length, 0);
  await name.fill("  Casa   Lago ");
  const client = page.getByRole("combobox", { name: "Cliente del proyecto" });
  await client.fill("María");
  await client.press("Enter");
  assert.equal(writes.length, 0);
  await page.getByText("María Parra", { exact: true }).click();
  await page.getByLabel("Responsables del proyecto", { exact: true }).fill("Sofía");
  await page.getByText("Sofía Tapia", { exact: true }).click();
  const people = page.getByLabel("Responsables del proyecto", { exact: true });
  await people.fill("Sebastián");
  await people.press("Enter");
  const remove = page.getByRole("button", { name: `Quitar ${longAssignee.name}`, exact: true });
  await remove.waitFor();
  await page.setViewportSize({ width: 360, height: 812 });
  const chip = await remove.boundingBox();
  assert.ok(chip.x >= 0 && chip.x + chip.width < 360);
  await remove.click();
  await remove.waitFor({ state: "detached" });
  await page.setViewportSize({ width: 1440, height: 1050 });
  const projectType = page.getByRole("button", { name: "Tipo de proyecto", exact: true });
  await projectType.press("ArrowDown");
  const typeMenu = page.getByRole("menu", { name: "Tipo de proyecto" });
  await typeMenu.getByRole("menuitemradio", { name: "Residencial" }).waitFor();
  await page.keyboard.press("Escape");
  await typeMenu.waitFor({ state: "detached" });
  assert.equal(await projectType.evaluate((node) => document.activeElement === node), true);
  await projectType.press("Enter");
  await typeMenu.getByRole("menuitemradio", { name: "Residencial" }).focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await typeMenu.waitFor({ state: "detached" });
  assert.match(await projectType.textContent(), /Stand publicitario/);
  const generalArea = page.getByRole("textbox", { name: /^Área general/ });
  await projectType.press("Enter");
  await typeMenu.getByRole("menuitemradio", { name: "Stand publicitario" }).focus();
  await page.keyboard.press("Tab");
  await typeMenu.waitFor({ state: "detached" });
  assert.equal(await generalArea.evaluate((node) => document.activeElement === node), true);
  await generalArea.fill("0");
  await save.click();
  assert.equal(await generalArea.getAttribute("aria-invalid"), "true");
  assert.equal(writes.length, 0);
  await generalArea.fill("200,50");
  await page.getByRole("textbox", { name: /^Área de construcción/ }).fill("80");
  await page.getByLabel("Ubicación del proyecto").fill("Calle 78");
  await page.getByRole("option", { name: "Calle 78, Maracaibo" }).click();
  assert.equal(await page.getByLabel("Coordenadas del proyecto").inputValue(), "10.6652778, -71.5958333");
  await page.getByLabel("Zonificación").fill("Sala y cocina");
  if (process.env.ARCA_CONFIGURATION_CAPTURE) {
    await setSidebar(page, 1440, false);
    await page.screenshot({ path: process.env.ARCA_CONFIGURATION_CAPTURE });
  }
  await page.getByRole("button", { name: "Vista previa", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Vista previa" });
  await preview.getByText(/Casa\s+Lago/).waitFor();
  assert.equal(writes.length, 0);
  await page.keyboard.press("Escape");
  await preview.waitFor({ state: "detached" });
  await save.click();
  await page.getByText("Corrige el área general.", { exact: true }).waitFor();
  assert.equal(await generalArea.inputValue(), "200,50");
  await save.evaluate((button) => { button.click(); button.click(); });
  await page.waitForURL(`${origin}/dashboard-arquitecto/nuevo-proyecto/420?etapa=tracking`);
  assert.equal(writes.length, 2, "solo un POST por intento, incluido el rechazado");
  assert.deepEqual(
    { ...writes[1].body, general: { ...writes[1].body.general } },
    { name: "Casa Lago", clientId: 7, general: {
      assigneeIds: [9], conditions: null, constructionArea: 80, equipment: null, formattedAddress: "Calle 78, Maracaibo",
      generalArea: 200.5, latitude: 10.6652778, longitude: -71.5958333, location: "Calle 78, Maracaibo",
      procedures: null, projectType: "advertising_stand", providerPlaceId: "place-78", zoning: "Sala y cocina",
    } },
  );
  await page.getByRole("button", { name: "Información general", exact: true }).click();
  assert.equal(await name.inputValue(), "Casa Lago");
  assert.equal(await page.getByText("María Parra", { exact: true }).isVisible(), true);
  assert.equal(await page.getByText("Sofía Tapia", { exact: true }).isVisible(), true);
  await save.click();
  await save.click();
  await page.getByText("Agrega al menos una fase al proyecto.", { exact: true }).waitFor();
  assert.match(page.url(), /etapa=tracking$/, "no avanza sin fases");
  await page.getByRole("button", { name: "Agregar Fase" }).click();
  await page.getByRole("textbox", { name: /^Fase 1/ }).fill("Diseño");
  const progress = page.getByRole("textbox", { name: "Progreso General del proyecto" });
  assert.match(await progress.inputValue(), /^0%/);
  await page.getByRole("button", { name: "Estado de fase 1", exact: true }).click();
  await page.getByRole("menu", { name: "Estado" }).getByRole("menuitemradio", { name: "Finalizado" }).click();
  assert.match(await progress.inputValue(), /^100%/, "el progreso se calcula al terminar una fase");
  assert.equal(await page.getByRole("button", { name: "Quitar fase 1" }).count(), 0,
    "Figma mantiene la primera fase sin botón de eliminación");
  await page.getByRole("button", { name: "Agregar Fase" }).click();
  assert.equal(await page.getByRole("button", { name: "Quitar fase 2" }).count(), 1,
    "solo las fases adicionales presentan el x-mark");
  assert.match(await progress.inputValue(), /^100%/, "una fila vacía todavía no cuenta como fase");
  await page.getByRole("textbox", { name: /^Fase 2/ }).fill("Ejecución");
  assert.match(await progress.inputValue(), /^50%/, "agregar una fase planificada recalcula el avance");
  await page.getByRole("button", { name: "Quitar fase 2" }).click();
  assert.equal(await page.getByRole("textbox", { name: /^Fase 2/ }).count(), 0);
  assert.match(await progress.inputValue(), /^100%/, "quitar la fase devuelve el avance correcto");
  await page.getByRole("button", { name: "Estado de fase 1", exact: true }).click();
  await page.getByRole("menu", { name: "Estado" }).getByRole("menuitemradio", { name: "Pendiente" }).click();
  await page.getByRole("button", { name: "Agregar Hito" }).click();
  await page.getByRole("textbox", { name: "Hito 1", exact: true }).fill("Revisión inicial");
  await page.getByRole("button", { name: "Quitar hito 1" }).click();
  assert.equal(await page.getByRole("textbox", { name: "Hito 1", exact: true }).count(), 0);
  await save.click();
  await page.getByText("Revisa los campos señalados en Seguimiento antes de continuar.", { exact: true }).waitFor();
  assert.match(page.url(), /etapa=tracking$/, "no avanza con fechas obligatorias sin seleccionar");
  // El calendario compartido usa el mes visible al abrir; se fija la fecha para que la
  // prueba no dependa del día en que se ejecute.
  await page.clock.setFixedTime(new Date("2026-12-04T12:00:00"));
  await page.getByRole("button", { name: /^Tiempo estimado de fase 1: Indefinido/ }).click();
  const stageDates = page.getByRole("dialog", { name: "Seleccionar intervalo de fechas" });
  const calendarPosition = await stageDates.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return { top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right,
      viewportHeight: window.innerHeight, viewportWidth: document.documentElement.clientWidth };
  });
  assert.ok(calendarPosition.top >= 0 && calendarPosition.bottom <= calendarPosition.viewportHeight + 1,
    "el calendario debe estar completamente dentro de la altura visible");
  assert.ok(calendarPosition.left >= 0 && calendarPosition.right <= calendarPosition.viewportWidth + 1,
    "el calendario debe estar completamente dentro del ancho visible");
  await stageDates.getByRole("button", { name: "viernes, 4 de diciembre de 2026" }).click();
  await stageDates.getByRole("button", { name: "jueves, 10 de diciembre de 2026" }).click();
  await stageDates.getByRole("button", { name: "Seleccionar" }).click();
  await stageDates.waitFor({ state: "detached" });
  assert.match(await page.getByRole("button", { name: /^Tiempo estimado de fase 1:/ }).innerText(), /4 Dic 2026.*10 Dic 2026/);
  await save.click();
  await page.getByRole("heading", { name: "Gestión de archivos", exact: true }).waitFor({ state: "attached" });
  const files = page.getByRole("region", { name: "Gestión de archivos", exact: true });
  await files.getByRole("button", { name: "Nuevo", exact: true }).click();
  const upload = page.getByRole("dialog", { name: "Nuevo archivo" });
  await upload.locator('input[type="file"]').setInputFiles({
    name: "propuesta.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
  });
  await upload.getByRole("button", { name: "Confirmar", exact: true }).click();
  await files.getByRole("link", { name: "Abrir propuesta.pdf en una pestaña nueva" }).waitFor();
  await save.click();
  await page.waitForURL(`${origin}/dashboard-arquitecto/nuevo-proyecto/420?etapa=warranties`);
  await page.reload();
  await page.getByRole("button", { name: "Agregar garantía" }).click();
  await page.getByLabel("Producto").fill("Equipo");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  const cancel = page.getByRole("dialog", { name: "¿Deseas salir del proyecto?" });
  await cancel.waitFor();
  await page.keyboard.press("Escape");
  await cancel.waitFor({ state: "hidden" });
  assert.equal(await page.getByLabel("Producto").inputValue(), "Equipo");
  await page.getByLabel("Modelo").fill("Modelo A");
  await page.getByLabel("Código").fill("ID-27");
  await page.getByLabel("Fecha de inicio").fill("2026-12-04");
  await page.getByLabel("Fecha de servicio").fill("2026-12-05");
  await page.getByLabel("Fecha de finalización y último servicio").fill("2026-12-06");
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await page.waitForURL(`${origin}/gestion-proyectos`);
  assert.deepEqual(writes.map((entry) => entry.pathname), [
    "/api/admin/projects/drafts", "/api/admin/projects/drafts",
    `${suffix}/general`, `${suffix}/tracking`, `${suffix}/files`, `${suffix}/warranties`, `${suffix}/finalize`,
  ]);
});

test("Seguimiento: muestra únicamente avance automático según estados y cantidad de fases", async (context) => {
  const endpoint = "/api/admin/projects/420/configuration";
  const trackingUrl = `${origin}/dashboard-arquitecto/nuevo-proyecto/420?etapa=tracking`;
  const draft = { ...PROJECTS[0], id: 420, name: "Casa en borrador", status: "draft" };
  let configuration = {
    ...draft, editable: true, clientId: draft.client.id, milestones: [], warranties: [],
    stages: ["Diseño", "Obra", "Entrega"].map((name, index) => ({
      id: index + 1, name, status: index === 0 ? "in_process" : "pending",
      progress: null, startDate: "2026-12-04", endDate: "2026-12-10",
    })),
  };
  const writes = [];
  const page = await openPage(context, {
    viewport: { width: 375, height: 812 },
    onRead: (path) => {
      if (path === endpoint) return { configuration };
      if (path === `${endpoint}/files`) return { files: [], folders: [] };
    },
    onMutation({ pathname, body }) {
      assert.equal(pathname, `${endpoint}/tracking`);
      writes.push(body);
      configuration = { ...configuration, ...body };
      return { json: { configuration } };
    },
  });
  await page.goto(trackingUrl);
  const overallProgress = page.getByRole("textbox", { name: "Progreso General del proyecto" });
  const save = page.getByRole("button", { name: "Guardar y continuar" });
  assert.equal(await overallProgress.inputValue(), "17% de avance");
  assert.equal(await page.getByRole("spinbutton", { name: "Avance (%)" }).count(), 0,
    "el avance por fase es automático y no debe permitir edición manual");
  await page.getByRole("button", { name: "Estado de fase 1", exact: true }).click();
  await page.getByRole("menu", { name: "Estado" }).getByRole("menuitemradio", { name: "Finalizado" }).click();
  assert.equal(await overallProgress.inputValue(), "33% de avance");
  await save.click();
  await page.waitForURL(/etapa=files$/);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].stages[0].status, "finished");
  await page.goto(trackingUrl);
  assert.equal(await page.getByRole("spinbutton", { name: "Avance (%)" }).count(), 0);
  await page.getByRole("button", { name: "Quitar fase 3" }).click();
  assert.equal(await overallProgress.inputValue(), "50% de avance");
});

test("Archivos de Nuevo Proyecto: busca por carpeta, sube al destino elegido y conserva el ámbito al cambiar de proyecto", async (context) => {
  const projects = [
    { ...PROJECTS[0], id: 420, name: "Borrador archivos", status: "draft" },
    { ...PROJECTS[1], id: 421, name: "Borrador ajeno", status: "draft" },
  ];
  const [current, other] = projects;
  const endpoint = (id) => `/api/admin/projects/${id}/configuration`;
  const folders = [
    { id: 10, parentId: null, name: "Renders e imágenes", systemKey: "renders" },
    { id: 11, parentId: 10, name: "Imágenes", systemKey: "renders.images" },
    { id: 12, parentId: 11, name: "Ejecución", stageId: 7 },
    { id: 13, parentId: null, name: "Documentos", systemKey: "documents" },
  ];
  const files = [
    { id: 21, folderId: 12, name: "fachada.png", version: 1, versionId: 33,
      extension: "png", fileType: "image/png", size: 42, createdAt: "2026-12-01", uploadedBy: "Ana" },
    { id: 22, folderId: 13, name: "acta.pdf", version: 1, versionId: 34 },
  ];
  const writes = [];
  const page = await openPage(context, {
    projects, theme: "dark",
    onRead: (path) => {
      if (path === endpoint(current.id)) return { configuration: { ...current, editable: true } };
      if (path === endpoint(other.id)) return { configuration: { ...other, editable: true } };
      if (path === `${endpoint(current.id)}/files`) return { folders, files };
      if (path === `${endpoint(other.id)}/files`) return { folders: [{ id: 61, parentId: null, name: "Documentos del otro" }], files: [] };
    },
    onMutation: ({ pathname, query, body }) => {
      if (pathname === `${endpoint(current.id)}/folders`) {
        assert.deepEqual(body, { name: "Capturas", parentId: 12 });
        const folder = { id: 14, parentId: body.parentId, name: body.name };
        folders.push(folder);
        return { status: 201, json: { folder } };
      }
      writes.push({ pathname, folderId: query.get("folderId") });
      assert.equal(pathname, `${endpoint(current.id)}/files`);
      assert.equal(query.get("folderId"), "12");
      assert.match(body.toString(), /^%PDF-/);
      const file = { id: 23, folderId: 12, name: "detalle.pdf", version: 1, versionId: 35 };
      files.push(file);
      return { status: 201, json: { file } };
    },
  });
  const go = (id) => page.goto(`${origin}/dashboard-arquitecto/nuevo-proyecto/${id}?etapa=files`);
  await go(current.id);
  const section = page.getByRole("region", { name: "Gestión de archivos", exact: true });
  if (process.env.ARCA_CONFIGURATION_FILES_CAPTURE) {
    await setSidebar(page, 1440, false);
    await section.getByText("No se han subido archivos").waitFor();
    await page.screenshot({ path: process.env.ARCA_CONFIGURATION_FILES_CAPTURE, fullPage: true });
  }
  const folderSearch = section.getByRole("textbox", { name: "Buscar carpeta" });
  await folderSearch.fill("ejecución");
  const execution = section.getByRole("button", { name: "Ejecución", exact: true });
  await execution.click();
  assert.equal(await execution.getAttribute("aria-current"), "true");
  assert.equal(await section.getByRole("button", { name: "Documentos", exact: true }).count(), 0);
  assert.equal(await section.getByRole("link", { name: /Abrir fachada.png/ }).count(), 1);
  assert.equal(await section.getByRole("link", { name: /Abrir acta.pdf/ }).count(), 0);
  assert.equal(await section.getByRole("columnheader", { name: "Fecha" }).count(), 1);
  const fileSearch = section.getByRole("textbox", { name: "Buscar archivo", exact: true });
  await fileSearch.fill("inexistente");
  await section.getByText("No se encontraron archivos").waitFor();
  await fileSearch.clear();

  for (const width of [1440, 900, 375]) {
    await page.setViewportSize({ width, height: 1024 });
    const layout = await section.locator(".project-configuration-files").evaluate((element) => ({
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
      columns: getComputedStyle(element).gridTemplateColumns.split(" ").length,
    }));
    assert.equal(layout.pageOverflow, 0, `${width}px: el scroll permanece dentro de la tabla`);
    if (width === 1440) assert.equal(layout.columns, 2);
    if (width === 375) assert.equal(layout.columns, 1);
  }
  await section.getByRole("button", { name: "Nuevo", exact: true }).click();
  const upload = page.getByRole("dialog", { name: "Nuevo archivo" });
  await upload.locator('input[type="file"]').setInputFiles({
    name: "detalle.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
  });
  await upload.getByRole("button", { name: "Confirmar", exact: true }).click();
  await section.getByRole("link", { name: /Abrir detalle.pdf/ }).waitFor();
  assert.equal(writes.length, 1);
  await upload.waitFor({ state: "detached" });
  await section.getByRole("button", { name: "Nueva carpeta", exact: true }).click();
  const folderDialog = page.getByRole("dialog", { name: "Nueva carpeta" });
  await folderDialog.getByRole("textbox", { name: /^Nombre de la carpeta/ }).fill("Capturas");
  await folderDialog.getByRole("button", { name: "Crear", exact: true }).click();
  await folderDialog.waitFor({ state: "detached" });
  const createdFolder = section.getByRole("button", { name: "Capturas", exact: true });
  await createdFolder.waitFor();
  assert.equal(await createdFolder.getAttribute("aria-current"), "true");

  await go(other.id);
  await section.getByRole("button", { name: "Documentos del otro", exact: true }).waitFor();
  assert.equal(await section.getByRole("button", { name: "Ejecución", exact: true }).count(), 0);
  assert.equal(await section.getByRole("link", { name: /Abrir fachada.png|Abrir detalle.pdf/ }).count(), 0);
});

test("Gestión: carga, vacío y error conservan su contexto y acción de reintento", async (context) => {
  const loading = await openPage(context, { hold: true });
  assert.equal(await loading.getByText("Cargando proyectos", { exact: true }).count(), 1);
  const empty = await openPage(context, { projects: [] });
  assert.equal(await empty.getByText("No hay proyectos", { exact: true }).count(), 1);
  const error = await openPage(context, { fail: true });
  const request = error.waitForRequest((request) => new URL(request.url()).pathname === "/api/projects");
  await error.getByRole("button", { name: "Reintentar", exact: true }).click();
  await request;
});

test("Gestión: salir guarda todas las secciones modificadas y el lápiz reabre el borrador", async (context) => {
  const draft = { ...PROJECTS[0], id: 420, name: "Casa en borrador", status: "draft" };
  let configuration = { ...draft, editable: true, clientId: draft.client.id };
  const writes = [];
  const page = await openPage(context, {
    projects: [draft, ...PROJECTS.slice(1)],
    onRead: (path) => path === "/api/admin/projects/420/configuration" ? { configuration } : undefined,
    onMutation({ pathname, body }) {
      writes.push(pathname);
      if (writes.length === 2) return { status: 503, json: { message: "Seguimiento no disponible." } };
      assert.match(pathname, /\/configuration\/(general|tracking)$/);
      configuration = { ...configuration, ...body };
      return { json: { configuration } };
    },
  });
  const edit = page.getByRole("button", { name: "Editar Casa en borrador", exact: true });
  await edit.click();
  const cancel = page.getByRole("button", { name: "Cancelar", exact: true });
  const alert = page.getByRole("dialog", { name: "¿Deseas salir del proyecto?" });
  await cancel.click();
  await alert.getByRole("button", { name: "Salir", exact: true }).click();
  await page.waitForURL(`${origin}/gestion-proyectos`);
  assert.equal(writes.length, 0);
  await edit.click();
  const name = page.getByRole("textbox", { name: "Nombre del proyecto" });
  await name.fill("Nombre local");
  await page.getByRole("button", { name: "Seguimiento", exact: true }).click();
  await page.getByRole("button", { name: "Agregar fase" }).click();
  await page.getByRole("textbox", { name: /^Fase 1/ }).fill("Diseño");
  await cancel.click();
  await alert.getByRole("button", { name: "Guardar y salir", exact: true }).click();
  await alert.getByRole("alert").getByText(/Seguimiento no disponible/).waitFor();
  assert.match(page.url(), /\/420\?etapa=tracking$/);
  await alert.getByRole("button", { name: "Guardar y salir", exact: true }).click();
  await page.waitForURL(`${origin}/gestion-proyectos`);
  assert.deepEqual(writes, [
    "/api/admin/projects/420/configuration/general",
    "/api/admin/projects/420/configuration/tracking",
    "/api/admin/projects/420/configuration/tracking",
  ]);
  await edit.click();
  assert.equal(await name.inputValue(), "Nombre local");
  await page.getByRole("button", { name: "Seguimiento", exact: true }).click();
  assert.equal(await page.getByRole("textbox", { name: /^Fase 1/ }).inputValue(), "Diseño");
  assert.equal(configuration.status, "draft");
});

test("Nuevo Proyecto: Atrás muestra el aviso y guarda un único borrador antes de salir", async (context) => {
  const client = { id: 7, name: "María Parra" };
  const response = deferred();
  const writes = [];
  const page = await openPage(context, {
    viewport: { width: 375, height: 812 }, theme: "dark",
    onRead: (path) => path === "/api/admin/quotes/clients" ? { clients: [client] } : undefined,
    onMutation: async ({ pathname, body }) => {
      assert.equal(pathname, "/api/admin/projects/drafts");
      writes.push(body);
      await response.promise;
      return { status: 201, json: { projectId: 420, configuration: {
        ...body.general, id: 420, name: body.name, clientId: body.clientId, client, editable: true, status: "draft",
      } } };
    },
  });
  await page.getByRole("button", { name: "Nuevo", exact: true }).click();
  const name = page.getByRole("textbox", { name: "Nombre del proyecto" });
  await name.fill("Casa para retomar");
  const alert = page.getByRole("dialog", { name: "¿Deseas salir del proyecto?" });
  await page.evaluate(() => history.back());
  await alert.getByRole("button", { name: "Guardar y salir", exact: true }).click();
  await alert.getByRole("alert").getByText("Selecciona un cliente existente.").waitFor();
  assert.equal(writes.length, 0);
  await alert.getByRole("button", { name: "Volver" }).click();
  await alert.waitFor({ state: "hidden" });
  const clients = page.getByRole("combobox", { name: "Cliente del proyecto" });
  await clients.fill("María");
  await page.getByText("María Parra", { exact: true }).click();
  await page.evaluate(() => history.back());
  const back = alert.getByRole("button", { name: "Volver" });
  await back.waitFor();
  assert.equal(await back.evaluate((node) => document.activeElement === node), true);
  const bounds = await alert.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 375);
  const save = alert.getByRole("button", { name: "Guardar y salir", exact: true });
  await save.evaluate((button) => { button.click(); button.click(); });
  await alert.getByRole("button", { name: "Guardando…" }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await alert.isVisible(), true);
  assert.match(page.url(), /\/nuevo-proyecto$/);
  response.resolve();
  await page.waitForURL(`${origin}/gestion-proyectos`);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].clientId, client.id);
  assert.equal(writes[0].name, "Casa para retomar");
});

test("Nuevo Proyecto: muestra el loader compartido al abrir Seguimiento y al cargar archivos", async (context) => {
  const draft = { ...PROJECTS[0], id: 420, name: "Casa en borrador", status: "draft" };
  const configuration = deferred();
  const files = deferred();
  const page = await openPage(context, { theme: "dark", viewport: { width: 375, height: 812 } });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const endpoint = "**/api/admin/projects/420/configuration";
  await page.route(endpoint, async (route) => route.fulfill({ json: await configuration.promise }));
  await page.route(`${endpoint}/files`, async (route) => route.fulfill({ json: await files.promise }));

  await page.goto(`${origin}/dashboard-arquitecto/nuevo-proyecto/420?etapa=tracking`);
  const draftLoader = page.locator('[data-skeleton-preset="projectConfiguration"]');
  await draftLoader.locator(".project-tracking-fields").first().waitFor();
  assert.equal(await draftLoader.locator(".project-configuration-steps > div").count(), 4);
  assert.equal(await draftLoader.locator(".skeleton-shimmer").first().evaluate((element) => getComputedStyle(element).animationName), "none");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);

  configuration.resolve({ configuration: { ...draft, editable: true, clientId: draft.client.id } });
  await page.getByRole("heading", { name: "Fases del Proyecto" }).waitFor();
  await draftLoader.waitFor({ state: "detached" });

  await page.getByRole("button", { name: "Gestión de archivos", exact: true }).click();
  const fileLoader = page.locator('[data-skeleton-preset="projectConfigurationFiles"]');
  await fileLoader.waitFor();
  const fileSearch = page.getByRole("textbox", { name: "Buscar archivo" });
  assert.equal(await fileSearch.isDisabled(), true);
  assert.equal(await page.getByRole("button", { name: "Nueva carpeta" }).isDisabled(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);

  files.resolve({ files: [], folders: [] });
  await page.getByText("No se han subido archivos").waitFor();
  await fileLoader.waitFor({ state: "detached" });
  assert.equal(await fileSearch.isEnabled(), true);
});

/** Crea una respuesta controlable para observar pending, duplicados y orden de actualización. */
function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

/** Abre el menú de fila y devuelve el locator del menú en portal. */
async function openRowMenu(page, projectName) {
  await page.getByRole("button", { name: `Más opciones de ${projectName}`, exact: true }).click();
  const menu = page.getByRole("menu", { name: `Acciones de ${projectName}`, exact: true });
  await menu.waitFor();
  return menu;
}

/** Abre "Configuración del proyecto" desde el menú de la fila indicada. */
async function openSettings(page, projectName) {
  const menu = await openRowMenu(page, projectName);
  await menu.getByRole("menuitem", { name: "Cambiar visibilidad", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Configuración del proyecto", exact: true });
  await dialog.waitFor();
  return dialog;
}

/** Lee nombre, aria-checked y aria-disabled de los cuatro switches en orden visual. */
async function readSwitches(dialog) {
  return dialog.getByRole("switch").evaluateAll((elements) => elements.map((element) => ({
    name: document.getElementById(element.getAttribute("aria-labelledby")).textContent.trim(),
    checked: element.getAttribute("aria-checked"),
    disabled: element.getAttribute("aria-disabled") === "true",
  })));
}

for (const theme of ["light", "dark"]) {
  test(`Gestión ${theme}: menú de fila con opciones de Figma, teclado, Escape y clic exterior`, async (context) => {
    const page = await openPage(context, { theme });
    const trigger = page.getByRole("button", { name: "Más opciones de Proyecto 1", exact: true });
    const menu = await openRowMenu(page, "Proyecto 1");
    assert.deepEqual(await menu.getByRole("menuitem").allTextContents(), ["Cambiar visibilidad", "Archivar"]);
    const geometry = await menu.evaluate((element, label) => {
      const rect = element.getBoundingClientRect();
      const anchor = document.querySelector(`[aria-label="${label}"]`).getBoundingClientRect();
      return { width: rect.width, rightGap: Math.abs(rect.right - anchor.right), below: rect.top >= anchor.bottom, background: getComputedStyle(element).backgroundColor };
    }, "Más opciones de Proyecto 1");
    assert.equal(geometry.width, 183);
    assert.ok(geometry.rightGap < 1, "el menú se ancla al borde derecho del disparador");
    assert.equal(geometry.below, true);
    assert.notEqual(geometry.background, "rgba(0, 0, 0, 0)");
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Más opciones de Proyecto 1");

    await trigger.click();
    await menu.waitFor();
    await page.getByRole("heading", { name: "Gestión de proyectos", exact: true }).click();
    await menu.waitFor({ state: "detached" });

    await trigger.focus();
    await page.keyboard.press("Enter");
    await menu.waitFor();
    await page.waitForFunction(() => document.activeElement?.textContent === "Cambiar visibilidad");
    await page.keyboard.press("ArrowDown");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Archivar");
    await page.keyboard.press("Enter");
    await menu.waitFor({ state: "detached" });
    const archiveDialog = page.getByRole("dialog", { name: "¿Deseas archivar el proyecto?", exact: true });
    await archiveDialog.waitFor();
    await page.keyboard.press("Escape");
    await archiveDialog.waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Más opciones de Proyecto 1");

    const archivedMenu = await openRowMenu(page, "Proyecto 4");
    assert.deepEqual(await archivedMenu.getByRole("menuitem").allTextContents(), ["Cambiar visibilidad", "Desarchivar"]);
  });

  test(`Gestión ${theme}: configuración inicializa, distingue pendientes, cancela sin persistir y aísla proyectos`, async (context) => {
    const calls = [];
    const page = await openPage(context, { theme, onMutation: (request) => { calls.push(request); return { status: 500, json: {} }; } });
    let dialog = await openSettings(page, "Proyecto 2");
    assert.equal(await dialog.getByRole("heading", { name: "Configuración del proyecto" }).count(), 1);
    assert.equal(await dialog.getByText("Controla cómo y dónde será visible este proyecto dentro de la plataforma y en el sitio web público.", { exact: true }).count(), 1);
    assert.deepEqual(await readSwitches(dialog), [
      { name: "Mostrar en el portafolio público", checked: "true", disabled: false },
      { name: "Destacar en la página principal", checked: "false", disabled: true },
      { name: "Permitir acceso al cliente", checked: "true", disabled: true },
      { name: "Archivar proyecto", checked: "false", disabled: false },
    ]);
    const confirm = dialog.getByRole("button", { name: "Confirmar", exact: true });
    assert.equal(await confirm.isDisabled(), true, "sin cambios no se confirma");
    await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "switch");

    const portfolio = dialog.getByRole("switch", { name: "Mostrar en el portafolio público" });
    await portfolio.click();
    assert.equal(await portfolio.getAttribute("aria-checked"), "false");
    assert.equal(await dialog.locator('[data-setting="portfolio"][data-pending="true"]').count(), 1);
    await dialog.getByText("Cambio pendiente de confirmación.", { exact: true }).waitFor();
    assert.equal(await confirm.isEnabled(), true);

    const archivedSwitch = dialog.getByRole("switch", { name: "Archivar proyecto" });
    await archivedSwitch.click();
    assert.equal(await portfolio.getAttribute("aria-disabled"), "true", "archivar desactiva la visibilidad pública");
    await archivedSwitch.click();

    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    // Modal conserva su animación de salida: el contenido sigue montado durante la transición.
    assert.equal(await page.locator("[data-project-settings-modal]").count(), 1);
    await dialog.waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Más opciones de Proyecto 2");

    dialog = await openSettings(page, "Proyecto 2");
    assert.equal(await dialog.getByRole("switch", { name: "Mostrar en el portafolio público" }).getAttribute("aria-checked"), "true", "cancelar descarta el borrador");
    await dialog.getByRole("switch", { name: "Mostrar en el portafolio público" }).click();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });

    dialog = await openSettings(page, "Proyecto 1");
    assert.deepEqual((await readSwitches(dialog))[0], { name: "Mostrar en el portafolio público", checked: "false", disabled: true });
    await dialog.getByText("Solo los proyectos finalizados pueden mostrarse en el portafolio público.", { exact: true }).waitFor();
    assert.equal(await dialog.locator('[data-pending="true"]').count(), 0, "el borrador de otro proyecto no se comparte");
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await dialog.waitFor({ state: "detached" });
    assert.deepEqual(calls, []);
  });
}

test("Gestión: confirmar visibilidad espera al servidor, bloquea duplicados y actualiza la fila", async (context) => {
  const calls = [];
  const response = deferred();
  const page = await openPage(context, { onMutation: (request) => {
    calls.push(request);
    return response.promise;
  } });
  const dialog = await openSettings(page, "Proyecto 2");
  await dialog.getByRole("switch", { name: "Mostrar en el portafolio público" }).click();
  await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
  const pending = dialog.getByRole("button", { name: "Confirmando...", exact: true });
  await pending.waitFor();
  assert.equal(await pending.isDisabled(), true);
  await page.keyboard.press("Escape");
  assert.equal(await dialog.isVisible(), true, "no se cierra mientras guarda");
  assert.deepEqual(calls, [{ method: "PATCH", pathname: "/api/admin/projects/bulk-action", body: { action: "change_visibility", isPublic: false, projectIds: [31] } }]);

  response.resolve({ json: { projects: [{ id: 31, status: "finished", isPublic: false, archivedAt: null }] } });
  await dialog.waitFor({ state: "detached" });
  await page.getByText("Visibilidad actualizada", { exact: true }).waitFor();
  assert.equal(calls.length, 1);
  const reopened = await openSettings(page, "Proyecto 2");
  assert.equal(await reopened.getByRole("switch", { name: "Mostrar en el portafolio público" }).getAttribute("aria-checked"), "false", "la fila refleja la respuesta del servidor");
});

test("Gestión: error al guardar conserva el borrador, informa y permite reintentar", async (context) => {
  const calls = [];
  const page = await openPage(context, { onMutation: (request) => {
    calls.push(request);
    return calls.length === 1
      ? { status: 409, json: { code: "VISIBILITY_REQUIRES_COMPLETED", message: "Solo los proyectos completados pueden cambiar su visibilidad." } }
      : { json: { projects: [{ id: 31, status: "finished", isPublic: false }] } };
  } });
  const dialog = await openSettings(page, "Proyecto 2");
  const portfolio = dialog.getByRole("switch", { name: "Mostrar en el portafolio público" });
  await portfolio.click();
  await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
  await dialog.getByRole("alert").getByText("Solo los proyectos completados pueden cambiar su visibilidad.", { exact: true }).waitFor();
  await page.getByText("No se pudo cambiar la visibilidad", { exact: true }).waitFor();
  assert.equal(await portfolio.getAttribute("aria-checked"), "false", "el borrador pendiente se conserva");
  await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(calls.length, 2);
});

test("Gestión: archivar desde el menú y desde el modal comparten la operación recuperable", async (context) => {
  const calls = [];
  const page = await openPage(context, { onMutation: (request) => {
    calls.push(request.body);
    const [id] = request.body.projectIds;
    const status = request.body.action === "archive" ? "archived" : "in_process";
    return { json: { projects: [{ id, status, isPublic: false, archivedAt: null }] } };
  } });
  const firstRow = page.locator("tbody tr").first();
  const menu = await openRowMenu(page, "Proyecto 1");
  await menu.getByRole("menuitem", { name: "Archivar", exact: true }).click();
  const archiveDialog = page.getByRole("dialog", { name: "¿Deseas archivar el proyecto?", exact: true });
  await archiveDialog.getByRole("button", { name: "Archivar", exact: true }).click();
  await archiveDialog.waitFor({ state: "detached" });
  await page.getByText("Proyecto archivado", { exact: true }).waitFor();
  await firstRow.getByText("Archivado", { exact: true }).waitFor();

  const restoreMenu = await openRowMenu(page, "Proyecto 1");
  await restoreMenu.getByRole("menuitem", { name: "Desarchivar", exact: true }).click();
  const unarchiveDialog = page.getByRole("dialog", { name: "¿Deseas desarchivar el proyecto?", exact: true });
  await unarchiveDialog.getByRole("button", { name: "Desarchivar", exact: true }).click();
  await unarchiveDialog.waitFor({ state: "detached" });
  await firstRow.getByText("En progreso", { exact: true }).waitFor();

  const settings = await openSettings(page, "Proyecto 3");
  await settings.getByRole("switch", { name: "Archivar proyecto" }).click();
  await settings.getByRole("button", { name: "Confirmar", exact: true }).click();
  await settings.waitFor({ state: "detached" });
  assert.deepEqual(calls, [
    { action: "archive", projectIds: [30] },
    { action: "unarchive", projectIds: [30] },
    { action: "archive", projectIds: [32] },
  ]);
});

test("Gestión: responsables reutilizan selector, confirmación y avisos del Dashboard", async (context) => {
  const calls = [];
  const response = deferred();
  const carmen = { id: 12, name: "Carmen Díaz", roleCode: "architect", roleName: "Arquitecta" };
  const laura = { id: 9, name: "Laura Rivas", roleCode: "architect", roleName: "Arquitecta" };
  const page = await openPage(context, { assignees: [laura, carmen], onMutation: (request) => {
    calls.push(request);
    return response.promise;
  } });
  const input = page.getByRole("textbox", { name: "Responsables de Proyecto 1", exact: true });
  const firstRow = page.locator("tbody tr").first();
  await input.fill("Carmen");
  await input.press("Enter");
  assert.deepEqual(calls, [{ method: "PUT", pathname: "/api/admin/projects/30/assignees", body: { assigneeIds: [9, 12] } }]);
  assert.equal(await input.isDisabled(), true, "bloquea operaciones duplicadas mientras guarda");
  assert.equal(await page.getByText("Responsable asignado exitosamente", { exact: true }).count(), 0);
  response.resolve({ json: { assignees: [laura, carmen] } });
  await page.getByText("Responsable asignado exitosamente", { exact: true }).waitFor();
  await firstRow.getByText("Carmen Díaz", { exact: true }).waitFor();
  assert.equal(await page.locator("tbody tr").nth(2).getByText("Carmen Díaz", { exact: true }).count(), 0, "solo cambia el proyecto afectado");

  await input.focus();
  await input.press("Backspace");
  const removal = page.getByRole("dialog", { name: "Confirmar retiro del encargado" });
  await removal.waitFor();
  await removal.getByRole("button", { name: "Cancelar", exact: true }).click();
  assert.equal(calls.length, 1, "cancelar la baja no persiste");
});

// Solicitudes abiertas de la cola administrativa (Figma 3727:686417): la primera sin responsables.
const REQUESTS = [
  { assignees: [], clientId: 50, clientName: "Diego Jiménez", id: 30, projectName: "Stand Aurea", status: "pending_review", updatedAt: "2026-11-10T12:00:00Z" },
  { assignees: [{ hasProfilePhoto: false, id: 9, name: "Laura Rivas", roleCode: "architect" }], clientId: 51, clientName: "Ana María Ruiz", id: 31, projectName: "Stand Nexar 2026", status: "pending_verification", updatedAt: "2026-11-09T12:00:00Z" },
];

test("Gestión: las solicitudes abiertas aparecen en la tabla con su cliente, estado Solicitud y responsables", async (context) => {
  const calls = [];
  const carmen = { id: 12, name: "Carmen Díaz", roleCode: "architect", roleName: "Arquitecta" };
  const laura = { id: 9, name: "Laura Rivas", roleCode: "architect", roleName: "Arquitecta" };
  const page = await openPage(context, { assignees: [laura, carmen], requests: REQUESTS, onMutation: (request) => {
    calls.push(request);
    return { json: { assignees: [carmen] } };
  } });
  const rows = page.locator("tbody tr");
  // Solicitudes primero; el id de una solicitud (30) no se confunde con el del proyecto 30.
  assert.deepEqual(await rows.nth(0).locator("td").allInnerTexts().then((cells) => cells.slice(1, 3)), ["Stand Aurea", "Diego Jiménez"]);
  const request = rows.nth(0);
  await request.getByText("Solicitud", { exact: true }).waitFor();
  await request.getByText("0%", { exact: true }).waitFor();
  assert.equal(await rows.nth(1).getByText("Laura Rivas", { exact: true }).count(), 1);
  assert.equal(await page.getByText("Proyecto 1", { exact: true }).count(), 1, "los proyectos siguen en la tabla");
  // Indicadores: proyectos solo cuenta proyectos; Solicitudes viene de las métricas.
  const kpis = page.getByLabel("Indicadores de proyectos");
  assert.match(await kpis.innerText(), /Proyectos totales\s*12/);
  assert.match(await kpis.innerText(), /Solicitudes\s*18/);
  // Sin acciones de proyecto: el menú se muestra deshabilitado.
  assert.equal(await request.getByRole("button", { name: "Más opciones de Stand Aurea" }).isDisabled(), true);
  if (process.env.ARCA_PROJECT_REQUEST_CAPTURE_DIR) await page.screenshot({ path: join(process.env.ARCA_PROJECT_REQUEST_CAPTURE_DIR, "management-requests.png") });

  // Responsables: se guardan con el contrato de solicitudes, no con el de proyectos.
  const input = page.getByRole("textbox", { name: "Responsables de Stand Aurea", exact: true });
  await input.fill("Carmen");
  await input.press("Enter");
  await request.getByText("Carmen Díaz", { exact: true }).waitFor();
  assert.deepEqual(calls, [{ method: "PUT", pathname: "/api/admin/project-requests/30/assignees", body: { assigneeIds: [12] } }]);

  // Filtro de estado «Solicitud»: solo quedan las solicitudes.
  await page.getByRole("button", { name: /Filtrar proyectos por status/ }).click();
  await page.locator(".admin-active-projects__filter-menu button").filter({ hasText: "Solicitud" }).click();
  await page.getByRole("heading", { name: "Gestión de proyectos", exact: true }).click();
  assert.equal(await rows.count(), 2);

  // El lápiz abre «Editar solicitud» y el ojo la consulta administrativa (sus lecturas quedan fuera de esta prueba).
  await page.route((url) => url.pathname.startsWith("/api/admin/project-requests/30"), (route) => route.fulfill({ json: { code: "PROJECT_REQUEST_NOT_FOUND", message: "Fuera de la prueba" }, status: 404 }));
  // «Editar solicitud» está habilitado y abre el formulario en modo edición; los proyectos aún no tienen edición.
  const editRequest = request.getByRole("button", { name: "Editar Stand Aurea", exact: true });
  assert.equal(await editRequest.isEnabled(), true);
  await editRequest.hover();
  await page.getByRole("tooltip").filter({ hasText: "Editar solicitud" }).waitFor();
  await editRequest.click();
  await page.waitForURL((url) => url.pathname === "/solicitudes-proyecto/30/editar");
  assert.deepEqual(await page.evaluate(() => window.history.state?.usr?.from), { label: "Gestión de proyectos", to: "/gestion-proyectos" });
  await page.goBack();
  await page.getByRole("heading", { name: "Gestión de proyectos", exact: true }).waitFor();
  await page.getByRole("button", { name: "Ver Stand Aurea" }).click();
  await page.waitForURL((url) => url.pathname === "/solicitudes-proyecto/30");
});

test("Gestión: menú y modal dentro del viewport en todos los anchos, con sidebar y scroll interno", async (context) => {
  const page = await openPage(context);
  for (const width of WIDTHS) {
    for (const expanded of width < 768 ? [false] : [false, true]) {
      await page.setViewportSize({ width, height: 900 });
      await setSidebar(page, width, expanded);
      const menu = await openRowMenu(page, "Proyecto 10");
      const menuBox = await menu.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const items = [...element.querySelectorAll('[role="menuitem"]')].map((item) => item.getBoundingClientRect());
        return { inside: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight, itemsInside: items.every((item) => item.top >= rect.top && item.bottom <= rect.bottom + 0.5) };
      });
      assert.deepEqual(menuBox, { inside: true, itemsInside: true }, `${width}px, sidebar ${expanded}: menú`);
      await menu.getByRole("menuitem", { name: "Cambiar visibilidad", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Configuración del proyecto", exact: true });
      await dialog.waitFor();
      await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running" || animation.effect.getTiming().iterations === Infinity));
      const dialogBox = await dialog.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const buttons = [...element.querySelectorAll("footer button")].map((button) => button.getBoundingClientRect());
        return {
          inside: rect.left >= 0 && rect.right <= innerWidth + 0.5 && rect.top >= 0 && rect.bottom <= innerHeight + 0.5,
          buttons: buttons.length === 2 && buttons.every((button) => button.left >= rect.left && button.right <= rect.right && button.bottom <= rect.bottom + 0.5),
          document: document.documentElement.scrollWidth - innerWidth,
        };
      });
      assert.deepEqual(dialogBox, { inside: true, buttons: true, document: 0 }, `${width}px, sidebar ${expanded}: modal`);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
    }
  }
  await page.setViewportSize({ width: 320, height: 480 });
  const dialog = await openSettings(page, "Proyecto 1");
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running" || animation.effect.getTiming().iterations === Infinity));
  const scroll = await dialog.evaluate((element) => {
    const body = element.firstElementChild;
    const footer = element.querySelector("footer").getBoundingClientRect();
    return { scrollable: body.scrollHeight > body.clientHeight, footerVisible: footer.bottom <= innerHeight };
  });
  assert.deepEqual(scroll, { scrollable: true, footerVisible: true });
});
