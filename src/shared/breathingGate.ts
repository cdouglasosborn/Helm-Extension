/**
 * 5-second breathing pause gate & action visibility logic for the Sad Pip Browser Guard overlay.
 * Kept DOM-independent so state transitions and reduced-motion fallbacks can be unit-tested cleanly.
 */

export const BREATHING_GATE_DURATION_MS = 5_000;
export const BREATHING_INHALE_DURATION_MS = 2_500;

export type BreathingPhase = 'inhale' | 'exhale' | 'unlocked';
export type BreathingVisualMode = 'ring' | 'linear';

export interface BreathingGateSnapshot {
  isLocked: boolean;
  elapsedMs: number;
  remainingMs: number;
  remainingSeconds: number;
  progress: number;
  phase: BreathingPhase;
  visualMode: BreathingVisualMode;
  headline: string;
  cueText: string;
}

export interface SadPipActionOptions {
  lockdownActive: boolean;
  isShortsGuard: boolean;
  budgetExhausted: boolean;
  focusActive: boolean;
  desktopConnected: boolean;
  gateLocked: boolean;
}

export interface SadPipActionState {
  showStuckButton: boolean;
  showBypassSection: boolean;
  showUnrestrictedButton: boolean;
  loadHelmDisabled: boolean;
  stuckDisabled: boolean;
  twoMinDisabled: boolean;
  dimBwDisabled: boolean;
  unrestrictedDisabled: boolean;
}

export function detectPrefersReducedMotion(
  win: { matchMedia?: (query: string) => { matches: boolean } } | undefined = typeof window !== 'undefined'
    ? window
    : undefined,
): boolean {
  try {
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

export function computeBreathingGateSnapshot(
  elapsedMs: number,
  reducedMotion: boolean,
  durationMs: number = BREATHING_GATE_DURATION_MS,
): BreathingGateSnapshot {
  const safeDuration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : BREATHING_GATE_DURATION_MS;
  const safeElapsed = Number.isFinite(elapsedMs)
    ? Math.max(0, Math.min(safeDuration, elapsedMs))
    : 0;
  const remainingMs = Math.max(0, safeDuration - safeElapsed);
  const isLocked = remainingMs > 0;
  const remainingSeconds = isLocked ? Math.ceil(remainingMs / 1000) : 0;
  const progress = Math.min(1, safeElapsed / safeDuration);

  const halfDuration = safeDuration / 2;
  const phase: BreathingPhase = !isLocked
    ? 'unlocked'
    : safeElapsed < halfDuration
      ? 'inhale'
      : 'exhale';

  const visualMode: BreathingVisualMode = reducedMotion ? 'linear' : 'ring';
  const headline = isLocked ? 'Pause for 5 seconds...' : 'Bypass options unlocked';

  const cueText = !isLocked
    ? 'Choose mindfully'
    : reducedMotion
      ? `${remainingSeconds}s remaining`
      : phase === 'inhale'
        ? `Inhale · ${remainingSeconds}s`
        : `Exhale · ${remainingSeconds}s`;

  return {
    isLocked,
    elapsedMs: safeElapsed,
    remainingMs,
    remainingSeconds,
    progress,
    phase,
    visualMode,
    headline,
    cueText,
  };
}

export function computeSadPipActionState(options: SadPipActionOptions): SadPipActionState {
  const showBypassSection = !options.lockdownActive && !options.isShortsGuard;
  const showUnrestrictedButton = showBypassSection && !options.focusActive;
  const bypassLocked = showBypassSection && options.gateLocked;

  return {
    showStuckButton: Boolean(options.desktopConnected),
    showBypassSection,
    showUnrestrictedButton,
    loadHelmDisabled: false,
    stuckDisabled: false,
    twoMinDisabled: options.budgetExhausted || bypassLocked,
    dimBwDisabled: bypassLocked,
    unrestrictedDisabled: bypassLocked,
  };
}
