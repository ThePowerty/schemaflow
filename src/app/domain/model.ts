import { z } from 'zod';

export const DATA_TYPES = ['UUID', 'SMALLINT', 'INTEGER', 'BIGINT', 'NUMERIC', 'REAL', 'DOUBLE PRECISION', 'BOOLEAN', 'CHAR', 'VARCHAR', 'TEXT', 'DATE', 'TIME', 'TIMESTAMP', 'TIMESTAMPTZ', 'JSON', 'JSONB', 'BYTEA'] as const;
export const COLORS = ['violet', 'blue', 'teal', 'amber', 'rose'] as const;
export const ACTIONS = ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL', 'SET DEFAULT'] as const;

const id = z.uuid();
const name = z.string().trim().min(1).max(63).regex(/^[\p{L}_][\p{L}\p{N}_$]*$/u);
const description = z.string().max(2000);
const point = z.object({ x: z.number().min(0).max(20000), y: z.number().min(0).max(20000) });

export const columnSchema = z.object({
  id, name, type: z.enum(DATA_TYPES),
  length: z.number().int().min(1).max(10485760).optional(),
  scale: z.number().int().min(0).max(1000).optional(),
  nullable: z.boolean(), primary: z.boolean(), unique: z.boolean(),
  identity: z.boolean(), default: z.string().max(500), description,
});

export const tableSchema = z.object({
  id, name, schema: name, color: z.enum(COLORS), description,
  columns: z.array(columnSchema).max(500),
  checks: z.array(z.object({ id, name, expression: z.string().trim().min(1).max(500) })).max(200),
  uniqueKeys: z.array(z.array(id).min(1).max(32)).max(200),
});

export const relationshipSchema = z.object({
  id, name, source: id, target: id,
  columns: z.array(z.object({ source: id, target: id })).min(1).max(32),
  cardinality: z.enum(['one-many', 'one-one']),
  onDelete: z.enum(ACTIONS), onUpdate: z.enum(ACTIONS),
});

export const projectSchema = z.object({
  format: z.literal(1), id, name: z.string().trim().min(1).max(100),
  description, author: z.string().max(100), tags: z.array(z.string().trim().min(1).max(40)).max(20),
  createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(), revision: z.number().int().positive(),
  archived: z.boolean(), dialect: z.literal('postgresql'), engineVersion: z.enum(['15', '16', '17', '18']),
  model: z.object({
    tables: z.array(tableSchema).max(500),
    relationships: z.array(relationshipSchema).max(2000),
  }),
  layout: z.object({ positions: z.record(id, point) }),
});

export const backupSchema = z.object({
  format: z.literal(1), kind: z.literal('schemaflow-backup'),
  projects: z.array(projectSchema).max(200),
  preferences: z.object({ theme: z.enum(['dark', 'light']), language: z.enum(['es', 'en']) }).optional(),
});

export type DatabaseColumn = z.infer<typeof columnSchema>;
export type DatabaseTable = z.infer<typeof tableSchema>;
export type DatabaseRelationship = z.infer<typeof relationshipSchema>;
export type DatabaseProject = z.infer<typeof projectSchema>;
export type DatabaseModel = DatabaseProject['model'];
export type DiagramLayout = DatabaseProject['layout'];
export type DiagramPoint = z.infer<typeof point>;
export type DatabaseDataType = (typeof DATA_TYPES)[number];

export function createProject(name: string): DatabaseProject {
  const now = new Date().toISOString();
  return {
    format: 1, id: crypto.randomUUID(), name, description: '', author: '', tags: [],
    createdAt: now, updatedAt: now, revision: 1, archived: false,
    dialect: 'postgresql', engineVersion: '17',
    model: { tables: [], relationships: [] }, layout: { positions: {} },
  };
}

export function createColumn(name: string, type: DatabaseDataType = 'TEXT', options: Partial<DatabaseColumn> = {}): DatabaseColumn {
  return {
    id: crypto.randomUUID(), name, type, nullable: false, primary: false, unique: false,
    identity: false, default: '', description: '', ...options,
  };
}

export function createTable(name: string, color: DatabaseTable['color']): DatabaseTable {
  return {
    id: crypto.randomUUID(), name, schema: 'public', description: '', color,
    columns: [createColumn('id', 'UUID', { primary: true })], checks: [], uniqueKeys: [],
  };
}

export function duplicateProject(project: DatabaseProject, name: string): DatabaseProject {
  return { ...structuredClone(project), ...pickIdentity(createProject(name)) };
}

function pickIdentity(project: DatabaseProject) {
  const { id, name, createdAt, updatedAt, revision, archived } = project;
  return { id, name, createdAt, updatedAt, revision, archived };
}
