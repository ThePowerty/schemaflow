import type { DatabaseModel, DatabaseTable } from '../domain/model.ts';
import { postgresType } from './postgres.ts';

export type Rule = 'no-primary' | 'empty-table' | 'duplicate-table' | 'duplicate-column' | 'duplicate-constraint' | 'missing-reference' | 'incompatible-types' | 'target-not-unique' | 'source-not-unique' | 'set-null' | 'set-default' | 'identity' | 'identifier-length' | 'numeric-precision' | 'primary-width';

export interface Finding {
  rule: Rule;
  severity: 'error' | 'warning';
  table: string;
  object: string;
}

function unique(table: DatabaseTable, columns: string[]): boolean {
  const sameSet = (other: string[]) => other.length === columns.length && columns.every(id => other.includes(id));
  return (columns.length === 1 && table.columns.some(column => column.id === columns[0] && column.unique))
    || sameSet(table.columns.filter(column => column.primary).map(column => column.id))
    || table.uniqueKeys.some(sameSet);
}

export function validate(model: DatabaseModel): Finding[] {
  const findings: Finding[] = [];
  const tables = new Map(model.tables.map(table => [table.id, table]));
  const encoder = new TextEncoder();
  const names = new Set<string>();
  function add(rule: Rule, table: string, object: string, severity: Finding['severity'] = 'error') {
    findings.push({ rule, table, object, severity });
  }
  for (const table of model.tables) {
    const qualifiedName = table.schema + '.' + table.name;
    if (names.has(qualifiedName)) add('duplicate-table', table.id, qualifiedName);
    names.add(qualifiedName);
    if (!table.columns.length) add('empty-table', table.id, qualifiedName, 'warning');
    const primaryWidth = table.columns.filter(column => column.primary).length;
    if (!primaryWidth) add('no-primary', table.id, qualifiedName, 'warning');
    if (primaryWidth > 32) add('primary-width', table.id, qualifiedName);
    if ([table.schema, table.name].some(name => encoder.encode(name).length > 63)) add('identifier-length', table.id, qualifiedName);
    const columns = new Set<string>();
    for (const column of table.columns) {
      if (columns.has(column.name)) add('duplicate-column', table.id, qualifiedName + '.' + column.name);
      columns.add(column.name);
      if (encoder.encode(column.name).length > 63) add('identifier-length', table.id, column.name);
      if (column.identity && (!['SMALLINT', 'INTEGER', 'BIGINT'].includes(column.type) || column.default.trim())) add('identity', table.id, column.name);
      if (column.type === 'NUMERIC' && column.length !== undefined && column.length > 1000) add('numeric-precision', table.id, column.name);
    }
    const checks = new Set<string>();
    for (const constraint of [...table.checks, ...model.relationships.filter(link => link.source === table.id)]) {
      if (checks.has(constraint.name)) add('duplicate-constraint', table.id, constraint.name);
      if (encoder.encode(constraint.name).length > 63) add('identifier-length', table.id, constraint.name);
      checks.add(constraint.name);
    }
    const allIds = new Set(table.columns.map(column => column.id));
    for (const key of table.uniqueKeys) {
      if (key.some(id => !allIds.has(id)) || new Set(key).size !== key.length) add('missing-reference', table.id, table.name);
    }
  }
  for (const relation of model.relationships) {
    const source = tables.get(relation.source);
    const target = tables.get(relation.target);
    const sourceIds = relation.columns.map(pair => pair.source);
    const targetIds = relation.columns.map(pair => pair.target);
    const sources = sourceIds.map(id => source?.columns.find(column => column.id === id));
    const targets = targetIds.map(id => target?.columns.find(column => column.id === id));
    const distinct = new Set(sourceIds).size === sourceIds.length && new Set(targetIds).size === targetIds.length;
    if (!source || !target || !distinct || sources.some(column => !column) || targets.some(column => !column)) {
      add('missing-reference', relation.source, relation.name);
      continue;
    }
    if (sources.some((column, index) => postgresType(column!) !== postgresType(targets[index]!))) add('incompatible-types', source.id, relation.name, 'warning');
    if (!unique(target, targetIds)) add('target-not-unique', source.id, relation.name);
    if (relation.cardinality === 'one-one' && !unique(source, sourceIds)) add('source-not-unique', source.id, relation.name);
    const actions = [relation.onDelete, relation.onUpdate];
    if (actions.includes('SET NULL') && sources.some(column => column!.primary || !column!.nullable)) add('set-null', source.id, relation.name);
    if (actions.includes('SET DEFAULT') && sources.some(column => !column!.default && (column!.primary || !column!.nullable))) add('set-default', source.id, relation.name);
  }
  return findings;
}

export function modelHasUniqueIds(model: DatabaseModel): boolean {
  const all = [...model.relationships.map(link => link.id), ...model.tables.flatMap(table => [
    table.id, ...table.columns.map(column => column.id), ...table.checks.map(check => check.id),
  ])];
  return new Set(all).size === all.length;
}
