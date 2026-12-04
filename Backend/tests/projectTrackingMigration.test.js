import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = "20261204120000_project_tracking_identity";

test("la migración de seguimiento es aditiva, conserva filas y crea orden e índices", async () => {
  const sql = await readFile(new URL(`../prisma/migrations/${migration}/migration.sql`, import.meta.url), "utf8");
  assert.match(sql, /ADD COLUMN sort_order BIGINT NOT NULL DEFAULT 0/);
  assert.match(sql, /row_number\(\) OVER \(PARTITION BY project_id ORDER BY due_date, id\)/);
  for (const constraint of [
    "chk_project_stages_dates",
    "chk_project_stages_tracking_status",
    "chk_project_progress_updates_progress",
  ]) assert.match(sql, new RegExp(`${constraint}[\\s\\S]*?NOT VALID`));
  for (const index of [
    "idx_project_stages_active_order",
    "idx_project_milestones_active_order",
    "idx_project_progress_updates_project_history",
  ]) assert.ok(sql.includes(index), index);
  assert.doesNotMatch(sql.replace(/--[^\n]*/g, ""), /\b(?:DELETE|TRUNCATE|DROP)\b/i);
});
