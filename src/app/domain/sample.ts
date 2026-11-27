import { createColumn, createProject, createTable, type DatabaseProject, type DatabaseRelationship, type DatabaseTable } from './model.ts';

export function createSample(): DatabaseProject {
  const project = createProject('E-commerce');
  project.description = 'Modelo relacional para una tienda en línea.';
  const customers = createTable('customers', 'violet');
  customers.description = 'Información de los clientes registrados en la plataforma.';
  customers.columns.push(
    createColumn('name', 'VARCHAR', { length: 100 }),
    createColumn('email', 'VARCHAR', { length: 255, unique: true }),
    createColumn('created_at', 'TIMESTAMP', { default: 'NOW()' }),
  );
  const orders = createTable('orders', 'blue');
  orders.description = 'Pedidos realizados por los clientes.';
  orders.columns.push(
    createColumn('customer_id', 'UUID'),
    createColumn('total', 'NUMERIC', { length: 12, scale: 2 }),
    createColumn('status', 'VARCHAR', { length: 32, default: "'pending'" }),
    createColumn('created_at', 'TIMESTAMP', { default: 'NOW()' }),
  );
  const items = createTable('order_items', 'teal');
  items.description = 'Productos y cantidades incluidos en cada pedido.';
  items.columns.push(
    createColumn('order_id', 'UUID'), createColumn('product_id', 'UUID'),
    createColumn('quantity', 'INTEGER', { default: '1' }),
    createColumn('price', 'NUMERIC', { length: 12, scale: 2 }),
  );
  const products = createTable('products', 'amber');
  products.description = 'Catálogo y existencias de productos.';
  products.columns.push(
    createColumn('name', 'VARCHAR', { length: 150 }),
    createColumn('price', 'NUMERIC', { length: 12, scale: 2 }),
    createColumn('stock', 'INTEGER', { default: '0' }),
  );
  project.model.tables = [customers, orders, items, products];
  project.model.relationships = [
    link(orders, customers, 'customer_id'),
    link(items, orders, 'order_id', 'CASCADE'),
    link(items, products, 'product_id'),
  ];
  project.layout.positions = {
    [customers.id]: { x: 45, y: 55 },
    [orders.id]: { x: 418, y: 28 },
    [items.id]: { x: 95, y: 306 },
    [products.id]: { x: 488, y: 287 },
  };
  return project;
}

function link(source: DatabaseTable, target: DatabaseTable, field: string, onDelete: DatabaseRelationship['onDelete'] = 'RESTRICT'): DatabaseRelationship {
  const column = source.columns.find(item => item.name === field) ?? source.columns[0];
  return {
    id: crypto.randomUUID(), name: 'fk_' + source.name + '_' + field,
    source: source.id, target: target.id, columns: [{ source: column.id, target: target.columns[0].id }],
    cardinality: 'one-many', onDelete, onUpdate: 'NO ACTION',
  };
}
