import assert from "node:assert/strict";
import test from "node:test";

import {
  QUOTE_VALIDITY_DAYS,
  computeQuoteValidUntil,
  formatQuoteValidityDates,
  resolveQuoteVersionValidityDates,
} from "../src/domain/quoteValidity.js";

test("vigencia de cotización: suma exactamente 1 semana (7 días) respetando mes, año y bisiestos", () => {
  assert.equal(QUOTE_VALIDITY_DAYS, 7);
  assert.equal(computeQuoteValidUntil("10/12/2026"), "17/12/2026");
  assert.equal(computeQuoteValidUntil("26/11/2026"), "03/12/2026");
  assert.equal(computeQuoteValidUntil("28/12/2026"), "04/01/2027");
  assert.equal(computeQuoteValidUntil("24/02/2028"), "02/03/2028");
  assert.equal(computeQuoteValidUntil("2026-11-26"), "03/12/2026");
});

test("vigencia de cotización: interpreta instantes ISO en zona horaria local y rechaza fechas inválidas", () => {
  assert.deepEqual(
    formatQuoteValidityDates("2026-12-10T15:57:05.000Z", { timeZone: "America/Caracas" }),
    { issueDate: "10/12/2026", validUntil: "17/12/2026" },
  );
  assert.equal(computeQuoteValidUntil("31/02/2026"), null);
  assert.equal(computeQuoteValidUntil("no-es-fecha"), null);
});

test("versión editada: prioriza quote.version.createdAt sobre quote.createdAt para renovar emisión y vigencia", () => {
  assert.deepEqual(
    resolveQuoteVersionValidityDates({
      createdAt: "2026-11-26T14:00:00.000Z",
      version: { createdAt: "2026-12-01T14:00:00.000Z" },
    }),
    { issueDate: "01/12/2026", validUntil: "08/12/2026" },
  );
  assert.deepEqual(
    resolveQuoteVersionValidityDates({ createdAt: "2026-11-26T14:00:00.000Z" }),
    { issueDate: "26/11/2026", validUntil: "03/12/2026" },
  );
});
