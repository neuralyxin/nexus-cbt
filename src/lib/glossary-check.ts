/** Glossary terms that appear in the English text but whose approved Hindi term is missing from the Hindi. Pure, no imports. */
export function glossaryMisses(terms: Array<{ en: string; hi: string }>, english: string, hindi: string): string[] {
  const en = english.toLowerCase();
  return terms
    .filter((t) => new RegExp(`(^|[^a-z])${t.en.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(en) && !hindi.includes(t.hi))
    .map((t) => `${t.en} = ${t.hi}`);
}
