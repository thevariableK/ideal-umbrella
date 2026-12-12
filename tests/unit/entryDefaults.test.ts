/**
 * AC-F27: the entry's path defaults (C-7, D-16, C-16).
 * AC-P3: the guides root's default and override (C-34, D-154).
 */
import { describe, it, expect } from '@jest/globals';
import os from 'os';
import path from 'path';
import { entryDefaults } from '../../src/index';

/** The path without Windows' drive and separators, which the fixed `/home/u` paths below take there. */
const posix = (p: string) => p.replace(/^[A-Za-z]:/, '').replace(/\\/g, '/');

describe("the entry's default computation (C-7)", () => {
  it('AC-F27: with POB_DIRECTORY unset, pobDirectory = ~/Documents/Path of Building (PoE2)/Builds', () => {
    expect(posix(entryDefaults({}, '/home/u').pobDirectory)).toBe('/home/u/Documents/Path of Building (PoE2)/Builds');
    expect(entryDefaults({}).pobDirectory).toBe(path.join(os.homedir(), 'Documents', 'Path of Building (PoE2)', 'Builds'));
    expect(posix(entryDefaults({ POB_DIRECTORY: '/b' }, '/home/u').pobDirectory)).toBe('/b');
  });

  it('AC-F27: with XDG_STATE_HOME unset, stateDir = ~/.local/state/ideal-umbrella', () => {
    expect(posix(entryDefaults({}, '/home/u').stateDir)).toBe('/home/u/.local/state/ideal-umbrella');
    expect(entryDefaults({}).stateDir).toBe(path.join(os.homedir(), '.local', 'state', 'ideal-umbrella'));
  });

  it('AC-F27: with XDG_STATE_HOME=/x, stateDir = /x/ideal-umbrella', () => {
    expect(posix(entryDefaults({ XDG_STATE_HOME: '/x' }, '/home/u').stateDir)).toBe('/x/ideal-umbrella');
  });
});

describe("the guides root's default computation (C-34, D-154)", () => {
  it("AC-P3: POB_DIRECTORY=/x/PoB/Builds gives guidesDirectory /x/PoB/Guides, also with POB_GUIDES_DIRECTORY=''", () => {
    expect(posix(entryDefaults({ POB_DIRECTORY: '/x/PoB/Builds' }, '/home/u').guidesDirectory)).toBe('/x/PoB/Guides');
    expect(posix(entryDefaults({ POB_DIRECTORY: '/x/PoB/Builds', POB_GUIDES_DIRECTORY: '' }, '/home/u').guidesDirectory)).toBe(
      '/x/PoB/Guides',
    );
  });

  it('AC-P3: POB_GUIDES_DIRECTORY=/g gives guidesDirectory /g', () => {
    expect(posix(entryDefaults({ POB_GUIDES_DIRECTORY: '/g' }, '/home/u').guidesDirectory)).toBe('/g');
    expect(posix(entryDefaults({ POB_DIRECTORY: '/x/PoB/Builds', POB_GUIDES_DIRECTORY: '/g' }, '/home/u').guidesDirectory)).toBe('/g');
  });

  it('AC-P3: with neither set, guidesDirectory = <home>/Documents/Path of Building (PoE2)/Guides', () => {
    expect(posix(entryDefaults({}, '/home/u').guidesDirectory)).toBe('/home/u/Documents/Path of Building (PoE2)/Guides');
    expect(entryDefaults({}).guidesDirectory).toBe(path.join(os.homedir(), 'Documents', 'Path of Building (PoE2)', 'Guides'));
    expect(posix(entryDefaults({ POB_GUIDES_DIRECTORY: '' }, '/home/u').guidesDirectory)).toBe(
      '/home/u/Documents/Path of Building (PoE2)/Guides',
    );
  });
});
