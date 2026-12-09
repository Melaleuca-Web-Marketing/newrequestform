import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryRows } from "./categoryRows";

const cat = (id: number, name: string, sortOrder: number | null, isDefault = false) => ({ id, name, sortOrder, isDefault });

test("each category is one line, in sort order, with where it is assigned and its sort order there", () => {
  const { rows, notes } = categoryRows({
    enUS: { categories: [cat(415, "Hidden Event", 25, true), cat(347, "Pet Care", 4), cat(500, "Treats", null), cat(612, "Dogs", 9)] },
    enCA: { categories: [cat(415, "Hidden Event", 60, true), cat(354, "Pet Care", 2)] },
    esMX: { categories: null, message: "No CMS family assigned." },
  });
  assert.deepEqual(rows.map((r) => [r.id, r.name, r.markets]), [
    [354, "Pet Care", { enCA: { sortOrder: 2, isDefault: false } }],
    [347, "Pet Care", { enUS: { sortOrder: 4, isDefault: false } }],
    [612, "Dogs", { enUS: { sortOrder: 9, isDefault: false } }],
    [415, "Hidden Event", { enUS: { sortOrder: 25, isDefault: true }, enCA: { sortOrder: 60, isDefault: true } }],
    [500, "Treats", { enUS: { sortOrder: null, isDefault: false } }],
  ]);
  assert.deepEqual(notes, ["MX · No family"]);
});

test("eight categories in each market stay eight lines when the markets agree", () => {
  const same = Array.from({ length: 8 }, (_, i) => cat(400 + i, `Category ${i}`, 10 * (8 - i), i === 0));
  const { rows } = categoryRows({ enUS: { categories: same }, enCA: { categories: same } });
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.map((r) => r.id), [407, 406, 405, 404, 403, 402, 401, 400]);
  assert.deepEqual(categoryRows({}), { rows: [], notes: [] });
});
