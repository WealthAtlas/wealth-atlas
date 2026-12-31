import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { isoDate } from '@/shared/DateUtils';
import { IInsight, InsightBlock, InsightTone } from '@/shared/Insight';
import { formatMoneyWhole } from '@/shared/MoneyFormat';
import { Question } from '@/platform/Claude';
import { readList, readText, textField } from '@/platform/ClaudeAnswer';
import { Asset } from './Asset';
import { computeGoalProgress } from './GoalService';
import { Goal } from './Goal';
import { splitNewMoney } from './NewMoneySplit';

/**
 * The first half of the investment review (`docs/insights.md`). Claude sorts the holdings into groups by
 * name; from there code works out where new money goes and what each holding should do.
 */

export const REVIEW = 'review';
export type Verdict = 'Add' | 'Keep' | 'Pause' | 'Move';
export const TONES: Record<Verdict, InsightTone> = {
  Add: 'good',
  Keep: 'good',
  Pause: 'watch',
  Move: 'act',
};
/** Labels of the facts that the second half reads again from the draft. */
export const GROUP = 'Group';
export const TWIN = 'May be the same as';

const SAFE = 'safe';
const NONE = 'none';
const SOON_YEARS = 3;

const SYSTEM = `You sort what one person holds, for a review of their investments. You see names, never amounts.

Every holding goes into one group:
- "${SAFE}": money that hardly falls: deposits, savings, provident funds, liquid and other short debt funds.
- A growth group. They are Indian shares, US shares and Gold, unless the person's own rules name others. List every one, also when nothing is held in it.
- "${NONE}": all else, such as property, crypto, insurance, or a fund or basket that mixes groups. Also when you are not sure.

add_to: the holding that new money of the group should go to. Prefer a broad index fund with a low cost. null when none fits.
same_as: only when two holdings are the same thing twice: the same index, or one fund in two plans. Give it on the one that is not needed, with the number of the one to keep. Funds that are only alike are not the same.
soon_years: only when the person's rules say within how many years a goal counts as soon.
The person's own rules win over all of this.`;

const numberOrNull = (description: string) => ({ type: ['integer', 'null'], description });
const SCHEMA = {
  type: 'object',
  required: ['groups', 'safe_add_to', 'soon_years', 'holdings'],
  properties: {
    groups: {
      type: 'array',
      description: 'the growth groups, at most 8',
      items: {
        type: 'object',
        required: ['name', 'add_to'],
        properties: { name: textField('few words'), add_to: numberOrNull('number of a holding') },
      },
    },
    safe_add_to: numberOrNull('number of the safe holding that new safe money should go to'),
    soon_years: { type: ['number', 'null'] },
    holdings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['number', 'group', 'same_as'],
        properties: {
          number: { type: 'integer' },
          group: textField(`"${SAFE}", "${NONE}" or the name of a growth group, exactly`),
          same_as: numberOrNull('number of the holding to keep instead'),
        },
      },
    },
  },
};

/** `rules`: the "Review rules" of the user's plan. The question has no web search, so they go nowhere else. */
export function sortQuestion(assets: Asset[], rules: string): Question {
  const holdings = assets.map(
    ({ name, isin, assetClass }, i) =>
      `${i + 1}. ${name}${isin ? `, ISIN ${isin}` : ''}, held as ${assetClass}`
  );
  const prompt = `Holdings:\n${holdings.join('\n')}\n\nThe person's own rules:\n${rules || 'none'}`;
  return { system: SYSTEM, prompt, schema: SCHEMA, search: false };
}

export interface Sorting {
  /** `addTo`: the id of the holding that takes new money. */
  groups: { name: string; addTo: number | undefined }[];
  safeAddTo: number | undefined;
  soonYears: number;
  /** The group of every asset by its id: one of `groups`, `safe` or `none`. */
  groupOf: Map<number, string>;
  /** Assets that another one makes unneeded, by their ids. */
  sameAs: Map<number, number>;
}

/** Nothing of the answer is taken on trust: what fits no holding or group is left out. */
export function readSorting(answer: Record<string, unknown>, assets: Asset[]): Sorting {
  const byNumber = (value: unknown) => assets[Number(value) - 1] as Asset | undefined;
  const raw = readList(answer.groups).map(({ name, add_to }) => ({
    name: readText(name, 40),
    asset: byNumber(add_to),
  }));
  const named = raw
    .filter(({ name }, i) => name && ![SAFE, NONE].includes(name.toLowerCase()) && firstOf(raw, i))
    .slice(0, 8);
  if (named.length === 0) throw new Error("Claude's answer had no groups");

  const holdings = readList(answer.holdings);
  const said = new Map(holdings.map(row => [byNumber(row.number)?.id, readText(row.group, 40)]));
  const known = [SAFE, NONE, ...named.map(({ name }) => name)];
  const groupOf = new Map(
    assets.map(({ id }) => [
      id!,
      known.find(name => name.toLowerCase() === said.get(id)?.toLowerCase()) ?? NONE,
    ])
  );

  const pairs = holdings
    .map(row => [byNumber(row.number)?.id, byNumber(row.same_as)?.id] as const)
    .filter(
      (pair): pair is [number, number] =>
        pair[0] !== undefined &&
        pair[1] !== undefined &&
        pair[0] !== pair[1] &&
        groupOf.get(pair[0]) === groupOf.get(pair[1])
    );
  // The one to keep must not itself be given up for another: two would send the user out of both.
  const unneeded = new Set(pairs.map(([id]) => id));
  const sameAs = new Map(pairs.filter(([, keep]) => !unneeded.has(keep)));

  const now = new Date();
  const target = (asset: Asset | undefined, group: string) =>
    asset &&
    groupOf.get(asset.id!) === group &&
    !sameAs.has(asset.id!) &&
    !asset.excludeFromAllocation &&
    asset.getStatus(now) === 'active'
      ? asset.id
      : undefined;
  const soon = answer.soon_years;
  return {
    groups: named.map(({ name, asset }) => ({ name, addTo: target(asset, name) })),
    safeAddTo: target(byNumber(answer.safe_add_to), SAFE),
    soonYears: typeof soon === 'number' && soon >= 0 && soon <= 30 ? soon : SOON_YEARS,
    groupOf,
    sameAs,
  };
}

const firstOf = (rows: { name: string }[], i: number) =>
  rows.findIndex(row => row.name.toLowerCase() === rows[i].name.toLowerCase()) === i;

/** Why the figures would mislead: an unknown value counted as 0 would draw all new money to its group. */
export function missingForReview(
  assets: Asset[],
  goals: Goal[],
  converter: CurrencyConverter
): string | undefined {
  const unrated = [...assets, ...goals].find(({ currency }) => !converter.hasRate(currency));
  if (unrated) return `Set an exchange rate for ${unrated.currency} first`;
  const forGoals = new Set(goals.flatMap(goal => goal.allocations.map(({ assetId }) => assetId)));
  const unknown = assets.filter(
    asset =>
      (!asset.excludeFromAllocation || forGoals.has(asset.id!)) && asset.getValue() === undefined
  );
  if (unknown.length > 0)
    return `Give a value first: ${unknown.map(({ name }) => name).join(', ')}`;
  return undefined;
}

export interface ReviewDraft {
  /** The verdict on each asset, by its id. */
  assets: Map<number, IInsight>;
  /** Where the new money goes. */
  portfolio: IInsight;
}

/** The verdicts before Claude looked at any holding. Every figure is worked out here. */
export function draftReview({
  assets,
  goals,
  sorting,
  amount,
  converter,
  now,
}: {
  /** All that is not closed. */
  assets: Asset[];
  goals: Goal[];
  sorting: Sorting;
  /** New money, in whole units of the primary currency. */
  amount: number;
  converter: CurrencyConverter;
  now: Date;
}): ReviewDraft {
  const { groupOf, sameAs } = sorting;
  const money = (value: number) => formatMoneyWhole(value, converter.getBaseCurrency());
  const soon = goals
    .filter(goal => goal.maturityDate > now && goal.getYearsToMaturity() <= sorting.soonYears)
    .sort((a, b) => a.maturityDate.getTime() - b.maturityDate.getTime())
    .map(goal => ({ goal, gap: safeGap(goal, groupOf, converter) }));

  const promised = new Map<number, number>();
  for (const { assetId, allocationPercentage } of soon.flatMap(({ goal }) => goal.allocations))
    promised.set(assetId, (promised.get(assetId) ?? 0) + allocationPercentage);
  const members = (name: string) =>
    assets.filter(asset => groupOf.get(asset.id!) === name && !asset.excludeFromAllocation);
  const values = sorting.groups.map(({ name }) => ({
    name,
    value: members(name).reduce((sum, asset) => {
      const free = 1 - Math.min(100, promised.get(asset.id!) ?? 0) / 100;
      return sum + converter.toBase(asset.getValue() ?? 0, asset.currency) * free;
    }, 0),
  }));
  const split = splitNewMoney({
    amount,
    goalGaps: soon.map(({ goal, gap }) => ({ name: goal.name, gap })),
    groups: values,
  });

  const goalRows = soon.map(({ goal, gap }, i) => {
    const given = split.goals[i].amount;
    return { goal, gap, given, left: Math.max(0, gap - given) };
  });
  const goalMoney = goalRows.reduce((sum, { given }) => sum + given, 0);
  const groupRows = sorting.groups.map((group, i) => ({
    ...group,
    value: values[i].value,
    given: split.groups[i].amount,
  }));
  const first = [...groupRows].sort((a, b) => b.given - a.given)[0];
  const nameOf = new Map(assets.map(({ id, name }) => [id, name.trim()]));

  const verdict = (asset: Asset): [Verdict, string] => {
    const id = asset.id!;
    const group = groupRows.find(({ name }) => name === groupOf.get(id));
    if (asset.excludeFromAllocation) return ['Keep', 'It is kept out of the allocation.'];
    const rests =
      group &&
      goalRows.find(
        ({ goal, left }) =>
          left >= 1 && goal.allocations.some(allocation => allocation.assetId === id)
      );
    if (rests) {
      const { goal, left } = rests;
      return [
        'Move',
        `${readText(goal.name, 40)} is due on ${isoDate(goal.maturityDate)} and rests on this, which can fall. ` +
          `It still lacks ${money(left)} in safe assets after the new money.`,
      ];
    }
    if (groupOf.get(id) === SAFE) {
      if (goalMoney > 0 && sorting.safeAddTo === id)
        return ['Add', `${money(goalMoney)} of the new money goes here, for the goals due soon.`];
      return ['Keep', 'Safe money.'];
    }
    if (!group) return ['Keep', 'It is in no group that new money goes to.'];
    if (group.given > 0) {
      if (group.addTo === id)
        return ['Add', `${money(group.given)} of the new money goes here, for ${group.name}.`];
      const other = nameOf.get(group.addTo);
      return [
        'Keep',
        other
          ? `New money for ${group.name} goes to ${readText(other, 60)}.`
          : `${group.name} gets ${money(group.given)}: better in a broad index fund with a low cost.`,
      ];
    }
    const saves = asset.getSIPs().some(({ endDate }) => !endDate || endDate >= now);
    if (saves)
      return [
        'Pause',
        `${group.name} needs no new money now. Point its SIP to ` +
          (first.given > 0 ? `${first.name}, which is behind.` : 'the goals due soon.'),
      ];
    return ['Keep', `${group.name} needs no new money now.`];
  };

  const about = { topic: REVIEW, sources: [], by: 'button' as const, createdAt: now };
  const drafts = assets.map((asset): [number, IInsight] => {
    const [label, summary] = verdict(asset);
    const kept = assets.find(({ id }) => id === sameAs.get(asset.id!));
    // Not when the one to keep has to go too: that would send the user out of both.
    const twin = kept && verdict(kept)[0] !== 'Move' ? kept.name.trim() : '';
    const items = [
      { label: GROUP, value: titleOf(groupOf.get(asset.id!)!) },
      ...(twin ? [{ label: TWIN, value: readText(twin, 100) }] : []),
    ];
    return [
      asset.id!,
      {
        ...about,
        subject: 'asset',
        subjectId: asset.id!,
        tone: TONES[label],
        label,
        summary: readText(summary, 200),
        blocks: [
          { type: 'facts', items },
          {
            type: 'text',
            text: 'From its group, your goals and the new money. Not looked up on the web.',
          },
        ],
      },
    ];
  });

  const short = goalRows.some(({ left }) => left >= 1);
  const parts = [
    ...goalRows.map(({ goal, given }) => ({ name: goal.name, given })),
    ...groupRows,
  ].filter(({ given }) => given > 0);
  const notes = [
    ...goalRows
      .filter(({ goal }) => goal.allocations.length === 0)
      .map(({ goal }) => `${readText(goal.name, 40)} has no assets allocated to it.`),
    ...[...promised]
      .filter(([, share]) => share > 100)
      .map(
        ([id]) => `${readText(nameOf.get(id), 60)} is allocated to goals for more than all of it.`
      ),
    ...(members(NONE).length > 0
      ? [
          `In no group: ${members(NONE)
            .map(({ name }) => name.trim())
            .join(', ')}.`,
        ]
      : []),
  ].join(' ');
  const blocks: InsightBlock[] = [
    ...(goalRows.length > 0
      ? [
          {
            type: 'table' as const,
            columns: ['Goal due soon', 'Lacks in safe assets', 'New money'],
            rows: goalRows
              .slice(0, 8)
              .map(({ goal, gap, given }) => [
                `${readText(goal.name, 40)}, ${isoDate(goal.maturityDate)}`,
                money(gap),
                money(given),
              ]),
          },
        ]
      : []),
    {
      type: 'table',
      columns: ['Group', 'Worth now', 'New money', 'What is in it'],
      rows: groupRows.map(({ name, value, given }) => [
        name,
        money(value),
        money(given),
        readText(
          members(name)
            .map(asset => asset.name.trim())
            .join(', '),
          80
        ),
      ]),
    },
    ...(notes ? [{ type: 'text' as const, text: readText(notes, 500) }] : []),
  ];
  return {
    assets: new Map(drafts),
    portfolio: {
      ...about,
      subject: 'portfolio',
      subjectId: 0,
      tone: short ? 'watch' : 'good',
      label: short ? 'Goal short' : 'New money',
      summary: readText(
        `${money(amount)}: ${parts.map(({ name, given }) => `${money(given)} to ${name.trim()}`).join(', ')}.`,
        200
      ),
      blocks,
    },
  };
}

const titleOf = (group: string) => (group === SAFE ? 'Safe' : group === NONE ? 'None' : group);

/** What a goal due soon still lacks in safe assets, in the primary currency. */
function safeGap(goal: Goal, groupOf: Map<number, string>, converter: CurrencyConverter): number {
  const isSafe = (id: number) => groupOf.get(id) === SAFE;
  // One that was sold out is still allocated, and is worth nothing.
  const allocations = goal.allocations.filter(({ assetId }) => groupOf.has(assetId));
  // All of it safe: the app's own shortfall, which counts the interest still to come.
  if (allocations.every(({ assetId }) => isSafe(assetId)))
    return converter.toBase(computeGoalProgress(goal, converter).shortfall, goal.currency);
  const safe = allocations
    .filter(({ assetId }) => isSafe(assetId))
    .reduce((sum, { asset, allocationPercentage }) => {
      const share = ((asset.getValue() ?? 0) * allocationPercentage) / 100;
      return sum + converter.toBase(share, asset.currency);
    }, 0);
  return Math.max(0, converter.toBase(goal.getInflationAdjustedTarget(), goal.currency) - safe);
}
