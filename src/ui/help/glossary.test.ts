import { describe, expect, it } from 'vitest';
import en from '../../i18n/en.json';
import de from '../../i18n/de.json';
import { TERMS, TERM_GROUPS } from './glossary';

type Texts = { help: { terms: Record<string, { name: string; short: string; real: string }>; screen: Record<string, Record<string, string>> } };

describe('glossary', () => {
  it('every term has a name, an explanation and a real-world note in English and German', () => {
    for (const lang of [en, de] as unknown as Texts[]) {
      for (const id of Object.keys(TERMS)) {
        const term = lang.help.terms[id];
        expect(term, id).toBeDefined();
        expect(term!.name && term!.short && term!.real, id).toBeTruthy();
      }
      expect(Object.keys(lang.help.terms).sort()).toEqual(Object.keys(TERMS).sort());
    }
    for (const group of Object.values(TERMS)) expect(TERM_GROUPS).toContain(group);
  });

  it('links in help texts point to real terms', () => {
    const text = JSON.stringify(en) + JSON.stringify(de);
    for (const [, id] of text.matchAll(/\[\[(\w+)/g)) expect(TERMS, id).toHaveProperty(id!);
  });

  it('every screen guide says what the screen is for and how to read it', () => {
    for (const lang of [en, de] as unknown as Texts[]) {
      for (const [key, guide] of Object.entries(lang.help.screen)) {
        expect(guide.what, key).toBeTruthy();
        expect(guide.read, key).toBeTruthy();
      }
    }
  });
});
