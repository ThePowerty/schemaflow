import assert from 'node:assert/strict';
import test from 'node:test';
import { readImport } from '../src/app/core/files.ts';
import { record, step } from '../src/app/core/history.ts';
import { createColumn, createProject, createTable, duplicateProject, projectSchema } from '../src/app/domain/model.ts';
import { createJunction } from '../src/app/domain/junction.ts';
import { createSample } from '../src/app/domain/sample.ts';
import { diagramSvg, edge } from '../src/app/engines/diagram.ts';
import { postgres, quote } from '../src/app/engines/postgres.ts';
import { modelHasUniqueIds, validate } from '../src/app/engines/validation.ts';

test('generates PostgreSQL with quoted identifiers and creates all tables before foreign keys', () => {
  const project = createSample();
  project.model.tables[0].description = "L'été \\ 2026";
  const sql = postgres.generate(project.model, { transaction: true });
  assert.ok(sql.startsWith('BEGIN;'));
  assert.ok(sql.trimEnd().endsWith('COMMIT;'));
  assert.ok(sql.includes('NUMERIC(12, 2)'));
  assert.ok(sql.includes("E'L''été \\\\ 2026'"));
  assert.ok(sql.indexOf('CREATE TABLE IF NOT EXISTS "public"."products"') < sql.indexOf('ALTER TABLE'));
  assert.equal(quote('a"b'), '"a""b"');
  assert.deepEqual(validate(project.model), []);
});

test('generates compound keys and cyclic relationships', () => {
  const project = createProject('Compound');
  const region = createTable('region', 'teal');
  const office = createTable('office', 'violet');
  for (const table of [region, office]) {
    table.columns.push(createColumn('tenant_id', 'UUID', { primary: true }));
    table.columns.push(createColumn('label', 'TEXT'));
    table.checks = [{ id: crypto.randomUUID(), name: 'valid_label', expression: 'length(label) > 0' }];
  }
  const tables = [region, office];
  project.model = {
    tables,
    relationships: tables.map((table, index) => {
      const other = tables[1 - index];
      return {
        id: crypto.randomUUID(), name: 'fk_' + table.name, source: table.id, target: other.id,
        columns: table.columns.slice(0, 2).map((column, position) => ({ source: column.id, target: other.columns[position].id })),
        cardinality: 'one-one', onDelete: 'CASCADE', onUpdate: 'NO ACTION',
      };
    }),
  };
  assert.deepEqual(validate(project.model), []);
  const sql = postgres.generate(project.model);
  assert.ok(sql.includes('PRIMARY KEY ("id", "tenant_id")'));
  assert.ok(sql.includes('CHECK (length(label) > 0)'));
  assert.equal(sql.match(/FOREIGN KEY \("id", "tenant_id"\)/g)?.length, 2);
  assert.doesNotMatch(postgres.generate(project.model, { includeRelationships: false }), /ALTER TABLE/);
});

test('validates one-to-one, referential actions and missing references', () => {
  const project = createSample();
  const [relation, , missing] = project.model.relationships;
  relation.cardinality = 'one-one';
  relation.onDelete = 'SET NULL';
  missing.target = crypto.randomUUID();
  const rules = validate(project.model).map(finding => finding.rule);
  for (const rule of ['source-not-unique', 'set-null', 'missing-reference']) assert.ok(rules.includes(rule as typeof rules[number]));
});

test('layout changes preserve DDL and produce a valid local SVG', () => {
  const project = createSample();
  const sql = postgres.generate(project.model);
  const table = project.model.tables[0];
  project.layout.positions[table.id] = { x: 1, y: 9 };
  assert.equal(postgres.generate(project.model), sql);
  assert.match(diagramSvg(project), /translate\(1 9\)/);
  assert.ok(edge(project, project.model.relationships[0])?.path.startsWith('M '));
});

test('JSON import validates versions and identities and creates independent projects', async () => {
  const initial = createSample();
  const file = new File([JSON.stringify(initial)], 'project.json');
  const imported = (await readImport(file)).projects[0];
  assert.ok(projectSchema.safeParse(imported).success);
  assert.notEqual(imported.id, initial.id);
  assert.deepEqual(imported.model, initial.model);
  assert.notEqual(duplicateProject(initial, 'New').id, initial.id);
  const backup = new File([JSON.stringify({ kind: 'schemaflow-backup', format: 1, projects: [initial], preferences: { language: 'en', theme: 'light' } })], 'backup.json');
  assert.deepEqual((await readImport(backup)).preferences, { language: 'en', theme: 'light' });
  initial.model.tables.push(initial.model.tables[0]);
  assert.equal(modelHasUniqueIds(initial.model), false);
  await assert.rejects(readImport(new File([JSON.stringify(initial)], 'bad.json')), /format/);
  await assert.rejects(readImport(new File(['{}'], 'bad.json')), /format/);
});

test('undo and redo preserve order and clear the redo stack on a new command', () => {
  const first = record<number>({ before: [], after: [] }, 1);
  const second = record(first, 2);
  const undo = step(second, 3, 'undo')!;
  assert.equal(undo.state, 2);
  assert.equal(step(undo.history, undo.state, 'redo')?.state, 3);
  assert.deepEqual(record(undo.history, 2).after, []);
});


test('many-to-many junction uses both primary keys and supports self-relations', () => {
  const source = createTable('users', 'teal');
  source.columns.push(createColumn('tenant_id', 'UUID', { primary: true }));
  const { table, links } = createJunction('user_follows', source, source, { onDelete: 'CASCADE', onUpdate: 'NO ACTION' });
  assert.equal(table.columns.length, 4);
  assert.equal(new Set(table.columns.map(column => column.name)).size, 4);
  assert.ok(table.columns.every(column => column.primary));
  assert.deepEqual(links.map(link => link.columns.length), [2, 2]);
  assert.deepEqual(validate({ tables: [source, table], relationships: links }), []);
});
