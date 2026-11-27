import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Preferences } from '../core/preferences.ts';
import {
  ACTIONS, COLORS, DATA_TYPES, columnSchema, createColumn, relationshipSchema, tableSchema,
  type DatabaseColumn, type DatabaseProject, type DatabaseRelationship, type DatabaseTable, type DiagramPoint,
} from '../domain/model.ts';
import { createJunction } from '../domain/junction.ts';
import { validate } from '../engines/validation.ts';
import { Dialog } from '../shared/dialog.ts';
import { Icon } from '../shared/icon.ts';

export type FormRequest =
  | { kind: 'table'; table?: DatabaseTable }
  | { kind: 'column'; table: DatabaseTable; column?: DatabaseColumn }
  | { kind: 'position'; table: DatabaseTable; position: DiagramPoint }
  | { kind: 'constraints'; table: DatabaseTable }
  | { kind: 'relation'; table?: DatabaseTable; relation?: DatabaseRelationship };

export type FormResult =
  | { kind: 'table'; tableId?: string; name: string; schema: string; description: string; color: DatabaseTable['color'] }
  | { kind: 'column'; tableId: string; column: DatabaseColumn; index?: number }
  | { kind: 'remove-column'; tableId: string; columnId: string }
  | { kind: 'position'; tableId: string; position: DiagramPoint }
  | { kind: 'constraints'; tableId: string; checks: DatabaseTable['checks']; uniqueKeys: DatabaseTable['uniqueKeys'] }
  | { kind: 'relation'; relation: DatabaseRelationship }
  | { kind: 'junction'; table: DatabaseTable; links: DatabaseRelationship[] }
  | { kind: 'remove-relation'; relationId: string };

const identifier = /^[\p{L}_][\p{L}\p{N}_$]*$/u;
const validIdentifier = (text: string) => identifier.test(text) && new TextEncoder().encode(text).length <= 63;
const control = <T>(value: T) => new FormControl<T>(value, { nonNullable: true });

@Component({
  selector: 'sf-model-form',
  imports: [Dialog, Icon, ReactiveFormsModule],
  templateUrl: './model-form.html',
})
export class ModelForm implements OnInit {
  readonly request = input.required<FormRequest>();
  readonly project = input.required<DatabaseProject>();
  readonly closed = output<void>();
  readonly saved = output<FormResult>();
  readonly t = inject(Preferences).text;
  readonly types = DATA_TYPES;
  readonly colors = COLORS;
  readonly actions = ACTIONS;
  readonly error = signal('');
  readonly confirming = signal(false);
  readonly pairs = signal<DatabaseRelationship['columns']>([]);
  readonly source = signal('');
  readonly target = signal('');
  readonly sourceColumns = computed(() => this.project().model.tables.find(table => table.id === this.source())?.columns ?? []);
  readonly targetColumns = computed(() => this.project().model.tables.find(table => table.id === this.target())?.columns ?? []);
  readonly type = signal<DatabaseColumn['type']>('TEXT');
  readonly relationKind = signal<DatabaseRelationship['cardinality'] | 'many-many'>('one-many');
  readonly checkEntries = signal<DatabaseTable['checks']>([]);
  readonly uniqueEntries = signal<DatabaseTable['uniqueKeys']>([]);
  readonly form = new FormGroup({
    name: control(''), schema: control('public'), description: control(''), color: control<DatabaseTable['color']>('violet'),
    type: control<DatabaseColumn['type']>('TEXT'), length: control<number | null>(null), scale: control<number | null>(null),
    primary: control(false), nullable: control(false), unique: control(false), identity: control(false),
    default: control(''), index: control<number | null>(null),
    x: control(0), y: control(0),
    cardinality: control<DatabaseRelationship['cardinality'] | 'many-many'>('one-many'),
    onDelete: control<DatabaseRelationship['onDelete']>('NO ACTION'), onUpdate: control<DatabaseRelationship['onUpdate']>('NO ACTION'),
  });

  title() {
    const req = this.request();
    switch (req.kind) {
      case 'table': return req.table ? this.t('Editar tabla', 'Edit table') : this.t('Nueva tabla', 'New table');
      case 'column': return req.column ? this.t('Editar columna', 'Edit column') : this.t('Nueva columna', 'New column');
      case 'position': return this.t('Posición de la tabla', 'Table position');
      case 'constraints': return this.t('Restricciones de tabla', 'Table constraints');
      case 'relation': return req.relation ? this.t('Editar relación', 'Edit relationship') : this.t('Nueva relación', 'New relationship');
    }
  }

  ngOnInit() {
    const req = this.request();
    if (req.kind === 'table') {
      this.form.patchValue(req.table ?? { color: COLORS[this.project().model.tables.length % COLORS.length] });
    } else if (req.kind === 'column') {
      if (req.column) this.form.patchValue({ ...req.column, index: req.table.columns.indexOf(req.column) + 1 });
      this.type.set(req.column?.type ?? 'TEXT');
    } else if (req.kind === 'position') {
      this.form.patchValue(req.position);
    } else if (req.kind === 'constraints') {
      this.checkEntries.set(structuredClone(req.table.checks));
      this.uniqueEntries.set(structuredClone(req.table.uniqueKeys));
    } else if (req.kind === 'relation') {
      const candidates = this.project().model.tables.filter(table => table.columns.length);
      this.source.set(req.relation?.source ?? candidates.find(table => table.id === req.table?.id)?.id ?? candidates[0]?.id ?? '');
      this.target.set(req.relation?.target ?? candidates.find(table => table.id !== this.source())?.id ?? this.source());
      this.pairs.set(req.relation?.columns.map(pair => ({ ...pair })) ?? [this.defaultPair()]);
      this.form.patchValue(req.relation ?? { name: this.relationLabel() });
      this.relationKind.set(req.relation?.cardinality ?? 'one-many');
    }
  }

  setType(value: DatabaseColumn['type']) {
    this.type.set(value);
    if (!['SMALLINT', 'INTEGER', 'BIGINT'].includes(value)) this.form.controls.identity.setValue(false);
  }

  setKind(kind: DatabaseRelationship['cardinality'] | 'many-many') {
    const previousName = this.relationLabel();
    this.relationKind.set(kind);
    if (this.form.controls.name.value === previousName) this.form.controls.name.setValue(this.relationLabel());
  }

  setEnd(end: 'source' | 'target', value: string) {
    const previousName = this.relationLabel();
    this[end].set(value);
    this.pairs.set([this.defaultPair()]);
    if (previousName === this.form.controls.name.value) this.form.controls.name.setValue(this.relationLabel());
  }

  addPair() { this.pairs.update(pairs => [...pairs, this.defaultPair()]); }
  removePair(index: number) { this.pairs.update(pairs => pairs.filter((_, position) => position !== index)); }
  updatePair(index: number, end: 'source' | 'target', value: string) {
    const previousName = this.relationLabel();
    this.pairs.update(pairs => pairs.map((pair, position) => position === index ? { ...pair, [end]: value } : pair));
    if (previousName === this.form.controls.name.value) this.form.controls.name.setValue(this.relationLabel());
  }

  addCheck() { this.checkEntries.update(items => [...items, { id: crypto.randomUUID(), name: 'check_' + (items.length + 1), expression: '' }]); }
  deleteCheck(index: number) { this.checkEntries.update(items => items.filter((_, position) => position !== index)); }
  changeCheck(index: number, field: 'name' | 'expression', value: string) {
    this.checkEntries.update(items => items.map((item, position) => position === index ? { ...item, [field]: value } : item));
  }
  addUnique() { this.uniqueEntries.update(items => [...items, []]); }
  deleteUnique(index: number) { this.uniqueEntries.update(items => items.filter((_, position) => position !== index)); }
  changeUnique(index: number, id: string, checked: boolean) {
    this.uniqueEntries.update(items => items.map((key, position) => position !== index ? key : checked ? [...key, id] : key.filter(value => value !== id)));
  }

  remove() {
    const req = this.request();
    if (req.kind === 'column' && req.column) this.saved.emit({ kind: 'remove-column', tableId: req.table.id, columnId: req.column.id });
    if (req.kind === 'relation' && req.relation) this.saved.emit({ kind: 'remove-relation', relationId: req.relation.id });
  }

  colorLabel(color: DatabaseTable['color']) {
    const labels = { violet: ['Violeta', 'Violet'], blue: ['Azul', 'Blue'], teal: ['Turquesa', 'Teal'], amber: ['Ámbar', 'Amber'], rose: ['Rosa', 'Rose'] } as const;
    const [es, en] = labels[color]; return this.t(es, en);
  }

  submit() {
    const req = this.request();
    const raw = this.form.getRawValue();
    const name = raw.name.trim();
    this.error.set('');
    if (req.kind === 'table') {
      const schema = raw.schema.trim();
      if (!validIdentifier(name) || !validIdentifier(schema)) return this.identifierError();
      if (this.project().model.tables.some(table => table.id !== req.table?.id && table.name === name && table.schema === schema)) {
        return this.error.set(this.t('Ya existe una tabla con este nombre en el esquema.', 'A table with this name already exists in the schema.'));
      }
      this.saved.emit({ kind: 'table', tableId: req.table?.id, name, schema, description: raw.description, color: raw.color });
    } else if (req.kind === 'column') {
      if (!validIdentifier(name)) return this.identifierError();
      if (req.table.columns.some(column => column.id !== req.column?.id && column.name === name)) {
        return this.error.set(this.t('Ya existe una columna con este nombre.', 'A column with this name already exists.'));
      }
      const length = ['VARCHAR', 'CHAR', 'NUMERIC'].includes(raw.type) ? raw.length ?? undefined : undefined;
      const scale = raw.type === 'NUMERIC' && length ? raw.scale ?? undefined : undefined;
      const result = columnSchema.safeParse({
        ...(req.column ?? createColumn(name)), ...raw, name, length, scale,
        nullable: raw.primary ? false : raw.nullable, unique: raw.primary ? false : raw.unique,
      });
      if (!result.success || (raw.type === 'NUMERIC' && length !== undefined && length > 1000)) {
        return this.error.set(this.t('Revisa la longitud, la precisión y los valores de la columna.', 'Check the column length, precision and values.'));
      }
      if (result.data.identity && (!['SMALLINT', 'INTEGER', 'BIGINT'].includes(raw.type) || raw.default.trim())) {
        return this.error.set(this.t('La identidad requiere un entero sin valor predeterminado.', 'Identity requires an integer without a default.'));
      }
      this.saved.emit({ kind: 'column', tableId: req.table.id, column: result.data, index: raw.index ? raw.index - 1 : undefined });
    } else if (req.kind === 'position') {
      if ([raw.x, raw.y].some(value => !Number.isInteger(value) || value < 0 || value > 20000)) {
        return this.error.set(this.t('Introduce coordenadas enteras entre 0 y 20 000.', 'Enter integer coordinates between 0 and 20,000.'));
      }
      this.saved.emit({ kind: 'position', tableId: req.table.id, position: { x: raw.x, y: raw.y } });
    } else if (req.kind === 'constraints') {
      const checks = this.checkEntries().map(check => ({ ...check, name: check.name.trim(), expression: check.expression.trim() }));
      const uniqueKeys = this.uniqueEntries();
      if (checks.some(check => !validIdentifier(check.name)) || !tableSchema.safeParse({ ...req.table, checks, uniqueKeys }).success) {
        return this.error.set(this.t('Completa los nombres, expresiones y columnas de todas las restricciones.', 'Complete the names, expressions and columns for every constraint.'));
      }
      const names = [...checks, ...this.project().model.relationships.filter(link => link.source === req.table.id)].map(check => check.name);
      if (new Set(names).size !== names.length) return this.error.set(this.t('Los nombres de las restricciones deben ser únicos.', 'Constraint names must be unique.'));
      this.saved.emit({ kind: 'constraints', tableId: req.table.id, checks, uniqueKeys });
    } else {
      if (!validIdentifier(name)) return this.identifierError();
      if (raw.cardinality === 'many-many') {
        const model = this.project().model;
        const source = model.tables.find(table => table.id === this.source());
        const target = model.tables.find(table => table.id === this.target());
        if (!source?.columns.some(column => column.primary) || !target?.columns.some(column => column.primary)) {
          return this.error.set(this.t('Ambas tablas necesitan una clave primaria.', 'Both tables need a primary key.'));
        }
        const keyWidth = [source, target].reduce((total, table) => total + table.columns.filter(column => column.primary).length, 0);
        if (keyWidth > 32) return this.error.set(this.t('La clave primaria intermedia superaría 32 columnas.', 'The junction primary key would exceed 32 columns.'));
        if (model.tables.length >= 500 || model.relationships.length > 1998) {
          return this.error.set(this.t('La tabla intermedia superaría el límite del modelo.', 'The junction table would exceed the model limit.'));
        }
        if (model.tables.some(table => table.schema === source.schema && table.name === name)) {
          return this.error.set(this.t('Ya existe una tabla intermedia con ese nombre.', 'A table with that junction name already exists.'));
        }
        if ([raw.onDelete, raw.onUpdate].some(action => action === 'SET NULL' || action === 'SET DEFAULT')) {
          return this.error.set(this.t('La clave primaria de la tabla intermedia requiere referencias que se mantengan o se eliminen juntas.', 'The junction primary key requires references that are retained or removed together.'));
        }
        this.saved.emit({ kind: 'junction', ...createJunction(name, source, target, { onDelete: raw.onDelete, onUpdate: raw.onUpdate }) });
        return;
      }
      const result = relationshipSchema.safeParse({
        ...raw, id: req.relation?.id ?? crypto.randomUUID(), name, source: this.source(), target: this.target(), columns: this.pairs(),
      });
      if (!result.success) return this.error.set(this.t('Selecciona las columnas de ambos extremos.', 'Select the columns at both ends.'));
      const model = this.project().model;
      const relationships = [...model.relationships.filter(link => link.id !== result.data.id), result.data];
      const problem = validate({ ...model, relationships }).find(finding => finding.severity === 'error' && finding.table === result.data.source && finding.object === name);
      if (problem) {
        const labels: Record<string, [string, string]> = {
          'source-not-unique': ['La relación 1:1 necesita una clave única de origen.', 'A 1:1 relationship requires a unique source key.'],
          'target-not-unique': ['El destino debe ser una clave primaria o única.', 'The target must be a primary or unique key.'],
          'set-null': ['SET NULL requiere que todas las columnas de origen admitan nulos.', 'SET NULL requires every source column to be nullable.'],
          'set-default': ['SET DEFAULT requiere un valor predeterminado para columnas obligatorias.', 'SET DEFAULT requires defaults for non-nullable columns.'],
          'duplicate-constraint': ['Ya existe una restricción con este nombre.', 'A constraint with this name already exists.'],
        };
        return this.error.set(this.t(...(labels[problem.rule] ?? ['Revisa las columnas relacionadas.', 'Check the related columns.'])));
      }
      this.saved.emit({ kind: 'relation', relation: result.data });
    }
  }

  private defaultPair() { return { source: this.sourceColumns()[0]?.id ?? '', target: this.targetColumns()[0]?.id ?? '' }; }
  private relationLabel() {
    const source = this.project().model.tables.find(table => table.id === this.source());
    const column = source?.columns.find(column => column.id === this.pairs()[0]?.source);
    const target = this.project().model.tables.find(table => table.id === this.target());
    let name = this.relationKind() === 'many-many'
      ? (source?.name ?? 'source') + '_' + (target?.name ?? 'target') + '_link'
      : 'fk_' + (source?.name ?? 'table') + '_' + (column?.name ?? 'id');
    while (new TextEncoder().encode(name).length > 63) name = [...name].slice(0, -1).join('');
    return name;
  }
  private identifierError() {
    this.error.set(this.t('Usa un identificador de hasta 63 bytes que empiece por letra o guion bajo.', 'Use an identifier up to 63 bytes that starts with a letter or underscore.'));
  }
}
