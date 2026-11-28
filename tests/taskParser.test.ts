import { describe, expect, it } from 'vitest';
import { parseRapidTaskInput } from '../src/shared/taskParser';

describe('Helm Extension rapid task parser', () => {
  it('parses duration, bucket, priority, and targetApp tokens', () => {
    const base = new Date(2026, 10, 28, 10, 0, 0);
    const parsed = parseRapidTaskInput('Review PR #142 ~45m @tomorrow !high #GitHub', base, 'today');
    expect(parsed.cleanTitle).toBe('Review PR #142');
    expect(parsed.durationMinutes).toBe(45);
    expect(parsed.bucket).toBe('tomorrow');
    expect(parsed.plannedDate).toBe('2026-11-29');
    expect(parsed.priority).toBe('high');
    expect(parsed.targetApp).toBe('GitHub');
  });

  it('supports backlog without plannedDate', () => {
    const base = new Date(2026, 10, 28, 10, 0, 0);
    const parsed = parseRapidTaskInput('Read architecture article @backlog ~1h', base, 'today');
    expect(parsed.bucket).toBe('backlog');
    expect(parsed.plannedDate).toBeNull();
    expect(parsed.durationMinutes).toBe(60);
  });
});
