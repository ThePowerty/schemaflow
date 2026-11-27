import { backupSchema, duplicateProject, projectSchema, type DatabaseProject } from '../domain/model.ts';
import { modelHasUniqueIds } from '../engines/validation.ts';

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function filename(value: string) {
  return value.replace(/[^\p{L}\p{N}_.-]+/gu, '-').replace(/^\.+/, '') || 'schemaflow';
}

export async function readImport(file: File) {
  if (file.size > 10 * 1024 * 1024) throw new Error('size');
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('format');
  }
  const backup = backupSchema.safeParse(raw);
  const single = projectSchema.safeParse(raw);
  if (!backup.success && !single.success) throw new Error('format');
  const projects = backup.success ? backup.data.projects : single.success ? [single.data] : [];
  if (projects.some(project => !modelHasUniqueIds(project.model))) throw new Error('format');
  return {
    projects: projects.map(project => {
      const imported = duplicateProject(project, project.name);
      return { ...imported, revision: project.revision, archived: project.archived, createdAt: project.createdAt };
    }),
    preferences: backup.success ? backup.data.preferences : undefined,
  };
}
