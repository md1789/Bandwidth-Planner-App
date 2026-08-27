import { addDays, format } from 'date-fns';
import type { Area, ExportProject, ExportWorkItem, ItemKind } from '../entities/models';

export interface CaptureChip {
  label: string;
  value: string;
}
export interface ParsedCapture {
  title: string;
  patch: Partial<ExportWorkItem>;
  chips: CaptureChip[];
  warnings: string[];
}

export interface ParsedBlockCapture {
  title: string;
  date: string;
  start: string | null;
  end: string | null;
  chips: CaptureChip[];
  warnings: string[];
}

export function parseQuickCapture(
  input: string,
  kind: ItemKind,
  areas: Area[],
  projects: ExportProject[],
  now = new Date(),
): ParsedCapture {
  const chips: CaptureChip[] = [];
  const warnings: string[] = [];
  let text = input.trim();
  const patch: Partial<ExportWorkItem> = {};
  text = consume(text, /(?:^|\s)@(today|tomorrow|\d{4}-\d{2}-\d{2})(?=\s|$)/i, (match) => {
    const date = parseDateToken(match[1] ?? '', now);
    if (date) {
      patch.plannedDate = date;
      chips.push({ label: kind === 'reminder' ? 'Remind' : 'Plan', value: date });
    } else warnings.push('Date must be today, tomorrow, or YYYY-MM-DD.');
  });
  if (kind === 'task') {
    text = consume(text, /(?:^|\s)due:(\d{4}-\d{2}-\d{2})(?=\s|$)/i, (match) => {
      patch.deadline = match[1] ?? null;
      chips.push({ label: 'Due', value: match[1] ?? '' });
    });
    text = consume(text, /(?:^|\s)~(\d+)(m|h)(?=\s|$)/i, (match) => {
      const minutes = Number(match[1]) * (match[2]?.toLowerCase() === 'h' ? 60 : 1);
      patch.estimateMin = minutes;
      chips.push({ label: 'Estimate', value: `${minutes} min` });
    });
    text = consume(text, /(?:^|\s)!(high|normal|low)?(?=\s|$)/i, (match) => {
      patch.priority = (match[1]?.toLowerCase() || 'high') as ExportWorkItem['priority'];
      chips.push({ label: 'Priority', value: patch.priority ?? 'high' });
    });
    text = consume(text, /(?:^|\s)energy:(low|moderate|deep)(?=\s|$)/i, (match) => {
      patch.energy = match[1]?.toLowerCase() as ExportWorkItem['energy'];
      chips.push({ label: 'Energy', value: patch.energy });
    });
    text = consume(text, /(?:^|\s)activation:(easy|normal|hard)(?=\s|$)/i, (match) => {
      patch.activation = match[1]?.toLowerCase() as ExportWorkItem['activation'];
      chips.push({ label: 'Activation', value: patch.activation });
    });
    text = consume(text, /(?:^|\s)#([\w-]+)(?=\s|$)/i, (match) => {
      const area = areas.find((candidate) => slug(candidate.name) === slug(match[1] ?? ''));
      if (area) {
        patch.areaId = area.id;
        chips.push({ label: 'Area', value: area.name });
      } else warnings.push(`Area “${match[1]}” was not found.`);
    });
    text = consume(text, /(?:^|\s)\^([\w-]+)(?=\s|$)/i, (match) => {
      const project = projects.find((candidate) => slug(candidate.name) === slug(match[1] ?? ''));
      if (project) {
        patch.projectId = project.id;
        patch.areaId = project.areaId;
        chips.push({ label: 'Project', value: project.name });
      } else warnings.push(`Project “${match[1]}” was not found.`);
    });
  }
  return { title: clean(text), patch, chips, warnings };
}

export function parseBlockCapture(input: string, now = new Date()): ParsedBlockCapture {
  const chips: CaptureChip[] = [];
  const warnings: string[] = [];
  let text = input.trim();
  let date = format(now, 'yyyy-MM-dd');
  let start: string | null = null;
  let end: string | null = null;
  text = consume(text, /(?:^|\s)@(today|tomorrow|\d{4}-\d{2}-\d{2})(?=\s|$)/i, (match) => {
    date = parseDateToken(match[1] ?? '', now) ?? date;
    chips.push({ label: 'Date', value: date });
  });
  text = consume(text, /(?:^|\s)(\d{1,2}:\d{2})-(\d{1,2}:\d{2})(?=\s|$)/, (match) => {
    start = normalizeTime(match[1] ?? '');
    end = normalizeTime(match[2] ?? '');
    if (start && end && end > start) chips.push({ label: 'Time', value: `${start}–${end}` });
    else {
      start = null;
      end = null;
      warnings.push('Use a time range such as 09:00-10:30.');
    }
  });
  if (!start || !end) warnings.push('A schedule block needs a time range, such as 09:00-10:30.');
  return { title: clean(text), date, start, end, chips, warnings: [...new Set(warnings)] };
}

function consume(
  text: string,
  pattern: RegExp,
  onMatch: (match: RegExpMatchArray) => void,
): string {
  const match = text.match(pattern);
  if (!match) return text;
  onMatch(match);
  return `${text.slice(0, match.index)} ${text.slice((match.index ?? 0) + match[0].length)}`;
}
function parseDateToken(token: string, now: Date): string | null {
  if (token.toLowerCase() === 'today') return format(now, 'yyyy-MM-dd');
  if (token.toLowerCase() === 'tomorrow') return format(addDays(now, 1), 'yyyy-MM-dd');
  return /^\d{4}-\d{2}-\d{2}$/.test(token) ? token : null;
}
function normalizeTime(value: string): string | null {
  const [hour, minute] = value.split(':').map(Number);
  if (
    hour === undefined ||
    minute === undefined ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  )
    return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}
function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
