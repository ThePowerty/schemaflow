import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Preferences } from '../core/preferences.ts';
import { Projects } from '../core/projects.ts';
import { download, filename } from '../core/files.ts';
import { record, step, type History } from '../core/history.ts';
import { COLORS, createTable, type DatabaseColumn, type DatabaseProject, type DatabaseRelationship, type DatabaseTable, type DiagramPoint } from '../domain/model.ts';
import { diagramSvg, edge, foreign, height, position, WIDTH } from '../engines/diagram.ts';
import { postgres, postgresType, type SqlOptions } from '../engines/postgres.ts';
import { validate, type Finding, type Rule } from '../engines/validation.ts';
import { Dialog } from '../shared/dialog.ts';
import { Icon } from '../shared/icon.ts';
import { Monaco } from '../shared/monaco.ts';
import { ModelForm, type FormRequest, type FormResult } from './model-form.ts';

type Mode = 'sql' | 'validation' | 'log';
type Panel = 'explorer' | 'inspector';
type Divider = Panel | 'tray';
type Gesture = { pointer: number; start: DiagramPoint; original: DiagramPoint; table?: string; moved: boolean };
type HistoryEntry = Pick<DatabaseProject, 'model' | 'layout'>;
interface LogEntry { id: string; time: Date; es: string; en: string; }
const messages: Record<Rule, [string, string]> = {
  'no-primary': ['La tabla carece de clave primaria.', 'The table has no primary key.'],
  'empty-table': ['La tabla no tiene columnas.', 'The table has no columns.'],
  'duplicate-table': ['El nombre de tabla se repite en el esquema.', 'The table name already exists in the schema.'],
  'duplicate-column': ['El nombre de columna se repite en la tabla.', 'The column name already exists in the table.'],
  'duplicate-constraint': ['El nombre de la restricción se repite.', 'The constraint name is duplicated.'],
  'missing-reference': ['La relación contiene tablas o columnas inexistentes, o pares repetidos.', 'The relationship contains missing tables or columns, or repeated pairs.'],
  'incompatible-types': ['Comprueba la compatibilidad de los tipos de ambos extremos.', 'Check the type compatibility at both ends.'],
  'target-not-unique': ['Las columnas de destino deben formar una clave única.', 'The target columns must form a unique key.'],
  'source-not-unique': ['Una relación 1:1 requiere una clave única en el origen.', 'A 1:1 relationship requires a unique source key.'],
  'set-null': ['SET NULL exige columnas que admitan nulos.', 'SET NULL requires nullable source columns.'],
  'set-default': ['SET DEFAULT exige un valor predeterminado para columnas obligatorias.', 'SET DEFAULT requires defaults for non-nullable source columns.'],
  'identity': ['La identidad requiere un entero sin valor predeterminado explícito.', 'Identity requires an integer without an explicit default.'],
  'identifier-length': ['El identificador supera 63 bytes en PostgreSQL.', 'The identifier exceeds 63 bytes in PostgreSQL.'],
  'primary-width': ['La clave primaria supera 32 columnas.', 'The primary key exceeds 32 columns.'],
  'numeric-precision': ['La precisión NUMERIC no puede superar 1000.', 'NUMERIC precision cannot exceed 1000.'],
};

@Component({
  selector: 'sf-designer',
  imports: [Icon, RouterLink, Dialog, ModelForm, Monaco, CdkDrag, CdkDropList, CdkDragHandle],
  templateUrl: './designer.html',
  host: { '(document:keydown)': 'keyboard($event)', '(document:keyup.space)': 'space.set(false)', '(window:blur)': 'space.set(false)' },
})
export class Designer {
  readonly db = inject(Projects);
  readonly prefs = inject(Preferences);
  readonly t = this.prefs.text;
  private readonly route = inject(ActivatedRoute);
  private readonly routeParams = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  private readonly router = inject(Router);
  private readonly viewport = viewChild<ElementRef<HTMLDivElement>>('viewport');
  private readonly shell = viewChild<ElementRef<HTMLDivElement>>('shell');
  private readonly destroy = inject(DestroyRef);
  readonly projectId = computed(() => this.routeParams().get('id') ?? this.db.all().find(project => !project.archived)?.id);
  readonly project = computed(() => {
    const id = this.projectId();
    return id ? this.db.get(id) : undefined;
  });
  readonly marked = signal<string[]>([]);
  readonly selected = computed(() => this.project()?.model.tables.find(table => table.id === this.marked().at(-1)));
  readonly search = signal('');
  readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  readonly shownSchemas = computed(() => {
    const query = this.search().toLowerCase().trim();
    const tables = (this.project()?.model.tables ?? []).filter(table =>
      [table.name, table.schema, ...table.columns.map(column => column.name)].some(name => name.toLowerCase().includes(query)));
    return [...new Set(tables.map(table => table.schema))].map(name => ({ name, tables: tables.filter(table => table.schema === name) }));
  });
  readonly collapsed = signal<string[]>([]);
  readonly showRelations = signal(false);
  readonly mode = signal<Mode>('sql');
  readonly tray = signal(true);
  readonly explorerWidth = signal<number | null>(null);
  readonly inspectorWidth = signal<number | null>(null);
  readonly trayHeight = signal<number | null>(null);
  private divider?: { axis: Divider; start: number; size: number; pointer: number };
  readonly left = signal(true);
  readonly right = signal(true);
  readonly panel = signal<Panel | null>(null);
  readonly grid = signal(true);
  readonly snap = signal(false);
  readonly scale = signal(1);
  readonly scaleLabel = computed(() => Math.round(this.scale() * 100) + '%');
  readonly pan = signal({ x: 0, y: 0 });
  readonly drag = signal<{ table: string; point: DiagramPoint } | null>(null);
  readonly space = signal(false);
  readonly panning = signal(false);
  readonly viewportSize = signal({ x: 0, y: 0 });
  readonly history = signal<History<HistoryEntry>>({ before: [], after: [] });
  readonly logs = signal<LogEntry[]>([]);
  readonly modal = signal<'settings' | 'export' | 'delete' | null>(null);
  readonly form = signal<FormRequest | null>(null);
  readonly sqlEdit = signal(false);
  readonly draft = signal('');
  readonly options = signal<Required<SqlOptions>>({ ifNotExists: false, includeComments: true, includeRelationships: true, transaction: false });
  readonly width = WIDTH;
  readonly autoSql = computed(() => {
    const project = this.project();
    return project ? postgres.generate(project.model, this.options()) : '';
  });
  readonly sqlText = computed(() => this.sqlEdit() ? this.draft() : this.autoSql());
  readonly sqlLines = computed(() => this.autoSql().trimEnd().split('\n').map(line => tokenize(line)));
  readonly findings = computed(() => this.project() ? validate(this.project()!.model) : []);

  readonly relationEdges = computed(() => {
    const project = this.project();
    if (!project) return [];
    const temporary = this.drag();
    const positions = temporary ? { ...project.layout.positions, [temporary.table]: temporary.point } : project.layout.positions;
    return project.model.relationships.map(link => ({ id: link.id, value: edge(project, link, positions) }));
  });
  readonly keyMarkers = computed(() => {
    const markers = new Set<string>();
    for (const link of this.project()?.model.relationships ?? []) {
      for (const pair of link.columns) markers.add(pair.source);
    }
    return markers;
  });
  readonly transform = computed(() => 'translate(' + this.pan().x + 'px,' + this.pan().y + 'px) scale(' + this.scale() + ')');
  readonly mapBounds = computed(() => {
    const project = this.project();
    const tables = project?.model.tables ?? [];
    return {
      width: Math.max(760, ...tables.map(table => this.point(table).x + WIDTH + 35)),
      height: Math.max(485, ...tables.map(table => this.point(table).y + height(table) + 28)),
    };
  });
  readonly toast = signal('');
  private toastTimer?: ReturnType<typeof setTimeout>;
  private gesture?: Gesture;
  private clipboard: DatabaseTable[] = [];
  private lastProject?: string;
  private initializedCanvas?: string;
  private observer?: ResizeObserver;

  constructor() {
    effect(() => {
      const project = this.project();
      if (!project || project.id === this.lastProject) return;
      this.lastProject = project.id;
      this.marked.set(project.model.tables[0] ? [project.model.tables[0].id] : []);
      this.history.set({ before: [], after: [] });
      this.logs.set([]);
      this.sqlEdit.set(false);
      this.search.set('');
      if (!this.routeParams().get('id')) void this.router.navigate(['/project', project.id], { replaceUrl: true });
    });
    effect(onCleanup => {
      const viewport = this.viewport()?.nativeElement;
      if (!viewport) return;
      this.observer = new ResizeObserver(entries => {
        const { width, height } = entries[0].contentRect;
        this.viewportSize.set({ x: width, y: height });
        const project = this.project();
        if (project && project.id !== this.initializedCanvas && width > 0 && height > 0) {
          this.initializedCanvas = project.id;
          this.fit();
          if (project.model.tables.length > 0) this.zoom(Math.min(1.08, this.scale() * 1.035));
        }
      });
      this.observer.observe(viewport);
      const wheel = (event: WheelEvent) => this.wheel(event);
      viewport.addEventListener('wheel', wheel, { passive: false });
      onCleanup(() => { this.observer?.disconnect(); viewport.removeEventListener('wheel', wheel); });
    });
    afterNextRender(() => this.destroy.onDestroy(() => {
      clearTimeout(this.toastTimer);
      const id = this.projectId();
      if (id && this.db.pending().has(id)) void this.db.flush(id);
    }));
  }

  point(table: DatabaseTable) {
    const moving = this.drag();
    if (moving?.table === table.id) return moving.point;
    return position(this.project()!, table);
  }

  tableHeight = height;
  hasColumns(table: DatabaseTable) { return table.columns.length > 0; }
  ifMobileClose() { if (window.innerWidth <= 1050) this.panel.set(null); }
  activateNode(event: MouseEvent, id: string) {
    if (event.detail === 0) this.select(id, event.shiftKey || event.ctrlKey || event.metaKey);
  }
  selectionNames() {
    return this.project()?.model.tables.filter(table => this.marked().includes(table.id)).map(table => table.name).join(', ');
  }
  setEngine(engineVersion: DatabaseProject['engineVersion']) {
    const project = this.project();
    if (project && project.engineVersion !== engineVersion) this.db.update({ ...project, engineVersion, updatedAt: new Date().toISOString() });
  }
  dataType = postgresType;
  relationName(id: string) { return this.project()?.model.tables.find(table => table.id === id)?.name ?? '—'; }
  explanation(finding: Finding) { return this.t(...messages[finding.rule]); }
  logTime(time: Date) { return new Intl.DateTimeFormat(this.prefs.language(), { timeStyle: 'medium' }).format(time); }
  isForeign(table: DatabaseTable, column: DatabaseColumn) { return this.keyMarkers().has(column.id) || foreign(this.project()!, table, column.id); }

  select(id: string, append = false) {
    if (!append) this.marked.set([id]);
    else this.marked.update(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]);
  }

  inspect(id: string) {
    this.select(id);
    if (window.innerWidth <= 1050) this.panel.set('inspector');
    else this.right.set(true);
  }

  toggleSchema(name: string) {
    this.collapsed.update(schemas => schemas.includes(name) ? schemas.filter(value => value !== name) : [...schemas, name]);
  }

  startResize(event: PointerEvent, axis: Divider) {
    if (event.button !== 0) return;
    const handle = event.currentTarget as HTMLElement;
    this.divider = { axis, start: this.resizeCoordinate(event, axis), size: this.panelSize(axis), pointer: event.pointerId };
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  moveResize(event: PointerEvent) {
    const divider = this.divider;
    if (!divider || divider.pointer !== event.pointerId) return;
    const delta = this.resizeCoordinate(event, divider.axis) - divider.start;
    this.resize(divider.axis, divider.size + delta);
  }

  stopResize(event: PointerEvent) {
    if (this.divider?.pointer === event.pointerId) this.divider = undefined;
  }

  keyboardResize(event: KeyboardEvent, axis: Divider) {
    const keys = axis === 'tray' ? ['ArrowUp', 'ArrowDown']
      : axis === 'explorer' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
    const change = keys.indexOf(event.key);
    if (change < 0) return;
    event.preventDefault();
    this.resize(axis, this.panelSize(axis) + (change === 0 ? 16 : -16));
  }

  trayMaximum() { return Math.round(innerHeight * 0.55); }
  panelSize(axis: Divider) {
    const selector = axis === 'tray' ? '.sql-tray' : axis === 'explorer' ? '.explorer' : '.inspector';
    const panel = this.shell()?.nativeElement.querySelector<HTMLElement>(selector);
    return (axis === 'tray' ? panel?.offsetHeight : panel?.offsetWidth) ?? 0;
  }

  private resizeCoordinate(event: PointerEvent, axis: Divider) {
    return axis === 'tray' ? -event.clientY : axis === 'inspector' ? -event.clientX : event.clientX;
  }

  private resize(axis: Divider, size: number) {
    if (axis === 'tray') this.trayHeight.set(Math.round(Math.max(125, Math.min(this.trayMaximum(), size))));
    else {
      const width = Math.round(Math.max(160, Math.min(420, innerWidth * 0.35, size)));
      (axis === 'explorer' ? this.explorerWidth : this.inspectorWidth).set(width);
    }
  }

  togglePanel(panel: Panel) {
    if (window.innerWidth <= 1050) this.panel.set(this.panel() === panel ? null : panel);
    else if (panel === 'explorer') this.left.update(value => !value);
    else this.right.update(value => !value);
  }

  tab(mode: Mode) { this.mode.set(mode); this.tray.set(true); }

  copySql() {
    void navigator.clipboard.writeText(this.sqlText()).then(() => this.notify(this.t('SQL copiado.', 'SQL copied.')))
      .catch(() => this.notify(this.t('No se pudo acceder al portapapeles.', 'Clipboard access failed.')));
  }

  editSql() { this.draft.set(this.autoSql()); this.sqlEdit.set(true); }
  downloadSql() { download(filename(this.project()!.name) + '.sql', this.sqlText(), 'application/sql;charset=utf-8'); }
  exportJson() { download(filename(this.project()!.name) + '.json', JSON.stringify(this.project(), null, 2), 'application/json'); this.modal.set(null); }
  exportDiagram() { download(filename(this.project()!.name) + '.svg', diagramSvg(this.project()!), 'image/svg+xml'); this.modal.set(null); }
  updateOption(key: keyof SqlOptions, value: boolean) { this.options.update(options => ({ ...options, [key]: value })); }
  generate() { this.tab('sql'); this.sqlEdit.set(false); this.notify(this.t('SQL actualizado.', 'SQL updated.')); }

  newTable() { this.form.set({ kind: 'table' }); }
  editTable() { const table = this.selected(); if (table) this.form.set({ kind: 'table', table }); }
  editPosition() { const table = this.selected(); if (table) this.form.set({ kind: 'position', table, position: this.point(table) }); }
  editColumn(column?: DatabaseColumn) { const table = this.selected(); if (table) this.form.set({ kind: 'column', table, column }); }
  editConstraints() { const table = this.selected(); if (table) this.form.set({ kind: 'constraints', table }); }
  editRelation(relation?: DatabaseRelationship) { this.form.set({ kind: 'relation', relation, table: this.selected() }); }

  apply(result: FormResult) {
    const current = this.project();
    if (!current) return;
    const project = result.kind === 'position'
      ? { ...current, layout: { positions: { ...current.layout.positions } } }
      : structuredClone(current);
    const lookup = (id: string) => project.model.tables.find(table => table.id === id);
    switch (result.kind) {
      case 'table': {
        const table = result.tableId
          ? lookup(result.tableId)!
          : createTable(result.name, COLORS[project.model.tables.length % COLORS.length]);
        Object.assign(table, { name: result.name, schema: result.schema, description: result.description, color: result.color });
        if (!result.tableId) {
          project.layout.positions[table.id] = this.openPosition(project);
          project.model.tables.push(table);
        }
        this.select(table.id);
        break;
      }
      case 'column': {
        const table = lookup(result.tableId)!;
        const index = table.columns.findIndex(column => column.id === result.column.id);
        if (index < 0) table.columns.push(result.column);
        else table.columns[index] = result.column;
        if (result.index !== undefined) moveItemInArray(table.columns, index < 0 ? table.columns.length - 1 : index, result.index);
        break;
      }
      case 'remove-column': {
        const table = lookup(result.tableId)!;
        table.columns = table.columns.filter(column => column.id !== result.columnId);
        table.uniqueKeys = table.uniqueKeys.filter(key => !key.includes(result.columnId));
        project.model.relationships = project.model.relationships.filter(link => !link.columns.some(pair => pair.source === result.columnId || pair.target === result.columnId));
        break;
      }
      case 'position':
        project.layout.positions[result.tableId] = result.position;
        break;
      case 'constraints': {
        const table = lookup(result.tableId)!;
        table.checks = result.checks;
        table.uniqueKeys = result.uniqueKeys;
        break;
      }
      case 'junction':
        project.layout.positions[result.table.id] = this.openPosition(project);
        project.model.tables.push(result.table);
        project.model.relationships.push(...result.links);
        this.select(result.table.id);
        this.showRelations.set(true);
        break;
      case 'relation':
        project.model.relationships = [...project.model.relationships.filter(link => link.id !== result.relation.id), result.relation];
        this.showRelations.set(true);
        break;
      case 'remove-relation':
        project.model.relationships = project.model.relationships.filter(link => link.id !== result.relationId);
        break;
    }
    this.commit(project, 'Modelo actualizado', 'Model updated');
    this.form.set(null);
  }

  orderColumns(event: CdkDragDrop<DatabaseColumn[]>) {
    if (event.previousIndex === event.currentIndex) return;
    const selected = this.selected();
    const project = structuredClone(this.project()!);
    const table = project.model.tables.find(item => item.id === selected?.id);
    if (!table) return;
    moveItemInArray(table.columns, event.previousIndex, event.currentIndex);
    this.commit(project, 'Columnas reordenadas', 'Columns reordered');
  }

  deleteSelected() {
    const current = this.project();
    const ids = new Set(this.marked());
    if (!current || !ids.size) return;
    const project = structuredClone(current);
    project.model.tables = project.model.tables.filter(table => !ids.has(table.id));
    project.model.relationships = project.model.relationships.filter(link => !ids.has(link.source) && !ids.has(link.target));
    for (const id of ids) delete project.layout.positions[id];
    this.commit(project, 'Tablas eliminadas', 'Tables deleted');
    this.marked.set([]);
    this.modal.set(null);
  }

  copyTables() {
    this.clipboard = structuredClone(this.project()?.model.tables.filter(table => this.marked().includes(table.id)) ?? []);
    if (this.clipboard.length) this.notify(this.t('Tablas copiadas.', 'Tables copied.'));
  }

  pasteTables(duplicate = false) {
    const current = this.project();
    if (!current) return;
    const sources = duplicate ? current.model.tables.filter(table => this.marked().includes(table.id)) : this.clipboard;
    if (!sources.length) return;
    const project = structuredClone(current);
    const ids: string[] = [];
    for (const source of sources) {
      if (project.model.tables.length >= 500) break;
      const table = structuredClone(source);
      table.id = crypto.randomUUID();
      let count = 1;
      do {
        const suffix = count === 1 ? '_copy' : '_copy_' + count;
        table.name = [...source.name].slice(0, 63 - suffix.length).join('') + suffix;
        while (new TextEncoder().encode(table.name).length > 63) table.name = [...table.name.slice(0, -suffix.length)].slice(0, -1).join('') + suffix;
        count++;
      } while (project.model.tables.some(item => item.schema === table.schema && item.name === table.name));
      const columnIds = new Map<string, string>();
      table.columns.forEach(column => { const id = crypto.randomUUID(); columnIds.set(column.id, id); column.id = id; });
      table.checks.forEach(check => check.id = crypto.randomUUID());
      table.uniqueKeys = table.uniqueKeys.map(key => key.map(id => columnIds.get(id)!).filter(Boolean)).filter(key => key.length);
      project.layout.positions[table.id] = this.openPosition(project);
      project.model.tables.push(table);
      ids.push(table.id);
    }
    if (ids.length) {
      this.commit(project, 'Tablas duplicadas', 'Tables duplicated');
      this.marked.set(ids);
    }
  }

  historyStep(direction: 'undo' | 'redo') {
    const project = this.project();
    if (!project) return;
    const event = step(this.history(), this.snapshot(project), direction);
    if (!event) return;
    this.history.set(event.history);
    this.marked.update(ids => ids.filter(id => event.state.model.tables.some(table => table.id === id)));
    const [es, en] = direction === 'undo' ? ['Cambio deshecho', 'Change undone'] : ['Cambio rehecho', 'Change redone']; this.save({ ...project, ...event.state }, es, en);
  }

  layoutTables() {
    const current = this.project();
    if (!current || !current.model.tables.length) return;
    const project = { ...current, layout: { positions: { ...current.layout.positions } } };
    const columns = Math.max(3, Math.ceil(Math.sqrt(project.model.tables.length)));
    let y = 48;
    for (let index = 0; index < project.model.tables.length; index += columns) {
      if (y > 20000) {
        this.notify(this.t('El diagrama supera el área de organización automática.', 'The diagram exceeds the automatic layout area.'));
        return;
      }
      const row = project.model.tables.slice(index, index + columns);
      row.forEach((table, column) => project.layout.positions[table.id] = { x: 44 + column * (WIDTH + 75), y });
      y += Math.max(...row.map(height)) + 66;
    }
    this.commit(project, 'Tablas organizadas', 'Tables arranged');
    this.fit();
  }

  fit() {
    const viewport = this.viewport()?.nativeElement;
    const project = this.project();
    if (!viewport || !project) return;
    const tables = project.model.tables;
    if (!tables.length) { this.scale.set(1); this.pan.set({ x: 0, y: 0 }); return; }
    const min = { x: Math.min(...tables.map(table => this.point(table).x)), y: Math.min(...tables.map(table => this.point(table).y)) };
    const max = { x: Math.max(...tables.map(table => this.point(table).x + WIDTH)), y: Math.max(...tables.map(table => this.point(table).y + height(table))) };
    const width = max.x - min.x;
    const heightPx = max.y - min.y;
    const scale = Math.max(0.12, Math.min(1.18, (viewport.clientWidth - 116) / width, (viewport.clientHeight - 88) / heightPx));
    this.scale.set(scale);
    this.pan.set({ x: (viewport.clientWidth - width * scale) / 2 - min.x * scale, y: (viewport.clientHeight - heightPx * scale) / 2 - min.y * scale - (viewport.clientHeight > 525 ? 10 : 2) });
  }

  zoom(next: number, anchor?: DiagramPoint) {
    const viewport = this.viewport()?.nativeElement;
    if (!viewport) return;
    const scale = Math.min(2, Math.max(0.12, next));
    const point = anchor ?? { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 };
    const pan = this.pan();
    const ratio = scale / this.scale();
    this.pan.set({ x: point.x - (point.x - pan.x) * ratio, y: point.y - (point.y - pan.y) * ratio });
    this.scale.set(scale);
  }

  wheel(event: WheelEvent) {
    if ((event.target as HTMLElement).closest('.canvas-controls,.minimap')) return;
    event.preventDefault();
    const rect = this.viewport()!.nativeElement.getBoundingClientRect();
    this.zoom(this.scale() * Math.exp(-Math.max(-130, Math.min(130, event.deltaY)) * 0.002), { x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  minimapCenter(event: MouseEvent) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const map = this.mapBounds();
    const scale = Math.min(rect.width / map.width, rect.height / map.height);
    const point = event.detail === 0 ? { x: map.width / 2, y: map.height / 2 } : {
      x: (event.clientX - rect.left - (rect.width - map.width * scale) / 2) / scale,
      y: (event.clientY - rect.top - (rect.height - map.height * scale) / 2) / scale,
    };
    this.pan.set({ x: this.viewportSize().x / 2 - point.x * this.scale(), y: this.viewportSize().y / 2 - point.y * this.scale() });
  }

  pointerStart(event: PointerEvent, table?: DatabaseTable) {
    if (this.gesture || event.button !== 0 && event.button !== 1) return;
    const target = event.target as HTMLElement;
    if (!table && target.closest('button,a,input')) return;
    event.stopPropagation();
    const isPan = !table || event.button === 1 || this.space();
    if (table && !isPan) this.select(table.id, event.shiftKey || event.ctrlKey || event.metaKey);
    const viewport = this.viewport()?.nativeElement;
    if (!viewport) return;
    if (isPan) {
      event.preventDefault();
      viewport.focus({ preventScroll: true });
      viewport.setPointerCapture(event.pointerId);
    }
    this.gesture = {
      pointer: event.pointerId, start: { x: event.clientX, y: event.clientY },
      original: isPan ? this.pan() : this.point(table), table: isPan ? undefined : table.id, moved: false,
    };
  }

  pointerMove(event: PointerEvent) {
    const gesture = this.gesture;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    const x = event.clientX - gesture.start.x;
    const y = event.clientY - gesture.start.y;
    if (!gesture.moved && Math.hypot(x, y) < 4) return;
    if (!gesture.moved && gesture.table) this.viewport()?.nativeElement.setPointerCapture(event.pointerId);
    gesture.moved = true;
    if (!gesture.table) {
      this.panning.set(true);
      this.pan.set({ x: gesture.original.x + x, y: gesture.original.y + y });
      return;
    }
    const adjust = (value: number) => Math.max(0, Math.min(20000, this.snap() ? Math.round(value / 20) * 20 : Math.round(value)));
    this.drag.set({ table: gesture.table, point: { x: adjust(gesture.original.x + x / this.scale()), y: adjust(gesture.original.y + y / this.scale()) } });
  }

  pointerEnd(event: PointerEvent, cancel = false) {
    const gesture = this.gesture;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    this.gesture = undefined;
    this.panning.set(false);
    const visual = this.drag();
    this.drag.set(null);
    if (cancel) return;
    const current = this.project();
    if (current && visual) {
      this.commit({ ...current, layout: { positions: { ...current.layout.positions, [visual.table]: visual.point } } }, 'Tabla movida', 'Table moved');
    } else if (!gesture.moved && !gesture.table) this.marked.set([]);
  }

  clearPointer(event: PointerEvent) {
    if (!this.viewport()?.nativeElement.hasPointerCapture(event.pointerId)) this.pointerEnd(event, true);
  }

  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await this.shell()?.nativeElement.requestFullscreen();
    } catch { this.notify(this.t('Pantalla completa no disponible.', 'Fullscreen is unavailable.')); }
  }

  keyboard(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (!this.project() || this.modal() || this.form() || target?.closest('input,textarea,select,[contenteditable="true"],.monaco-editor')) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') { this.panel.set(null); this.marked.set([]); return; }
    if (key === ' ' && target?.closest('.viewport') && !target.closest('button')) {
      this.space.set(true); event.preventDefault(); return;
    }
    if (key === 'delete' && this.marked().length) {
      event.preventDefault(); this.modal.set('delete'); return;
    }
    if (!event.ctrlKey && !event.metaKey) return;
    switch (key) {
      case 's': { event.preventDefault(); void this.db.flush(this.project()!.id); break; }
      case 'z': { event.preventDefault(); this.historyStep(event.shiftKey ? 'redo' : 'undo'); break; }
      case 'y': { event.preventDefault(); this.historyStep('redo'); break; }
      case 'k': {
        event.preventDefault();
        this.left.set(true);
        if (window.innerWidth <= 1050) this.panel.set('explorer');
        requestAnimationFrame(() => this.searchBox()?.nativeElement.focus());
        break;
      }
      case 'a': {
        if (!target?.closest('.viewport')) break;
        event.preventDefault(); this.marked.set(this.project()!.model.tables.map(table => table.id)); break;
      }
      case 'c': {
        if (String(window.getSelection()).length || !this.marked().length) break;
        event.preventDefault(); this.copyTables(); break;
      }
      case 'v': {
        if (!this.clipboard.length) break;
        event.preventDefault(); this.pasteTables(); break;
      }
      case 'd': {
        if (!this.marked().length) break;
        event.preventDefault(); this.pasteTables(true); break;
      }
    }
  }

  private snapshot(project: DatabaseProject): HistoryEntry {
    return { model: project.model, layout: project.layout };
  }

  private commit(project: DatabaseProject, es: string, en: string) {
    const current = this.project();
    if (!current) return;
    this.history.update(history => record(history, this.snapshot(current)));
    this.save(project, es, en);
  }

  private save(project: DatabaseProject, es: string, en: string) {
    const revision = this.project()!.revision + (project.model === this.project()!.model ? 0 : 1);
    this.db.update({ ...project, revision, updatedAt: new Date().toISOString() });
    this.logs.update(log => [{ id: crypto.randomUUID(), time: new Date(), es, en }, ...log.slice(0, 69)]);
  }

  private openPosition(project: DatabaseProject) {
    for (let index = 0; index < 510; index++) {
      const x = 45 + index % 4 * (WIDTH + 66);
      const y = 55 + Math.floor(index / 4) * 235;
      if (y > 20000) break;
      if (project.model.tables.every(table => {
        const point = position(project, table);
        return x + WIDTH + 20 < point.x || x > point.x + WIDTH + 20 || y + 175 < point.y || y > point.y + height(table) + 20;
      })) return { x, y };
    }
    return { x: 45, y: 55 };
  }

  private notify(message: string) {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 3200);
  }
}

const SQL_KEYWORDS = new Set('CREATE TABLE SCHEMA IF NOT EXISTS ALTER ADD CONSTRAINT FOREIGN KEY REFERENCES ON DELETE UPDATE CASCADE RESTRICT SET NULL DEFAULT NO ACTION UNIQUE CHECK COMMENT COLUMN IS BEGIN COMMIT PRIMARY GENERATED BY AS IDENTITY'.split(' '));
const SQL_TYPES = new Set('UUID SMALLINT INTEGER BIGINT NUMERIC REAL DOUBLE PRECISION BOOLEAN CHAR VARCHAR TEXT DATE TIME TIMESTAMP TIMESTAMPTZ JSON JSONB BYTEA NOW'.split(' '));

function tokenize(line: string): { text: string; kind: string }[] {
  return (line.match(/E?'(?:[^'\\]|\\.|'')*'|"(?:[^"]|"")*"|[A-Za-z_]+|[^A-Za-z_'"]+|./gu) ?? []).map(text => ({
    text,
    kind: text.startsWith('"') ? 'sql-ident' : text.startsWith("'") || text.startsWith("E'") ? 'sql-string'
      : SQL_KEYWORDS.has(text) ? 'sql-keyword' : SQL_TYPES.has(text) ? 'sql-type' : '',
  }));
}
