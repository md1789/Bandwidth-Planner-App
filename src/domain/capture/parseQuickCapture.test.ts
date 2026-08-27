import { parseBlockCapture, parseQuickCapture } from './parseQuickCapture';
import type { Area, ExportProject } from '../entities/models';

const area = {
  id: 'area_home',
  name: 'Home Life',
  description: '',
  accent: '#000',
  position: 0,
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} satisfies Area;
const project = {
  id: 'project_move',
  areaId: area.id,
  name: 'Move House',
  outcome: '',
  targetDate: null,
  status: 'active',
  position: 0,
  nextActionTaskId: null,
  milestones: [],
  ideas: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} satisfies ExportProject;

describe('quick capture parsing', () => {
  const now = new Date(2026, 7, 27, 12);

  it('extracts task planning metadata while preserving a clean title', () => {
    const result = parseQuickCapture(
      'Pack books @tomorrow ~1h ! energy:low #home-life ^move-house due:2026-09-10',
      'task',
      [area],
      [project],
      now,
    );
    expect(result.title).toBe('Pack books');
    expect(result.patch).toMatchObject({
      plannedDate: '2026-08-28',
      estimateMin: 60,
      priority: 'high',
      energy: 'low',
      areaId: area.id,
      projectId: project.id,
      deadline: '2026-09-10',
    });
    expect(result.warnings).toEqual([]);
  });

  it('keeps reminders lightweight', () => {
    const result = parseQuickCapture(
      'Put bins out @today ~30m !',
      'reminder',
      [area],
      [project],
      now,
    );
    expect(result.title).toBe('Put bins out ~30m !');
    expect(result.patch).toEqual({ plannedDate: '2026-08-27' });
  });

  it('parses a dated schedule block and requires a valid time range', () => {
    expect(parseBlockCapture('Class @tomorrow 09:00-10:30', now)).toMatchObject({
      title: 'Class',
      date: '2026-08-28',
      start: '09:00',
      end: '10:30',
      warnings: [],
    });
    expect(parseBlockCapture('Class tomorrow', now).warnings[0]).toMatch(/time range/i);
  });
});
