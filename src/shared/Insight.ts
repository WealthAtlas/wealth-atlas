import { isUsableDate, ValidationIssue } from './ValidationIssue';

/** What an insight is about. A new one also needs a place that shows it and a delete that takes it along. */
const SUBJECTS = ['asset', 'goal', 'loan', 'portfolio'] as const;
const TONES = ['good', 'watch', 'act', 'unknown'] as const;
export type InsightSubject = (typeof SUBJECTS)[number];
export type InsightTone = (typeof TONES)[number];

/** The body Claude composes. Every value is text: nothing here may be added up or run. */
export type InsightBlock =
  | { type: 'text'; text: string }
  | { type: 'facts'; items: { label: string; value: string }[] }
  | { type: 'table'; columns: string[]; rows: string[][] };

export interface InsightSource {
  title: string;
  url: string;
  /** `YYYY-MM-DD`, as text: a stored row may hold no nested Date (`platform/tables.ts`). */
  date?: string;
}

/** What Claude found on one item. The newest per item and topic is kept. */
export interface IInsight {
  id?: number;
  subject: InsightSubject;
  /** The item's id; 0 for the portfolio, as IndexedDB indexes no undefined. */
  subjectId: number;
  /** What was asked, such as `check` or `review`. */
  topic: string;
  tone: InsightTone;
  /** The verdict in a word or two, on the chip. */
  label: string;
  summary: string;
  blocks: InsightBlock[];
  sources: InsightSource[];
  /** Asked with the button in the app, or saved from a Claude Code session. Set by the app. */
  by: 'button' | 'terminal';
  /** An instant, set by the app. */
  createdAt: Date;
}

/** Every insight is synced, and the whole snapshot has to fit in 400 KB. */
const MOST_CHARACTERS = 3000;
const STALE_AFTER_MS = 90 * 24 * 60 * 60 * 1000;

export function isInsightStale(insight: IInsight, now: Date): boolean {
  return now.getTime() - insight.createdAt.getTime() > STALE_AFTER_MS;
}

/** The one shown where there is room for one: a current one first, then the most pressing, then the newest. */
export function leadingInsight(insights: IInsight[], now: Date): IInsight | undefined {
  const urgency = ['act', 'watch', 'unknown', 'good'];
  return [...insights].sort(
    (a, b) =>
      Number(isInsightStale(a, now)) - Number(isInsightStale(b, now)) ||
      urgency.indexOf(a.tone) - urgency.indexOf(b.tone) ||
      b.createdAt.getTime() - a.createdAt.getTime()
  )[0];
}

/** Only a link that can't run anything: a `javascript:` address would run in this page. */
export function isWebLink(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

const isText = (value: unknown, most = MOST_CHARACTERS): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= most;

function isObject(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).every(key => keys.includes(key))
  );
}

const isListOf = (value: unknown, most: number, check: (item: unknown) => boolean) =>
  Array.isArray(value) && value.length > 0 && value.length <= most && value.every(check);

function isBlock(block: unknown): boolean {
  if (isObject(block, ['type', 'text']) && block.type === 'text') return isText(block.text);
  if (isObject(block, ['type', 'items']) && block.type === 'facts') {
    return isListOf(
      block.items,
      12,
      item => isObject(item, ['label', 'value']) && isText(item.label) && isText(item.value)
    );
  }
  if (isObject(block, ['type', 'columns', 'rows']) && block.type === 'table') {
    const { columns, rows } = block;
    if (!isListOf(columns, 5, column => isText(column))) return false;
    const width = (columns as string[]).length;
    return isListOf(
      rows,
      12,
      row =>
        Array.isArray(row) && row.length === width && row.every(cell => typeof cell === 'string')
    );
  }
  return false;
}

function isSource(source: unknown): boolean {
  return (
    isObject(source, ['title', 'url', 'date']) &&
    isText(source.title) &&
    isWebLink(source.url) &&
    (source.date === undefined ||
      (typeof source.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(source.date)))
  );
}

/** Claude writes these, so nothing about their shape is taken on trust. */
export function validateInsight(insight: IInsight): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const need = (ok: boolean, field: string, message: string) => {
    if (!ok) issues.push({ field, message });
  };
  const { subject, subjectId, blocks, sources } = insight;

  need(SUBJECTS.includes(subject), 'subject', `One of ${SUBJECTS.join(', ')}`);
  need(
    subject === 'portfolio' ? subjectId === 0 : Number.isInteger(subjectId) && subjectId > 0,
    'subjectId',
    'The id of the asset, goal or loan; none for the portfolio'
  );
  need(
    typeof insight.topic === 'string' && /^[a-z][a-z0-9 -]{0,29}$/.test(insight.topic),
    'topic',
    'A short name in lower case, such as "review"'
  );
  need(TONES.includes(insight.tone), 'tone', `One of ${TONES.join(', ')}`);
  need(isText(insight.label, 20), 'label', 'The verdict, at most 20 characters');
  need(isText(insight.summary, 200), 'summary', 'One line, at most 200 characters');
  need(
    Array.isArray(blocks) && blocks.length <= 6 && blocks.every(isBlock),
    'blocks',
    'At most 6 of {type: "text", text}, {type: "facts", items: [{label, value}]} (12 items), ' +
      '{type: "table", columns, rows} (5 columns, 12 rows as wide as the columns); every value is text'
  );
  need(
    Array.isArray(sources) && sources.length <= 6 && sources.every(isSource),
    'sources',
    'At most 6 of {title, url, date}; url is https, date is YYYY-MM-DD and optional'
  );
  need(isUsableDate(insight.createdAt), 'createdAt', 'A valid date is required');
  need(
    JSON.stringify(insight).length <= MOST_CHARACTERS,
    'blocks',
    `Too long: at most ${MOST_CHARACTERS} characters in all`
  );
  return issues;
}
