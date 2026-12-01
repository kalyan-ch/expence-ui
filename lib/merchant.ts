/**
 * A statement description as the API matches it: lower case, letters only, single letters dropped, so
 * "NETFLIX.COM 866-579" and "Netflix.com" are the same merchant. Mirrors CategoryRuleService.words.
 */
export function merchantWords(description: string) {
  return description
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 1)
    .join(' ');
}

/** The merchant's first few words, which is how the API groups it: the rest is usually a store number or town. */
export function merchantKey(description: string) {
  return merchantWords(description).split(' ').slice(0, 3).join(' ');
}

/** "netflix com" → "Netflix Com": a readable starting name the user can edit. */
export function titleCase(words: string) {
  return words.replace(/\b\w/g, (c) => c.toUpperCase());
}
