import { describe, it, expect } from '@jest/globals';
import { parsePobImportInput } from '../../src/handlers/importHandlers.js';

describe('parsePobImportInput', () => {
  it.each([
    'https://poe.ninja/poe1/pob/9c713',
    'https://poe.ninja/poe1/pob/9c713/',
    'https://poe.ninja/pob/9c713',
    'https://poe.ninja/poe1/pob/raw/9c713',
  ])('maps the poe.ninja link %s to its raw export-code endpoint', (url) => {
    const t = parsePobImportInput(url);
    expect(t.source).toBe('poe.ninja');
    expect(t.displayId).toBe('9c713');
    expect(t.xmlUrl).toBe('https://poe.ninja/poe1/pob/raw/9c713');
    expect(t.encoded).toBe(true);
    expect(t.metaUrl).toBeNull();
    expect(t.pageUrl).toBe('https://poe.ninja/poe1/pob/9c713');
  });

  it('leaves pobb.in links as XML fetches', () => {
    const t = parsePobImportInput('https://pobb.in/kpRns1vROvV3');
    expect(t.xmlUrl).toBe('https://pobb.in/kpRns1vROvV3/xml');
    expect(t.encoded).toBeUndefined();
  });

  it('names poe.ninja in the unsupported-URL error', () => {
    expect(() => parsePobImportInput('https://example.com/x')).toThrow(/poe\.ninja/);
  });
});
