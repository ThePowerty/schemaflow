import type { DatabaseProject, DatabaseRelationship, DatabaseTable, DiagramPoint } from '../domain/model.ts';
import { postgresType } from './postgres.ts';

export const WIDTH = 238;
export const HEAD = 42;
export const ROW = 28;
export const height = (table: DatabaseTable) => HEAD + Math.max(table.columns.length, 1) * ROW + 2;
export const colors = { violet: '#a78bfa', blue: '#60a5fa', teal: '#2dd4bf', amber: '#fbbf24', rose: '#fb7185' };

export function position(project: DatabaseProject, table: DatabaseTable): DiagramPoint {
  return project.layout.positions[table.id] ?? { x: 45, y: 55 };
}

export function foreign(project: DatabaseProject, table: DatabaseTable, column: string) {
  return project.model.relationships.some(link => link.source === table.id && link.columns.some(pair => pair.source === column));
}

export interface DiagramEdge {
  path: string;
  source: string;
  target: string;
  end: DiagramPoint;
  optional: boolean;
  color: string;
}

export function edge(project: DatabaseProject, link: DatabaseRelationship, positions = project.layout.positions): DiagramEdge | undefined {
  const source = project.model.tables.find(table => table.id === link.source);
  const target = project.model.tables.find(table => table.id === link.target);
  if (!source || !target || !link.columns.length) return;
  const a = positions[source.id] ?? position(project, source);
  const b = positions[target.id] ?? position(project, target);
  const ay = a.y + HEAD + ROW * (0.5 + Math.max(0, source.columns.findIndex(column => column.id === link.columns[0].source)));
  const by = b.y + HEAD + ROW * (0.5 + Math.max(0, target.columns.findIndex(column => column.id === link.columns[0].target)));
  let points: DiagramPoint[];
  if (source.id === target.id) {
    points = [{ x: a.x + WIDTH, y: ay }, { x: a.x + WIDTH + 34, y: ay }, { x: a.x + WIDTH + 34, y: by === ay ? by - 28 : by }, { x: b.x + WIDTH, y: by === ay ? by - 28 : by }];
  } else if (Math.abs(b.y - a.y) > 150) {
    const down = b.y > a.y;
    const first = { x: a.x + WIDTH * 0.61, y: a.y + (down ? height(source) : 0) };
    const last = { x: b.x + WIDTH * 0.4, y: b.y + (down ? 0 : height(target)) };
    const middle = (first.y + last.y) / 2;
    points = [first, { x: first.x, y: middle }, { x: last.x, y: middle }, last];
  } else {
    const right = b.x > a.x;
    const first = { x: a.x + (right ? WIDTH : 0), y: ay };
    const last = { x: b.x + (right ? 0 : WIDTH), y: by };
    const middle = (first.x + last.x) / 2;
    points = [first, { x: middle, y: first.y }, { x: middle, y: last.y }, last];
  }
  const start = points[0];
  const end = points[points.length - 1];
  const simple = (origin: DiagramPoint, next: DiagramPoint, many: boolean) => {
    const dx = Math.sign(next.x - origin.x);
    const dy = Math.sign(next.y - origin.y);
    const midX = origin.x + dx * 14;
    const midY = origin.y + dy * 14;
    const bar = 'M ' + (midX - dy * 5) + ' ' + (midY + dx * 5) + ' L ' + (midX + dy * 5) + ' ' + (midY - dx * 5);
    if (!many) return bar;
    return 'M ' + (origin.x - dy * 6) + ' ' + (origin.y + dx * 6) + ' L ' + midX + ' ' + midY + ' L ' + (origin.x + dy * 6) + ' ' + (origin.y - dx * 6);
  };
  const sourceMark = simple(start, points.find(point => point.x !== start.x || point.y !== start.y) ?? end, link.cardinality === 'one-many');
  const targetMark = simple(end, points.toReversed().find(point => point.x !== end.x || point.y !== end.y) ?? start, false);
  const optional = link.columns.some(pair => source.columns.find(column => column.id === pair.source)?.nullable);
  return {
    path: points.map(({ x, y }, index) => (index ? 'L ' : 'M ') + x + ' ' + y).join(' '),
    source: sourceMark, target: targetMark, end: { x: start.x + Math.sign(points[1].x - start.x) * 23, y: start.y + Math.sign(points[1].y - start.y) * 23 },
    optional, color: colors[target.color],
  };
}

const xml = (value: string) => value.replace(/[<>&"']/g, character => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[character]!));

export function diagramSvg(project: DatabaseProject) {
  const tables = project.model.tables;
  const minX = Math.min(0, ...tables.map(table => position(project, table).x - 32));
  const minY = Math.min(0, ...tables.map(table => position(project, table).y - 32));
  const w = Math.max(300, ...tables.map(table => position(project, table).x + WIDTH + 55)) - minX;
  const h = Math.max(180, ...tables.map(table => position(project, table).y + height(table) + 40)) - minY;
  const paths = project.model.relationships.map(link => edge(project, link)).filter(item => !!item).map(item =>
    '<g fill="none" stroke="' + item.color + '" stroke-width="1.5"><path d="' + item.path + ' ' + item.source + ' ' + item.target + '"/>' +
    (item.optional ? '<circle cx="' + item.end.x + '" cy="' + item.end.y + '" r="3" fill="#0b1120"/>' : '') + '</g>',
  ).join('');
  const nodes = tables.map(table => {
    const p = position(project, table);
    const color = colors[table.color];
    const rows = table.columns.map((column, index) => {
      const key = column.primary ? 'PK' : foreign(project, table, column.id) ? 'FK' : column.unique ? 'UQ' : '';
      const y = HEAD + index * ROW;
      return '<path d="M 1 ' + y + ' H ' + (WIDTH - 1) + '" stroke="#2b354a"/>' +
        '<text x="12" y="' + (y + 18) + '" fill="' + color + '">' + key + '</text>' +
        '<text x="40" y="' + (y + 18) + '">' + xml(column.name) + '</text>' +
        '<text text-anchor="end" x="' + (WIDTH - 11) + '" y="' + (y + 18) + '" fill="#a4b1c8">' + xml(postgresType(column)) + '</text>';
    }).join('');
    return '<g transform="translate(' + p.x + ' ' + p.y + ')"><rect width="' + WIDTH + '" height="' + height(table) +
      '" rx="8" fill="#151e30" stroke="' + color + '"/><text x="14" y="26" font-size="14" font-weight="bold">' +
      xml(table.name) + '</text>' + rows + '</g>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="' + [minX, minY, w, h].join(' ') +
    '"><defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#243149"/></pattern></defs>' +
    '<rect width="100%" height="100%" fill="#0b1120"/><rect width="100%" height="100%" fill="url(#grid)"/>' + paths +
    '<g fill="#f8fafc" font-family="monospace" font-size="10">' + nodes + '</g></svg>';
}
