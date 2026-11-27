import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Preferences } from '../core/preferences.ts';
import { Projects } from '../core/projects.ts';
import { download, filename, readImport } from '../core/files.ts';
import { createProject, duplicateProject, projectSchema, type DatabaseProject } from '../domain/model.ts';
import { createSample } from '../domain/sample.ts';
import { Icon } from '../shared/icon.ts';
import { Dialog } from '../shared/dialog.ts';

@Component({
  selector: 'sf-dashboard',
  imports: [Icon, Dialog, RouterLink, ReactiveFormsModule],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  readonly db = inject(Projects);
  readonly prefs = inject(Preferences);
  readonly t = this.prefs.text;
  private readonly router = inject(Router);
  readonly search = signal('');
  readonly tag = signal('');
  readonly showArchived = signal(false);
  readonly message = signal('');
  readonly busy = signal(false);
  readonly modal = signal<'create' | 'edit' | 'delete' | null>(null);
  readonly chosen = signal<DatabaseProject | null>(null);
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2000)] }),
    author: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] }),
    tags: new FormControl('', { nonNullable: true }),
    engineVersion: new FormControl<DatabaseProject['engineVersion']>('17', { nonNullable: true }),
    sample: new FormControl(false, { nonNullable: true }),
  });
  readonly tags = computed(() => [...new Set(this.db.all().flatMap(project => project.tags))].sort());
  readonly visible = computed(() => {
    const query = this.search().toLowerCase().trim();
    return this.db.all().filter(project => (this.showArchived() || !project.archived)
      && (!this.tag() || project.tags.includes(this.tag()))
      && [project.name, project.description, ...project.tags].some(value => value.toLowerCase().includes(query)));
  });

  open(mode: 'create' | 'edit' | 'delete', project: DatabaseProject | null = null) {
    this.chosen.set(project);
    this.message.set('');
    this.form.reset({
      name: project?.name ?? '', description: project?.description ?? '', author: project?.author ?? '',
      tags: project?.tags.join(', ') ?? '', engineVersion: project?.engineVersion ?? '17', sample: false,
    });
    this.modal.set(mode);
  }

  submit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const { name, description, author, tags, sample, engineVersion } = this.form.getRawValue();
    const current = this.chosen();
    const source = current ?? (sample ? createSample() : createProject(name));
    const parsed = projectSchema.safeParse({
      ...source, name, description, author, tags: [...new Set(tags.split(',').map(value => value.trim()).filter(Boolean))],
      engineVersion, updatedAt: new Date().toISOString(),
    });
    if (!parsed.success) { this.message.set(this.t('Revisa el nombre y las etiquetas.', 'Check the name and tags.')); return; }
    this.db.update(parsed.data, true);
    this.modal.set(null);
    if (!current) void this.router.navigate(['/project', parsed.data.id]);
  }

  clone(project: DatabaseProject) {
    const suffix = this.t(' (copia)', ' (copy)');
    this.db.update(duplicateProject(project, project.name.slice(0, 100 - suffix.length) + suffix), true);
    this.message.set(this.t('Proyecto duplicado.', 'Project duplicated.'));
  }

  archive(project: DatabaseProject) {
    this.db.update({ ...project, archived: !project.archived, updatedAt: new Date().toISOString() }, true);
    this.message.set(project.archived ? this.t('Proyecto restaurado.', 'Project restored.') : this.t('Proyecto archivado.', 'Project archived.'));
  }

  async remove() {
    const project = this.chosen();
    if (!project || this.busy()) return;
    this.busy.set(true);
    const removed = await this.db.remove(project.id);
    this.busy.set(false);
    if (removed) this.modal.set(null);
    this.message.set(removed ? this.t('Proyecto eliminado.', 'Project deleted.') : this.t('No se pudo eliminar el proyecto.', 'The project could not be deleted.'));
  }

  exportProject(project: DatabaseProject) {
    download(filename(project.name) + '.json', JSON.stringify(project, null, 2), 'application/json');
  }

  backup() {
    download('schemaflow-backup.json', JSON.stringify({
      format: 1, kind: 'schemaflow-backup', projects: this.db.all(),
      preferences: { language: this.prefs.language(), theme: this.prefs.theme() },
    }, null, 2), 'application/json');
  }

  async importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy()) return;
    this.busy.set(true);
    try {
      const { projects, preferences } = await readImport(file);
      if (!await this.db.importAll(projects)) throw new Error('storage');
      if (preferences) {
        this.prefs.language.set(preferences.language);
        this.prefs.theme.set(preferences.theme);
      }
      this.message.set(this.t('Proyectos importados · ', 'Projects imported · ') + projects.length);
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      this.message.set(code === 'size'
        ? this.t('El archivo supera 10 MB.', 'The file exceeds 10 MB.')
        : code === 'storage' ? this.t('No hay almacenamiento disponible para la importación.', 'Storage is unavailable for this import.')
          : this.t('El archivo contiene un formato de SchemaFlow no válido.', 'The file contains an invalid SchemaFlow format.'));
    } finally {
      this.busy.set(false);
    }
  }

  date(timestamp: string) {
    return new Intl.DateTimeFormat(this.prefs.language(), { dateStyle: 'medium' }).format(new Date(timestamp));
  }
}
