import { IInsight, InsightBlock, InsightSource, InsightTone, isWebLink } from '@/shared/Insight';
import { formatRate } from '@/shared/NumberFormat';

/** Reads what Claude answered. Nothing about its shape is taken on trust. */

export const textField = (description: string) => ({ type: 'string', description });

export const SOURCES_FIELD = {
  type: 'array',
  description: 'the pages behind this, at most 4',
  items: {
    type: 'object',
    required: ['title', 'url'],
    properties: {
      title: textField('few words'),
      url: textField('https link'),
      date: textField('YYYY-MM-DD, when it came out; leave out if unknown'),
    },
  },
};

export const readList = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(item => typeof item === 'object' && item !== null) : [];

export function readText(value: unknown, most: number): string {
  const words = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  return words.length > most ? `${words.slice(0, most - 1)}…` : words;
}

export const readSources = (value: unknown): InsightSource[] =>
  readList(value)
    .filter(({ url }) => isWebLink(url) && url.length <= 250)
    .slice(0, 4)
    .map(source => {
      const url = source.url as string;
      const date = String(source.date ?? '');
      return {
        title: readText(source.title, 80) || new URL(url).hostname,
        url,
        ...(/^\d{4}-\d{2}-\d{2}$/.test(date) && { date }),
      };
    });

/** The answer to "what is usual": Claude finds the range, and the app compares the user's own rate with it. */
export const rangeSchema = (rate: string, advice: string) => ({
  type: 'object',
  required: ['taken_as', 'low', 'high', 'summary', 'advice', 'sources'],
  properties: {
    taken_as: textField('what you took it to be, at most 12 words'),
    low: { type: ['number', 'null'], description: `${rate}, percent a year, low end; or null` },
    high: { type: ['number', 'null'], description: `${rate}, percent a year, high end; or null` },
    summary: textField('what the range rests on, in one or two sentences, at most 40 words'),
    advice: textField(advice),
    sources: SOURCES_FIELD,
  },
});

type Verdict = { label: string; tone: InsightTone };
export interface RangeReading {
  /** The user's own rate, in percent a year. Never sent to Claude. Undefined when it is not known: then the range alone is shown. */
  yours: number | undefined;
  /** The one line without a rate to compare. */
  rangeOnly?: (range: string) => string;
  /** The one line, from both rates as text. */
  summary: (yours: string, range: string) => string;
  below: Verdict;
  within: Verdict;
  above: Verdict;
}

/** Rates closer than this are the same: a solved one carries the rounding of the instalments. */
const TOLERANCE = 0.1;

/** Without a source or a usable range there is no verdict. */
export function rangeInsight(
  answer: Record<string, unknown>,
  about: Pick<IInsight, 'subject' | 'subjectId' | 'createdAt'>,
  reading: RangeReading
): IInsight {
  const { low, high } = answer;
  const { yours } = reading;
  const sources = readSources(answer.sources);
  const isRange =
    typeof low === 'number' && typeof high === 'number' && low >= -10 && low <= high && high <= 100;
  const block = (words: string): InsightBlock[] => (words ? [{ type: 'text', text: words }] : []);
  const takenAs = readText(answer.taken_as, 120);

  let verdict: Verdict = { label: 'Unknown', tone: 'unknown' };
  let summary = 'Claude found no range that a source backs.';
  if (isRange && sources.length > 0) {
    const range = low === high ? formatRate(low) : `${formatRate(low)} to ${formatRate(high)}`;
    if (yours === undefined) {
      verdict = { label: 'No verdict', tone: 'unknown' };
      summary = reading.rangeOnly?.(range) ?? `${range} is usual.`;
    } else {
      if (yours < low - TOLERANCE) verdict = reading.below;
      else if (yours > high + TOLERANCE) verdict = reading.above;
      else verdict = reading.within;
      summary = reading.summary(formatRate(yours), range);
    }
  }
  return {
    ...about,
    topic: 'check',
    ...verdict,
    summary,
    blocks: [
      ...block(takenAs && `Taken as: ${takenAs}`),
      ...block(readText(answer.summary, 400)),
      ...block(readText(answer.advice, 300)),
    ],
    sources,
    by: 'button',
  };
}
