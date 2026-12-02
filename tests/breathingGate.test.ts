import { describe, expect, it } from 'vitest';
import {
  BREATHING_GATE_DURATION_MS,
  computeBreathingGateSnapshot,
  computeSadPipActionState,
  detectPrefersReducedMotion,
} from '../src/shared/breathingGate';

describe('Sad Pip 5-second breathing pause gate', () => {
  it('progresses through inhale (0-2.5s), exhale (2.5-5s), and unlocks at 5s', () => {
    const start = computeBreathingGateSnapshot(0, false);
    expect(start.isLocked).toBe(true);
    expect(start.remainingSeconds).toBe(5);
    expect(start.phase).toBe('inhale');
    expect(start.visualMode).toBe('ring');
    expect(start.headline).toBe('Pause for 5 seconds...');
    expect(start.cueText).toBe('Inhale · 5s');
    expect(start.progress).toBe(0);

    const midInhale = computeBreathingGateSnapshot(1200, false);
    expect(midInhale.isLocked).toBe(true);
    expect(midInhale.phase).toBe('inhale');
    expect(midInhale.remainingSeconds).toBe(4);

    const startExhale = computeBreathingGateSnapshot(2500, false);
    expect(startExhale.isLocked).toBe(true);
    expect(startExhale.phase).toBe('exhale');
    expect(startExhale.remainingSeconds).toBe(3);
    expect(startExhale.progress).toBe(0.5);
    expect(startExhale.cueText).toBe('Exhale · 3s');

    const almostDone = computeBreathingGateSnapshot(4999, false);
    expect(almostDone.isLocked).toBe(true);
    expect(almostDone.phase).toBe('exhale');
    expect(almostDone.remainingSeconds).toBe(1);

    const unlocked = computeBreathingGateSnapshot(BREATHING_GATE_DURATION_MS, false);
    expect(unlocked.isLocked).toBe(false);
    expect(unlocked.phase).toBe('unlocked');
    expect(unlocked.remainingSeconds).toBe(0);
    expect(unlocked.progress).toBe(1);

    const clamped = computeBreathingGateSnapshot(99_000, false);
    expect(clamped.isLocked).toBe(false);
    expect(clamped.progress).toBe(1);
    expect(clamped.elapsedMs).toBe(BREATHING_GATE_DURATION_MS);
  });

  it('uses linear countdown fallback when prefers-reduced-motion is enabled', () => {
    expect(
      detectPrefersReducedMotion({
        matchMedia: (query) => ({ matches: query === '(prefers-reduced-motion: reduce)' }),
      }),
    ).toBe(true);
    expect(
      detectPrefersReducedMotion({
        matchMedia: () => ({ matches: false }),
      }),
    ).toBe(false);
    expect(detectPrefersReducedMotion(undefined)).toBe(false);

    const lockedReduced = computeBreathingGateSnapshot(1500, true);
    expect(lockedReduced.visualMode).toBe('linear');
    expect(lockedReduced.isLocked).toBe(true);
    expect(lockedReduced.remainingSeconds).toBe(4);
    expect(lockedReduced.progress).toBeCloseTo(0.3, 5);
    expect(lockedReduced.headline).toBe('Pause for 5 seconds...');
    expect(lockedReduced.cueText).toBe('4s remaining');

    const unlockedReduced = computeBreathingGateSnapshot(5000, true);
    expect(unlockedReduced.visualMode).toBe('linear');
    expect(unlockedReduced.isLocked).toBe(false);
    expect(unlockedReduced.remainingSeconds).toBe(0);
    expect(unlockedReduced.progress).toBe(1);
  });
});

describe('Sad Pip action gating & visibility rules', () => {
  it('keeps Load Helm and Stuck immediately clickable while gating bypass actions for 5s', () => {
    const lockedState = computeSadPipActionState({
      lockdownActive: false,
      isShortsGuard: false,
      budgetExhausted: false,
      focusActive: false,
      desktopConnected: true,
      gateLocked: true,
    });

    expect(lockedState.loadHelmDisabled).toBe(false);
    expect(lockedState.stuckDisabled).toBe(false);
    expect(lockedState.showStuckButton).toBe(true);
    expect(lockedState.showBypassSection).toBe(true);
    expect(lockedState.showUnrestrictedButton).toBe(true);
    expect(lockedState.twoMinDisabled).toBe(true);
    expect(lockedState.dimBwDisabled).toBe(true);
    expect(lockedState.unrestrictedDisabled).toBe(true);

    const unlockedState = computeSadPipActionState({
      lockdownActive: false,
      isShortsGuard: false,
      budgetExhausted: false,
      focusActive: false,
      desktopConnected: true,
      gateLocked: false,
    });
    expect(unlockedState.twoMinDisabled).toBe(false);
    expect(unlockedState.dimBwDisabled).toBe(false);
    expect(unlockedState.unrestrictedDisabled).toBe(false);
  });

  it('hides Unrestricted during an active Focus Block and keeps 2m disabled when budget exhausted', () => {
    const focusState = computeSadPipActionState({
      lockdownActive: false,
      isShortsGuard: false,
      budgetExhausted: true,
      focusActive: true,
      desktopConnected: true,
      gateLocked: false,
    });

    expect(focusState.showBypassSection).toBe(true);
    expect(focusState.showUnrestrictedButton).toBe(false);
    expect(focusState.twoMinDisabled).toBe(true);
    expect(focusState.dimBwDisabled).toBe(false);
  });

  it('hides the Stuck button cleanly in standalone offline Extension mode', () => {
    const offlineState = computeSadPipActionState({
      lockdownActive: false,
      isShortsGuard: false,
      budgetExhausted: false,
      focusActive: false,
      desktopConnected: false,
      gateLocked: true,
    });

    expect(offlineState.showStuckButton).toBe(false);
    expect(offlineState.loadHelmDisabled).toBe(false);
  });

  it('hides bypass section during Lockdown and Shorts Guard while keeping immediate focus actions', () => {
    const lockdownState = computeSadPipActionState({
      lockdownActive: true,
      isShortsGuard: false,
      budgetExhausted: false,
      focusActive: true,
      desktopConnected: true,
      gateLocked: false,
    });
    expect(lockdownState.showBypassSection).toBe(false);
    expect(lockdownState.showUnrestrictedButton).toBe(false);
    expect(lockdownState.loadHelmDisabled).toBe(false);
    expect(lockdownState.stuckDisabled).toBe(false);
    expect(lockdownState.showStuckButton).toBe(true);

    const shortsState = computeSadPipActionState({
      lockdownActive: false,
      isShortsGuard: true,
      budgetExhausted: false,
      focusActive: false,
      desktopConnected: true,
      gateLocked: false,
    });
    expect(shortsState.showBypassSection).toBe(false);
    expect(shortsState.showUnrestrictedButton).toBe(false);
    expect(shortsState.loadHelmDisabled).toBe(false);
  });
});
