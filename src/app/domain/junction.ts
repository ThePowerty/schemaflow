import { createColumn, createTable, type DatabaseRelationship, type DatabaseTable } from './model.ts';

export function withSuffix(value: string, suffix: string): string {
  const encoder = new TextEncoder();
  const head = [...value];
  while (head.length && encoder.encode(head.join('') + suffix).length > 63) head.pop();
  return head.join('') + suffix;
}

export function createJunction(name: string, source: DatabaseTable, target: DatabaseTable, actions: Pick<DatabaseRelationship, 'onDelete' | 'onUpdate'>) {
  const table = createTable(name, 'rose');
  table.schema = source.schema;
  table.columns = [];
  const links = [source, target].map((endpoint, index): DatabaseRelationship => {
    const role = index === 0 ? 'source' : 'target';
    const key = endpoint.columns.filter(column => column.primary);
    if (!key.length) throw new Error('Missing primary key');
    const prefix = source.name === target.name ? role + '_' + endpoint.name : endpoint.name;
    const columns = key.map(original => {
      let suffix = 1;
      const label = prefix + '_' + original.name;
      let columnName = withSuffix(label, '');
      while (table.columns.some(column => column.name === columnName)) {
        const serial = '_' + ++suffix;
        columnName = withSuffix(label, serial);
      }
      const added = createColumn(columnName, original.type, { length: original.length, scale: original.scale, primary: true });
      table.columns.push(added);
      return { source: added.id, target: original.id };
    });
    return {
      id: crypto.randomUUID(), name: withSuffix('fk_' + name, '_' + role), source: table.id, target: endpoint.id,
      columns, cardinality: 'one-many', ...actions,
    };
  });
  return { table, links };
}
