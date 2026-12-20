import type { NewsItem } from './types';

const BAIT = /\b(\d+ (no[- ]brainer|top|best|great|unstoppable|magnificent|dividend|growth|cheap|beaten[- ]down)\b.*\bstocks?|stocks? to (buy|own|hold)|millionaire|I expect when|could make you|forever|motley fool|should you buy|is it too late|turns? \$\d)/i;
export const isBait = (title: string) => BAIT.test(title);

/** The newest headline about this symbol (by ticker tag or company name), skipping alerts, demo text and bait. */
export function whyMoved(sym: string, news: NewsItem[], nameOf: (s: string) => string): NewsItem | undefined {
  const name = nameOf(sym).split(/[ .,]/)[0];
  const byName = name.length >= 4 && !/^(the|bank|group|corp)$/i.test(name) ? new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i') : null;
  return news.find((n) => n.kind !== 'alert' && !n.demo && !isBait(n.title) && (n.syms.includes(sym) || !!byName?.test(n.title)));
}
