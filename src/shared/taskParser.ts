import type { TaskBucket, TaskPriority } from './protocol';

export interface ParsedTaskInput {
  cleanTitle: string;
  durationMinutes: number;
  bucket: TaskBucket;
  plannedDate: string | null;
  priority: TaskPriority;
  targetApp: string | null;
  matchedTokens: string[];
}

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addLocalDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

function isValidIsoDateKey(candidate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return false;
  const [y, m, d] = candidate.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/**
 * Shared Helm rapid-add parser (mirrors Apollo/apollo-app/src/shared/taskParser.ts):
 * - ~30m, ~45, ~1.5h -> durationMinutes (snapped to 15..480m)
 * - @today, @tomorrow, @tmrw, @backlog, @YYYY-MM-DD -> bucket + plannedDate
 * - !high, !med, !medium, !low -> priority
 * - #Chrome, #Figma -> targetApp
 */
export function parseRapidTaskInput(
  rawInput: string,
  baseDate: Date = new Date(),
  defaultBucket: TaskBucket = 'today',
): ParsedTaskInput {
  const matchedTokens: string[] = [];
  let working = rawInput.trim();

  let durationMinutes = 30;
  let bucket: TaskBucket = defaultBucket;
  let explicitDateKey: string | null = null;
  let priority: TaskPriority = 'medium';
  let targetApp: string | null = 'Chrome';

  const todayKey = toLocalDateKey(baseDate);
  const tomorrowKey = toLocalDateKey(addLocalDays(baseDate, 1));

  // Duration: ~30m, ~45, ~1.5h
  working = working.replace(
    /(?:^|\s)~(-?\d+(?:\.\d+)?|\S+)(?=\s|$)/gi,
    (full, tokenBody: string) => {
      const m = /^(-?\d+(?:\.\d+)?)(h|m)?$/i.exec(tokenBody);
      if (!m) return full;
      const num = Number.parseFloat(m[1] ?? '');
      const unit = m[2];
      if (!Number.isFinite(num) || num <= 0) return ' ';
      const mins = unit?.toLowerCase() === 'h' ? Math.round(num * 60) : Math.round(num);
      durationMinutes = Math.max(15, Math.min(480, Math.round(mins / 15) * 15 || 15));
      matchedTokens.push(full.trim());
      return ' ';
    },
  );

  // Bucket / Date: @today, @tomorrow, @tmrw, @backlog, @YYYY-MM-DD
  working = working.replace(
    /(?:^|\s)@([A-Za-z0-9-]+)(?=\s|$)/gi,
    (full, tag: string) => {
      const lower = tag.toLowerCase();
      if (lower === 'today') {
        bucket = 'today';
        explicitDateKey = todayKey;
        matchedTokens.push(full.trim());
        return ' ';
      }
      if (lower === 'tomorrow' || lower === 'tmrw') {
        bucket = 'tomorrow';
        explicitDateKey = tomorrowKey;
        matchedTokens.push(full.trim());
        return ' ';
      }
      if (lower === 'backlog') {
        bucket = 'backlog';
        explicitDateKey = null;
        matchedTokens.push(full.trim());
        return ' ';
      }
      if (isValidIsoDateKey(lower)) {
        explicitDateKey = lower;
        bucket = lower === tomorrowKey ? 'tomorrow' : 'today';
        matchedTokens.push(full.trim());
        return ' ';
      }
      return full;
    },
  );

  // Priority: !high, !medium, !med, !low
  working = working.replace(/(?:^|\s)!(high|medium|med|low)(?=\s|$)/gi, (full, level: string) => {
    const lower = level.toLowerCase();
    priority = lower === 'high' ? 'high' : lower === 'low' ? 'low' : 'medium';
    matchedTokens.push(full.trim());
    return ' ';
  });

  // Target App: #Chrome, #Figma (must start with a letter so issue numbers like #142 stay in the title)
  working = working.replace(/(?:^|\s)#([A-Za-z][A-Za-z0-9._-]*)(?=\s|$)/g, (full, appName: string) => {
    targetApp = appName;
    matchedTokens.push(full.trim());
    return ' ';
  });

  const cleanTitle = working.replace(/\s+/g, ' ').trim();

  let plannedDate: string | null = explicitDateKey;
  if (plannedDate === null) {
    if (bucket === 'today') plannedDate = todayKey;
    else if (bucket === 'tomorrow') plannedDate = tomorrowKey;
  }
  if (bucket === 'backlog') {
    plannedDate = null;
  }

  return {
    cleanTitle,
    durationMinutes,
    bucket,
    plannedDate,
    priority,
    targetApp,
    matchedTokens,
  };
}
