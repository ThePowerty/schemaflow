import { Injectable, computed, signal } from '@angular/core';
import Dexie, { type Table } from 'dexie';
import { type DatabaseProject } from '../domain/model.ts';
import { createSample } from '../domain/sample.ts';

class SchemaFlowDatabase extends Dexie {
  projects!: Table<DatabaseProject, string>;
  metadata!: Table<{ id: string }, string>;

  constructor() {
    super('schemaflow');
    this.version(1).stores({ projects: 'id, updatedAt', metadata: 'id' });
  }
}

@Injectable({ providedIn: 'root' })
export class Projects {
  private readonly db = new SchemaFlowDatabase();
  private readonly entries = signal<DatabaseProject[]>([]);
  readonly all = computed(() => this.entries().toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  readonly ready = signal(false);
  readonly failed = signal(false);
  readonly pending = signal(new Set<string>());
  readonly failures = signal(new Set<string>());
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly queues = new Map<string, Promise<void>>();

  constructor() {
    void this.load();
    window.addEventListener('pagehide', () => {
      for (const id of this.timers.keys()) void this.flush(id);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        for (const id of this.timers.keys()) void this.flush(id);
      }
    });
  }

  async load() {
    this.failed.set(false);
    try {
      await this.db.transaction('rw', [this.db.projects, this.db.metadata], async () => {
        if (!await this.db.metadata.get('initialized')) {
          if (!await this.db.projects.count()) await this.db.projects.add(createSample());
          await this.db.metadata.put({ id: 'initialized' });
        }
      });
      this.entries.set(await this.db.projects.toArray());
    } catch {
      this.failed.set(true);
    } finally {
      this.ready.set(true);
    }
  }

  get(id: string): DatabaseProject | undefined {
    return this.entries().find(project => project.id === id);
  }

  update(project: DatabaseProject, immediate = false) {
    this.entries.update(current => [...current.filter(item => item.id !== project.id), project]);
    this.mark(this.pending, project.id, true);
    this.mark(this.failures, project.id, false);
    clearTimeout(this.timers.get(project.id));
    if (immediate) void this.flush(project.id);
    else this.timers.set(project.id, setTimeout(() => void this.flush(project.id), 450));
  }

  async flush(id: string) {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    const project = this.get(id);
    if (!project) return;
    this.mark(this.pending, id, true);
    this.mark(this.failures, id, false);
    await this.enqueue(id, async () => {
      try {
        await this.db.projects.put(project);
      } catch {
        if (this.get(id) === project) this.mark(this.failures, id, true);
      } finally {
        if (this.get(id) === project) this.mark(this.pending, id, false);
      }
    });
  }

  async remove(id: string) {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    let removed = false;
    await this.enqueue(id, async () => {
      try {
        await this.db.projects.delete(id);
        this.entries.update(projects => projects.filter(project => project.id !== id));
        this.mark(this.failures, id, false);
        this.mark(this.pending, id, false);
        removed = true;
      } catch {
        this.mark(this.failures, id, true);
        this.mark(this.pending, id, false);
      }
    });
    return removed;
  }

  async importAll(projects: DatabaseProject[]) {
    try {
      await this.db.transaction('rw', this.db.projects, () => this.db.projects.bulkAdd(projects));
      this.entries.update(items => [...items, ...projects]);
      return true;
    } catch {
      return false;
    }
  }

  private async enqueue(id: string, write: () => Promise<void>) {
    const next = (this.queues.get(id) ?? Promise.resolve()).then(write);
    this.queues.set(id, next);
    await next;
    if (this.queues.get(id) === next) this.queues.delete(id);
  }

  private mark(state: typeof this.pending, id: string, set: boolean) {
    state.update(current => {
      const next = new Set(current);
      if (set) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
