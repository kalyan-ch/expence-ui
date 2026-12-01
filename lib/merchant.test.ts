import { describe, expect, it } from 'vitest';
import { merchantKey, merchantWords, titleCase } from './merchant';

describe('merchant names', () => {
  it('reads a description the way the API matches it', () => {
    expect(merchantWords("TRADER JOE'S #123 BOSTON MA")).toBe('trader joe boston ma');
    expect(merchantKey("TRADER JOE'S #123 BOSTON MA")).toBe('trader joe boston');
    expect(merchantKey('NETFLIX.COM 866-579')).toBe('netflix com');
    expect(titleCase('netflix com')).toBe('Netflix Com');
  });
});
