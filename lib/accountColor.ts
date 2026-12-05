/** A steady colour per account, by its place in a list: the chart series slots, so it reads in light and dark. */
export const accountColor = (index: number) => `var(--series-${(index % 6) + 1})`;
