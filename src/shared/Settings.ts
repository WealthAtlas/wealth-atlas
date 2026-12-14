import { Currency, DEFAULT_CURRENCIES } from './Currency';
import { LEGACY_CATEGORY_CLASS } from './AssetClass';

/**
 * One category's intended share of the portfolio.
 *
 * This is the policy the drift calculation measures against, and it is what
 * turns "should I buy now?" from a judgement about the news into arithmetic:
 * a category below its target is short by a computable amount, whatever the
 * headlines say. Held as a whole-portfolio document rather than as independent
 * rows, because the shares are only meaningful relative to each other — a
 * target of 60% means nothing without knowing what the other 40% is for.
 *
 * A `targetPercent` of 0 is meaningful and is kept: it records a deliberate
 * decision to hold none of something, which is different from never having
 * considered it.
 */
export interface ICategoryTarget {
  /**
   * An `AssetClass` value. Kept under its old name: a policy saved before classes holds an old
   * category here, which `normaliseTargetAllocation` reads as its class.
   */
  category: string;
  /** Intended share of total portfolio value, 0-100. */
  targetPercent: number;
  /**
   * How far the actual share may sit from the target before it is worth acting
   * on. Rebalancing on every wobble costs more in friction than the drift
   * costs, so the band is part of the policy rather than a display choice.
   */
  bandPercent?: number;
}

/**
 * App-level preferences that belong to the user's data rather than to a device,
 * so they travel through sync and backup: the base currency, the currency list
 * (rates themselves live in `currencyRates`) and the target allocation.
 *
 * What stays device-local is the sync identity itself — key id, passphrase,
 * auto-sync toggle (see `src/platform/sync/state.ts`). It cannot live here: it is
 * what decides *which* snapshot this device reads.
 *
 * This is a singleton row: exactly one record, always at `SETTINGS_ID`.
 */
export interface ISettings {
  id: number;
  /**
   * The rate currency: every stored rate is units of it per unit of another currency. It follows
   * the primary currency until a rate is stored, then stays fixed so no rate needs rewriting.
   */
  baseCurrency: Currency;
  /**
   * The primary currency every cross-entity total is reported in. Absent on a row saved before it
   * existed, which reads as `baseCurrency` (see `primaryCurrency`).
   */
  displayCurrency?: Currency;
  /**
   * The ISO codes this user's data may use — what the currency pickers offer.
   * Always contains `baseCurrency`. Codes are not restricted to a built-in list:
   * anything Intl can format works, and anything it cannot still renders as its
   * code.
   */
  currencies: Currency[];
  /**
   * The intended allocation, empty until the user sets one. Empty is a real
   * state, not a missing value: with no policy there is no drift to report.
   */
  targetAllocation: ICategoryTarget[];
  /**
   * API keys a value or rate script reads as `secrets.NAME`, so the script text holds none and can
   * be shown to Claude. Names leave the app over the bridge; values never do.
   */
  secrets?: Record<string, string>;
}

export const SETTINGS_ID = 1;

export function primaryCurrency(settings: ISettings): Currency {
  return settings.displayCurrency ?? settings.baseCurrency;
}

export const DEFAULT_BASE_CURRENCY = Currency.INR;

/**
 * No default allocation is shipped. A target is a statement about this user's
 * risk appetite and horizon, and a plausible-looking default (60/40, say) would
 * be read as a recommendation the app is in no position to make — then measured
 * against, and acted on.
 */
export function defaultSettings(): ISettings {
  return {
    id: SETTINGS_ID,
    baseCurrency: DEFAULT_BASE_CURRENCY,
    currencies: [...DEFAULT_CURRENCIES],
    targetAllocation: [],
  };
}

/** A name must be writable as `secrets.NAME` in a script. */
export function validateSecretName(name: string): string | undefined {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)
    ? undefined
    : 'A name uses letters, digits and underscores, and does not start with a digit';
}

/** Percent fields are stored to two decimals; anything finer is noise. */
function normalisePercent(value: unknown, max: number): number | undefined {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return undefined;
  return Math.round(Math.min(numeric, max) * 100) / 100;
}

/**
 * Keeps the entries that can be stored, drops the rest, and keeps one entry per
 * class. Used on every write and every read, so a row from either path has the same shape.
 *
 * A target saved against an old category (Index Fund, Stock…) is read as its asset class, and
 * targets landing on one class are summed, keeping the tightest band.
 *
 * Deliberately not a validator: an unknown label is kept as it is, because dropping it here
 * would silently discard a target the user had set. `validateTargetAllocation` says so out loud.
 */
export function normaliseTargetAllocation(value: unknown): ICategoryTarget[] {
  if (!Array.isArray(value)) return [];

  const byCategory = new Map<string, ICategoryTarget>();

  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const source = entry as Record<string, unknown>;

    const label = typeof source.category === 'string' ? source.category.trim() : '';
    if (label === '') continue;
    const category = LEGACY_CATEGORY_CLASS[label] ?? label;

    const targetPercent = normalisePercent(source.targetPercent, 100);
    if (targetPercent === undefined) continue;

    const bandPercent = normalisePercent(source.bandPercent, 100);
    const previous = byCategory.get(category);
    const bands = [previous?.bandPercent, bandPercent].filter(band => band !== undefined);

    byCategory.set(category, {
      category,
      targetPercent: normalisePercent((previous?.targetPercent ?? 0) + targetPercent, 100)!,
      ...(bands.length === 0 ? {} : { bandPercent: Math.min(...bands) }),
    });
  }

  return Array.from(byCategory.values());
}

/**
 * The configured list with the required currencies (primary, then rate) guaranteed present and no
 * duplicates, in a stable order (required first). Dropping either would leave totals or rates
 * labelled in something the user cannot select.
 */
export function normaliseCurrencies(
  currencies: Currency[] | undefined,
  ...required: Currency[]
): Currency[] {
  const codes = (currencies ?? []).map(code => code.toUpperCase());
  return Array.from(new Set([...required, ...codes]));
}
