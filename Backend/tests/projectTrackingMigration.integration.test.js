import assert from "node:assert/strict";
import test from "node:test";

import { normalizeError } from "../src/errors/appError.js";
import { applyMigration, createIsolatedMigrationDatabase } from "./helpers/isolatedMigrationDatabase.js";

const migration = "20261204120000_project_tracking_identity";
const skip = process.env.ARCA_REQUEST_LIFECYCLE_DB_TESTS !== "1"
  && "Requiere PostgreSQL local desechable y ARCA_REQUEST_LIFECYCLE_DB_TESTS=1.";

test("PostgreSQL: conserva el historial, permite retirar fases inconsistentes y protege las fases activas", { skip }, async () => {
  const database = await createIsolatedMigrationDatabase({
    baseUrl: process.env.ARCA_REQUEST_LIFECYCLE_TEST_DATABASE_URL,
    prefix: "arca_tracking_migration",
    stopBefore: migration,
  });
  const { client } = database;
  const previousDatabaseUrl = process.env.DATABASE_URL;
  let pool;
  try {
    const roleId = (await client.query("insert into public.roles (code, name) values ('admin', 'Admin') returning id")).rows[0].id;
    const userId = (await client.query("insert into public.users (role_id, email, first_name, last_name, password_hash) values ($1, 'tracking-migration@example.test', 'Tracking', 'Test', '!disabled!') returning id", [roleId])).rows[0].id;
    const clientId = (await client.query("insert into public.clients (name, email) values ('Tracking', 'tracking-owner@example.test') returning id")).rows[0].id;
    const projectId = (await client.query(`insert into public.projects
      (client_id, created_by, name, start_date, project_type, location, has_plans, public_slug)
      values ($1, $2, 'Tracking', '2027-01-01', 'residential', 'Caracas', true, 'tracking-migration') returning id`,
    [clientId, userId])).rows[0].id;
    const [inverted, cancelled, valid] = (await client.query(`insert into public.project_stages
      (project_id, name, status, start_date, end_date) values
        ($1, 'Fechas históricas', 'pending', '2027-02-10', '2027-02-01'),
        ($1, 'Estado histórico', 'cancelled', '2027-01-01', '2027-02-01'),
        ($1, 'Fase válida', 'in_process', '2027-01-01', '2027-02-01')
      returning id`, [projectId])).rows;
    const stageId = inverted.id;
    const late = (await client.query("insert into public.project_milestones (project_id, stage_id, title, due_date) values ($1,$2,'Tarde','2027-03-01') returning id", [projectId, stageId])).rows[0].id;
    const early = (await client.query("insert into public.project_milestones (project_id, stage_id, title, due_date) values ($1,$2,'Temprano','2027-02-01') returning id", [projectId, stageId])).rows[0].id;
    await client.query("update public.project_milestones set deleted_at = now() where id = $1", [early]);
    await client.query("insert into public.project_progress_updates (project_id, updated_by, progress) values ($1, $2, 110)", [projectId, userId]);
    await client.query(`insert into public.projects (client_id, created_by, name, status, public_slug)
      values ($1, $2, 'Otro proyecto', 'draft', 'tracking-other-project')`, [clientId, userId]);

    process.env.DATABASE_URL = database.databaseUrl;
    const [{ getProjectConfiguration }, db] = await Promise.all([
      import("../src/services/projectConfigurationService.js"),
      import("../src/config/db.js"),
    ]);
    pool = db.pool;

    await assert.rejects(getProjectConfiguration(Number(projectId)), (error) => {
      const responseError = normalizeError(error);
      assert.equal(error.code, "42703");
      assert.equal(responseError.code, "DATABASE_SCHEMA_NOT_READY");
      assert.equal(responseError.status, 503);
      assert.equal(responseError.publicMessage, "El servicio no está disponible temporalmente. Intenta de nuevo más tarde.");
      return true;
    }, "la lectura real de configuración reproduce el 503 mientras falta project_milestones.sort_order");

    // Quitar la única columna nueva permite comparar todas las filas, también las retiradas.
    const readHistory = () => client.query(`select
      (select jsonb_agg(to_jsonb(p) order by id) from public.projects p) as projects,
      (select jsonb_agg(to_jsonb(s) - 'progress' order by id) from public.project_stages s) as stages,
      (select jsonb_agg(to_jsonb(m) - 'sort_order' order by id) from public.project_milestones m) as milestones,
      (select jsonb_agg(to_jsonb(u) order by id) from public.project_progress_updates u) as history`);
    const before = (await readHistory()).rows[0];

    await applyMigration(client, migration);
    assert.deepEqual((await readHistory()).rows[0], before);
    // El servicio actual también lee la columna aditiva del avance manual.
    await applyMigration(client, "20261204130000_project_stage_progress");
    const milestones = (await client.query("select id, stage_id, sort_order from public.project_milestones where project_id = $1 order by sort_order", [projectId])).rows;
    assert.deepEqual(milestones.map((row) => Number(row.id)), [Number(early), Number(late)]);
    assert.ok(milestones.every((row) => Number(row.stage_id) === Number(stageId)));
    assert.deepEqual(milestones.map((row) => Number(row.sort_order)), [1, 2]);
    const configuration = await getProjectConfiguration(Number(projectId));
    assert.equal(configuration.id, Number(projectId));
    assert.deepEqual(configuration.stages.map((row) => row.id), [Number(inverted.id), Number(cancelled.id), Number(valid.id)]);
    assert.deepEqual(configuration.milestones.map((row) => row.id), [Number(late)]);
    await assert.rejects(client.query(`insert into public.project_stages
      (project_id, name, start_date, end_date) values ($1, 'Inválida', '2027-04-02', '2027-04-01')`, [projectId]), {
      code: "23514", constraint: "chk_project_stages_dates",
    });
    await assert.rejects(client.query(`insert into public.project_stages
      (project_id, name, status) values ($1, 'Estado inválido', 'cancelled')`, [projectId]), {
      code: "23514", constraint: "chk_project_stages_tracking_status",
    });
    await assert.rejects(client.query("update public.project_stages set status = 'draft' where id = $1", [valid.id]), {
      code: "23514", constraint: "chk_project_stages_status_not_draft",
    });
    await assert.rejects(client.query(`insert into public.project_progress_updates
      (project_id, updated_by, progress) values ($1, $2, 101)`, [projectId, userId]), { code: "23514" });
    const retired = await client.query(`update public.project_stages set deleted_at = now(), updated_at = now()
      where project_id = $1 and id = any($2::bigint[]) and deleted_at is null`, [projectId, [inverted.id, cancelled.id]]);
    assert.equal(retired.rowCount, 2);
    for (const [id, constraint] of [[inverted.id, "chk_project_stages_dates"], [cancelled.id, "chk_project_stages_tracking_status"]]) {
      await assert.rejects(client.query("update public.project_stages set deleted_at = null where id = $1", [id]), {
        code: "23514", constraint,
      });
    }
    const after = (await readHistory()).rows[0];
    assert.deepEqual(after.projects, before.projects);
    assert.deepEqual(after.milestones, before.milestones);
    assert.deepEqual(after.history, before.history);
    assert.deepEqual(after.stages.map(({ deleted_at, updated_at }) => [Boolean(deleted_at), deleted_at === updated_at]),
      [[true, true], [true, true], [false, false]]);
    assert.deepEqual(after.stages.map((row, index) => ({
      ...row, deleted_at: before.stages[index].deleted_at, updated_at: before.stages[index].updated_at,
    })), before.stages, "el retiro conserva todas las columnas salvo sus dos marcas de tiempo");
    assert.deepEqual(after.stages[2], before.stages[2], "la fase válida queda intacta");
  } finally {
    await pool?.end();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await client.query("rollback").catch(() => {});
    await database.drop();
  }
});
