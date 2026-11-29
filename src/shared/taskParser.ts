import { parseRapidTaskInput as parseCoreRapidTaskInput, toLocalDateKey } from '@helm/core';
import type { TaskBucket, TaskPriority } from './protocol';

export { toLocalDateKey };

export interface ParsedTaskInput {
  cleanTitle: string;
  durationMinutes: number;
  bucket: TaskBucket;
  plannedDate: string | null;
  priority: TaskPriority;
  targetApp: string | null;
  matchedTokens: string[];
}

export function parseRapidTaskInput(
  rawInput: string,
  baseDate: Date = new Date(),
  defaultBucket: TaskBucket = 'today',
): ParsedTaskInput {
  const parsed = parseCoreRapidTaskInput(rawInput, baseDate, defaultBucket);
  return {
    cleanTitle: parsed.cleanTitle,
    durationMinutes: parsed.durationMinutes,
    bucket: parsed.bucket === 'done' ? 'today' : parsed.bucket,
    plannedDate: parsed.plannedDate,
    priority: parsed.priority,
    targetApp: parsed.targetApp ?? 'Chrome',
    matchedTokens: parsed.matchedTokens,
  };
}
