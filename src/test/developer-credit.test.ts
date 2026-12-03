import { describe, expect, it } from 'vitest';
import { developerCreditTone } from '@/lib/developer-credit';

describe('developer credit contrast', () => {
  it('uses white on a dark background', () => { expect(developerCreditTone(0, 0, 0)).toBe('light'); });
  it('uses black on a light background', () => { expect(developerCreditTone(255, 255, 255)).toBe('dark'); });
  it('chooses readable contrast on colored backgrounds', () => {
    expect(developerCreditTone(0, 0, 128)).toBe('light');
    expect(developerCreditTone(255, 255, 0)).toBe('dark');
  });
});