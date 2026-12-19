/**
 * Which book's card closes an essay: the book the essay itself names.
 *
 * An essay that names exactly one of the books gets that book's card. One that names
 * both (the "two books" essay) or neither keeps the default, the first book. The names
 * are matched on the distinctive part of each title, case-insensitively, in the
 * essay's own text, so a new essay "from AI Don't Make You Smarter" needs no extra field.
 */
import { BOOKS } from './books.mjs';

const NAMES = [
	['ai-dont-fix-stupidity', /fix\s+stupidity/i],
	['ai-dont-make-you-smarter', /make\s+you\s+smarter/i],
];

for (const [slug] of NAMES) {
	if (!BOOKS.some((b) => b.slug === slug)) throw new Error(`book-for-essay: no book with slug ${slug} in books.mjs`);
}

/** The slug of the book to show under an essay, or undefined for the default. */
export function bookNamedIn(text = '') {
	const named = NAMES.filter(([, pattern]) => pattern.test(text)).map(([slug]) => slug);
	return named.length === 1 ? named[0] : undefined;
}
