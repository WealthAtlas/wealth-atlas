import { Currency } from '@/shared/Currency';
import { IRRCalculator } from '@/shared/IRRCalculator';
import { Investment } from './Investment';
import { SIP } from './SIP';
import { ValueModel } from './ValueModel';
import { addUtcYears, utcDay } from '@/shared/DateUtils';
import { AssetClass, assetClassForCategory } from '@/shared/AssetClass';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { segmentValue, ValuePoint } from '@/shared/ModifiedDietz';

export interface IAsset {
  id: number | undefined;
  name: string;
  description: string;
  /** A free label (Index Fund, ISA, Pension…); `assetClass` is what allocation reads. */
  category: string;
  /** Absent on a row saved before classes existed: read as `assetClassForCategory(category)`. */
  assetClass?: AssetClass;
  /** Kept out of target allocation and drift (inherited land, jewellery); still in net worth. */
  excludeFromAllocation?: boolean;
  /** Where it is held, as the user names it ("Zerodha", "Vanguard ISA", "NRE FD"); only groups the list. */
  account?: string;
  currency: Currency;
  /** ISO 6166, for funds and listed securities; land, jewellery and deposits have none. */
  isin?: string;
  valueModel: ValueModel;
  //Interest rate model
  interestRate: number | undefined; // Annual interest rate as percentage (e.g., 7.5 for 7.5%)
  //Maturity date model
  maturityDate: Date | undefined; // Optional maturity date
  maturityAmount: number | undefined; // Fixed amount at maturity
  //Market value model
  manualValue: number | undefined;
  manualValueUpdatedAt: Date | undefined;
  script: string | undefined;
  scriptValue: number | undefined; // Value calculated from script execution
  scriptValueUpdatedAt: Date | undefined;
  /** Worth on 31 Dec of each closed year, own currency, keyed "2024"; entered, never fetched. */
  yearEndValues?: Record<string, number>;
}

/** An asset's figures in the primary currency: cost at each payment's year, value at today's rate. */
export interface PrimaryFigures {
  value: number | undefined;
  invested: number;
  received: number;
  realised: number | undefined;
  dividends: number;
  profitLoss: number | undefined;
  returnPercent: number | undefined;
  irr: number | undefined;
}

/** A transaction as the IRR solver reads it: a sell is a negative amount. */
function toCashFlow(tx: Investment) {
  return { date: tx.date, amount: tx.getSignedAmount() };
}

export class Asset implements IAsset {
  public readonly id: number | undefined;
  public readonly name: string;
  public readonly description: string;
  public readonly category: string;
  public readonly assetClass: AssetClass;
  public readonly excludeFromAllocation: boolean;
  public readonly account: string | undefined;
  public readonly currency: Currency;
  public readonly isin: string | undefined;
  public readonly valueModel: ValueModel;
  public readonly interestRate: number | undefined;
  public readonly maturityDate: Date | undefined;
  public readonly maturityAmount: number | undefined;
  public readonly manualValue: number | undefined;
  public readonly manualValueUpdatedAt: Date | undefined;
  public readonly script: string | undefined;
  public readonly scriptValue: number | undefined;
  public readonly scriptValueUpdatedAt: Date | undefined;
  public readonly yearEndValues: Readonly<Record<string, number>>;
  private readonly investments: Investment[];
  private readonly sips: SIP[];
  private irr: { value: number | undefined } | undefined;
  private growthRate?: { value: number | undefined };
  private primaryIrr: { converter: CurrencyConverter; value: number | undefined } | undefined;
  private readonly assetClassGuessed: boolean;

  constructor({
    id,
    name,
    description,
    category,
    assetClass,
    excludeFromAllocation,
    account,
    currency,
    isin,
    valueModel,
    interestRate,
    maturityDate,
    maturityAmount,
    manualValue,
    manualValueUpdatedAt,
    script,
    scriptValue,
    scriptValueUpdatedAt,
    yearEndValues,
    investments: investments = [],
    sips = [],
  }: IAsset & { investments: Investment[]; sips: SIP[] }) {
    this.id = id;
    this.name = name;
    this.description = description;
    this.category = category;
    this.assetClassGuessed = assetClass === undefined;
    this.assetClass = assetClass ?? assetClassForCategory(category);
    this.excludeFromAllocation = excludeFromAllocation ?? false;
    this.account = account?.trim() || undefined;
    this.currency = currency;
    this.isin = isin;
    this.valueModel = valueModel;
    this.interestRate = interestRate;
    this.maturityDate = maturityDate ? utcDay(maturityDate) : undefined;
    this.maturityAmount = maturityAmount;
    this.manualValue = manualValue;
    this.manualValueUpdatedAt = manualValueUpdatedAt ? new Date(manualValueUpdatedAt) : undefined;
    this.script = script;
    this.scriptValue = scriptValue;
    this.scriptValueUpdatedAt = scriptValueUpdatedAt ? new Date(scriptValueUpdatedAt) : undefined;
    this.yearEndValues = yearEndValues ?? {};
    this.investments = investments;
    this.sips = sips;
  }

  /** Whether stored year-ends mean anything: a fixed-income value is already exact. */
  public tracksYearEnds(): boolean {
    return this.valueModel !== ValueModel.FIXED_INCOME;
  }

  /** True until the user saves a class: this one was read from the category. */
  public isAssetClassGuessed(): boolean {
    return this.assetClassGuessed;
  }

  // Business methods to compute portfolio metrics.
  // Invested is the cost of what is still held: a sell removes the average cost
  // of the units it sold, not its proceeds (see heldCost). Received (gifted,
  // inherited) is not the user's money, so it is kept out of Invested; it still
  // counts as money in for the IRR, value and timeline.
  //
  // With a `converter`, each transaction converts to the primary currency at its year's rate before
  // it is summed, so the cost is what the money cost in the primary currency when it was paid.
  public getTotalInvestedAmount(
    till?: Date,
    includeFuture: boolean = false,
    converter?: CurrencyConverter
  ): number {
    if (this.tracksQuantity()) return this.heldCost(till, includeFuture, converter).invested;
    // shortcut: no unit count to apportion a sale by, so a sell subtracts its proceeds (floored at 0); exact once the transactions record units.
    const net = this.getInvestments(till ?? new Date(), includeFuture)
      .filter(tx => !tx.isReceived())
      .reduce((total, tx) => total + this.paid(tx.getSignedAmount(), tx.date, converter), 0);
    return Math.max(0, net);
  }

  /** What was gifted or inherited into this holding and is still held, at its value on the day it came. */
  public getTotalReceivedAmount(
    till?: Date,
    includeFuture: boolean = false,
    converter?: CurrencyConverter
  ): number {
    if (this.tracksQuantity()) return this.heldCost(till, includeFuture, converter).received;
    return this.getInvestments(till ?? new Date(), includeFuture)
      .filter(tx => tx.isReceived())
      .reduce((total, tx) => total + this.paid(tx.totalAmount, tx.date, converter), 0);
  }

  /** Sell proceeds less the average cost of the units sold; undefined when units are not recorded. */
  public getRealisedGain(converter?: CurrencyConverter): number | undefined {
    return this.tracksQuantity() ? this.heldCost(undefined, false, converter).realised : undefined;
  }

  /** Dividends paid to date, net as received. */
  public getDividends(converter?: CurrencyConverter): number {
    return this.getInvestments(new Date(), false)
      .filter(tx => tx.isDividend())
      .reduce((total, tx) => total + this.paid(tx.totalAmount, tx.date, converter), 0);
  }

  /** An amount paid on `date`: in the primary currency at that year's rate, or as is without a converter. */
  private paid(amount: number, date: Date, converter: CurrencyConverter | undefined): number {
    return converter ? converter.toBase(amount, this.currency, date) : amount;
  }

  /** Invested plus received per unit held; undefined without units held. */
  public getAverageCost(): number | undefined {
    if (!this.tracksQuantity()) return undefined;
    const { invested, received, units } = this.heldCost();
    return units > 0 ? (invested + received) / units : undefined;
  }

  /**
   * Average cost, walked in date order: a sell takes its share of the units
   * held from both the invested and the received cost, and realises its
   * proceeds less that cost.
   */
  private heldCost(
    till: Date = new Date(),
    includeFuture: boolean = false,
    converter?: CurrencyConverter
  ) {
    let units = 0;
    let invested = 0;
    let received = 0;
    let realised = 0;
    for (const tx of this.getInvestments(till, includeFuture)) {
      const quantity = tx.quantity ?? 0;
      if (tx.isDividend()) continue;
      const amount = this.paid(tx.totalAmount, tx.date, converter);
      if (!tx.isSell()) {
        if (tx.isReceived()) received += amount;
        else invested += amount;
        units += quantity;
        continue;
      }
      if (quantity === 0) {
        // No units on this sell (older amount-only history, or left blank): the cost of what
        // it sold is unknown, so it lowers the cost by its proceeds and realises nothing.
        const cost = invested + received;
        const share = cost > 0 ? Math.min(1, amount / cost) : 0;
        invested -= invested * share;
        received -= received * share;
        continue;
      }
      const left = soldOutToZero(units - quantity);
      const share = left <= 0 ? 1 : quantity / units;
      realised += amount - (invested + received) * share;
      invested -= invested * share;
      received -= received * share;
      units = Math.max(0, left);
    }
    return { units, invested, received, realised };
  }

  /** Invested plus received: what the holding's gain is measured from. */
  private getCostBasis(converter?: CurrencyConverter): number {
    return (
      this.getTotalInvestedAmount(undefined, false, converter) +
      this.getTotalReceivedAmount(undefined, false, converter)
    );
  }

  public getTotalQty(till?: Date, includeFuture: boolean = false): number {
    const investments = this.getInvestments(till ?? new Date(), includeFuture);
    return investments
      .filter(tx => (till ? tx.date <= till : true))
      .reduce((total, transaction) => total + transaction.getSignedQuantity(), 0);
  }

  /**
   * Units held now, or `undefined` for an asset that does not record units at
   * all.
   *
   * The distinction is load-bearing because `getMarketValue` multiplies by this.
   * A script returning a NAV needs the unit count; one returning a whole
   * position's worth — several of the shipped templates do exactly that, as does
   * any asset whose transactions carry amounts and no quantities — has nothing
   * to multiply, and `undefined` is what tells the two apart.
   *
   * Zero is therefore a real answer, reached only by an asset that did record
   * units and has since sold them all. A `< 1` test used to fold that in with
   * "no units recorded", and swallowed every fractional holding with it: 0.6
   * units of a fund was valued at one whole unit's NAV, and a position sold in
   * full still showed a unit's worth rather than nothing.
   */
  public getCurrentHoldings(): number | undefined {
    if (!this.tracksQuantity()) return undefined;
    return soldOutToZero(this.getTotalQty(undefined, false));
  }

  /** Units held at the end of `date`, or `undefined` for an asset that does not record units. */
  public getUnitsOn(date: Date): number | undefined {
    if (!this.tracksQuantity()) return undefined;
    return soldOutToZero(this.getTotalQty(date, false));
  }

  /**
   * The script value is in effect and no units are recorded, so it is counted as one unit. Right
   * for a script returning the whole position, wrong for a per-unit price: the page says so.
   */
  public isValuedAsOneUnit(): boolean {
    return (
      this.valueModel === ValueModel.MARKET_BASED &&
      this.isScriptValueCurrent() &&
      !this.tracksQuantity()
    );
  }

  private tracksQuantity(): boolean {
    return this.investments.some(transaction => (transaction.quantity ?? 0) !== 0);
  }

  /** With a `converter`, in the primary currency: today's value at today's rate, less the cost at each year's. */
  public getProfitLoss(converter?: CurrencyConverter): number | undefined {
    const value = this.getValue();
    if (value === undefined) return undefined;
    const now = converter ? converter.toBase(value, this.currency) : value;
    return now - this.getCostBasis(converter) + this.getDividends(converter);
  }

  public getValue(): number | undefined {
    return this.getValueOn(new Date());
  }

  /** The gain as a percent of invested plus received; undefined with no value or nothing in. */
  public getReturnPercent(converter?: CurrencyConverter): number | undefined {
    const invested = this.getCostBasis(converter);
    const profitLoss = this.getProfitLoss(converter);
    if (profitLoss === undefined || invested <= 0) return undefined;
    return (profitLoss / invested) * 100;
  }

  /** Every recorded transaction, newest first. Scheduled SIP instalments not yet due are not here. */
  public getTransactions(): Investment[] {
    return [...this.investments].sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  public getSIPs(): SIP[] {
    return [...this.sips];
  }

  /**
   * How far `on` is from the first investment to maturity, 0–100. Undefined
   * without a maturity date or before anything is invested — there is no start
   * to measure from.
   */
  public getMaturityProgress(on: Date): number | undefined {
    if (!this.maturityDate) return undefined;
    const start = this.getInvestments(on, false)[0]?.date;
    if (!start) return undefined;
    const span = this.maturityDate.getTime() - start.getTime();
    if (span <= 0) return 100;
    return Math.max(0, Math.min(100, ((on.getTime() - start.getTime()) / span) * 100));
  }

  public getValueOn(date: Date, includeFutureInvestments: boolean = false): number | undefined {
    switch (this.valueModel) {
      case ValueModel.MARKET_BASED: {
        const investments = this.getInvestments(date, includeFutureInvestments);
        // No transactions at all: the recorded value is the whole story. Some, but
        // none yet by `date`: nothing was held then, so 0 (not today's value).
        if (this.investments.every(tx => tx.isDividend())) return this.getMarketValue();
        if (investments.every(tx => tx.isDividend())) return 0;
        // Every unit sold by `date`: worth nothing, whatever the cash flows sum to.
        if (
          this.tracksQuantity() &&
          soldOutToZero(this.getTotalQty(date, includeFutureInvestments)) === 0
        )
          return 0;

        // From the valuation to today, the worth is what was recorded plus money
        // added since; growing it through the IRR invented returns and, at the
        // old ±100% cap, disguised a wrong price as a plausible one.
        const valuedOn = this.getMarketValueDate();
        if (valuedOn && date >= valuedOn && date.getTime() <= Date.now()) {
          if (this.isScriptValueCurrent() && this.tracksQuantity())
            return (
              this.scriptValue! *
              this.splitFactor(valuedOn, date) *
              soldOutToZero(this.getTotalQty(date, includeFutureInvestments))
            );
          return (
            this.getMarketValue()! + this.amountAddedAfter(valuedOn, date, includeFutureInvestments)
          );
        }

        const between = this.valueBetweenKnownPoints(date);
        if (between !== undefined) return between;

        const irr = this.getGrowthRate();
        if (irr === undefined) return undefined;
        return IRRCalculator.getInstance().calculateFutureValueOnIRR(
          investments.map(toCashFlow),
          irr,
          date,
          this.getReturnSince() !== undefined
        );
      }
      case ValueModel.FIXED_INCOME: {
        // Growth stops at maturity; money added after it counts at face value.
        const fixedIncomeEffectiveDate =
          this.maturityDate && date > this.maturityDate ? this.maturityDate : date;
        const grown = IRRCalculator.getInstance().calculateFutureValueOnIRR(
          this.cashFlows(fixedIncomeEffectiveDate, includeFutureInvestments),
          this.interestRate!,
          fixedIncomeEffectiveDate
        );
        return (
          grown + this.amountAddedAfter(fixedIncomeEffectiveDate, date, includeFutureInvestments)
        );
      }
      case ValueModel.MATURITY_BASED: {
        // A recorded surrender value is what the policy pays today; the maturity curve
        // overstates that for years, so from its date the recorded value wins.
        // A stored year-end counts as a newer surrender value only before maturity: a matured
        // policy is worth its payout.
        const recorded =
          this.maturityDate && date >= this.maturityDate
            ? this.manualPoint()
            : this.recordedPoint();
        if (recorded && date >= recorded.date && date.getTime() <= Date.now())
          return (
            recorded.value + this.amountAddedAfter(recorded.date, date, includeFutureInvestments)
          );
        const between = this.valueBetweenKnownPoints(date);
        if (between !== undefined) return between;
        // The maturity amount is what *all* the premiums buy, so the rate is fitted
        // to everything paid by today (or by `date`, projecting forward) — never to
        // the few paid by an earlier `date`, which solves to nonsense and read as 0.
        const now = new Date();
        const maturityIRR = IRRCalculator.getInstance().calculateIRR({
          transactions: this.cashFlows(date < now ? now : date, includeFutureInvestments),
          value: this.maturityAmount!,
          valueUpdatedOn: this.maturityDate!,
          wholeFirstYear: false,
        });
        const maturityBasedEffectiveDate =
          this.maturityDate && date > this.maturityDate ? this.maturityDate : date;
        // As above: past maturity the plan stops growing, and money put in after
        // it must not be discounted *backwards* to the maturity date, which is
        // what passing it through the growth call did.
        const grown = IRRCalculator.getInstance().calculateFutureValueOnIRR(
          this.cashFlows(maturityBasedEffectiveDate, includeFutureInvestments),
          maturityIRR,
          maturityBasedEffectiveDate
        );
        return (
          grown + this.amountAddedAfter(maturityBasedEffectiveDate, date, includeFutureInvestments)
        );
      }
      default:
        return undefined;
    }
  }

  /**
   * Net amount transacted strictly after `from` and up to `to`. This is the
   * money a value model has stopped accounting for — see the maturity cases in
   * `getValueOn`.
   */
  private amountAddedAfter(from: Date, to: Date, considerFutureTransactions: boolean): number {
    if (from >= to) return 0;
    return this.getInvestments(to, considerFutureTransactions)
      .filter(tx => tx.date > from)
      .reduce((total, tx) => total + tx.getSignedAmount(), 0);
  }

  private cashFlows(till: Date, considerFutureTransactions: boolean) {
    return this.getInvestments(till, considerFutureTransactions).map(toCashFlow);
  }

  public getInvestments(till: Date, considerFutureTransactions: boolean): Investment[] {
    let allTransactions = this.investments.filter(t => t.date <= till);
    if (considerFutureTransactions) {
      const futureTransactions = this.sips.map(sip => sip.getPendingOccurrences(till)).flat();
      allTransactions = allTransactions.concat(futureTransactions);
    }
    return allTransactions.sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  public getMarketValue(): number | undefined {
    if (this.valueModel !== ValueModel.MARKET_BASED) {
      return undefined;
    }

    if (this.isScriptValueCurrent()) {
      const holdings = this.getCurrentHoldings();
      if (holdings === undefined) return this.scriptValue!;
      return (
        this.scriptValue! * this.splitFactor(this.scriptValueUpdatedAt!, new Date()) * holdings
      );
    }
    return this.recordedPoint()?.value ?? this.manualValue;
  }

  public getMarketValueDate(): Date | undefined {
    if (this.valueModel !== ValueModel.MARKET_BASED) return undefined;
    return this.isScriptValueCurrent() ? this.scriptValueUpdatedAt : this.recordedPoint()?.date;
  }

  /**
   * Closed years from the first transaction's to last year with no stored value, oldest first. A
   * closed or matured asset stops the year before it closed: that year-end is 0 or the payout.
   */
  public getMissingYearEnds(today: Date): number[] {
    // A dividend can arrive after the last unit is sold; it doesn't extend the holding.
    const dates = this.getInvestments(today, false)
      .filter(tx => !tx.isDividend())
      .map(tx => tx.date);
    if (!this.tracksYearEnds() || dates.length === 0) return [];
    let last = today.getUTCFullYear() - 1;
    const status = this.getStatus(today);
    if (status === 'matured') last = Math.min(last, this.maturityDate!.getUTCFullYear() - 1);
    if (status === 'closed') last = Math.min(last, dates[dates.length - 1].getUTCFullYear() - 1);
    const missing: number[] = [];
    for (let year = dates[0].getUTCFullYear(); year <= last; year++)
      if (this.yearEndValues[String(year)] === undefined) missing.push(year);
    return missing;
  }

  /** The years a year-end can be entered for, newest first: those stored and those missing. */
  public getYearEndYears(today: Date): number[] {
    const stored = Object.keys(this.yearEndValues).map(Number);
    return [...new Set([...stored, ...this.getMissingYearEnds(today)])].sort((a, b) => b - a);
  }

  /** Stored year-ends the valuation reads: closed years, held by then, with a usable number. */
  private yearEndPoints(): ValuePoint[] {
    if (!this.tracksYearEnds()) return [];
    const first = this.getInvestments(new Date(), false)[0]?.date;
    const thisYear = new Date().getUTCFullYear();
    return Object.entries(this.yearEndValues)
      .map(([year, value]) => ({ date: new Date(Date.UTC(Number(year), 11, 31)), value }))
      .filter(
        ({ date, value }) =>
          date.getUTCFullYear() < thisYear &&
          Number.isFinite(value) &&
          value >= 0 &&
          (!first || date >= first)
      )
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  private manualPoint(): ValuePoint | undefined {
    if (this.manualValue === undefined || !this.manualValueUpdatedAt) return undefined;
    return { date: this.manualValueUpdatedAt, value: this.manualValue };
  }

  /** The manual value, or the latest stored year-end when that is newer: "the latest value". */
  private recordedPoint(): ValuePoint | undefined {
    const yearEnd = this.yearEndPoints().at(-1);
    const manual = this.manualPoint();
    if (yearEnd && (!manual || yearEnd.date > manual.date)) return yearEnd;
    return manual;
  }

  /**
   * A past date between two real values (a stored year-end, a recorded manual or script value, a
   * maturity payout), by Modified Dietz so it lands exactly on both. Undefined with no stored
   * year, for a future date, or past the last known point: the caller's model answers those.
   */
  private valueBetweenKnownPoints(date: Date): number | undefined {
    const yearEnds = this.yearEndPoints();
    const flows = this.getTransactions().reverse();
    if (yearEnds.length === 0 || flows.length === 0 || date.getTime() > Date.now())
      return undefined;

    const points = [...yearEnds];
    const manual = this.manualPoint();
    if (manual) points.push(manual);
    if (this.scriptValue !== undefined && this.scriptValueUpdatedAt) {
      const on = this.scriptValueUpdatedAt;
      const units = this.tracksQuantity() ? soldOutToZero(this.getTotalQty(on, false)) : 1;
      points.push({ date: on, value: this.scriptValue * units });
    }
    if (this.valueModel === ValueModel.MATURITY_BASED && this.maturityDate && this.maturityAmount)
      points.push({ date: this.maturityDate, value: this.maturityAmount });
    const known = points
      .filter(point => point.date >= flows[0].date)
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    const next = known.find(point => point.date > date);
    if (!next) return undefined;
    // Before the first known point the asset was worth nothing until its first money went in.
    const previous = known.filter(point => point.date <= date).at(-1) ?? {
      date: new Date(flows[0].date.getTime() - 1),
      value: 0,
    };
    return segmentValue(
      previous,
      next,
      flows.map(tx => ({ date: tx.date, amount: tx.getSignedAmount() })),
      date
    );
  }

  /** A recorded value more than STALE_VALUE_DAYS old: today's figure may be far off. */
  public isValueStale(on: Date): boolean {
    const valuedOn = this.getMarketValueDate();
    return !!valuedOn && on.getTime() - valuedOn.getTime() > STALE_VALUE_DAYS * ONE_DAY_MS;
  }

  /**
   * The first transaction, when a market holding is under a year old at its valuation date.
   * Its IRR is then the plain return, not a yearly rate (`IRRCalculator`'s `wholeFirstYear`).
   */
  public getReturnSince(): Date | undefined {
    const valuedOn = this.getMarketValueDate();
    const first = this.getInvestments(valuedOn ?? new Date(), false)[0]?.date;
    if (!valuedOn || !first) return undefined;
    return addUtcYears(first, 1) > valuedOn ? first : undefined;
  }

  /**
   * Closed: every recorded unit sold, or, with no units recorded, sold and its value recorded as 0
   * (a 0 with no sale is a total loss still held). Matured: a deposit or policy on or past its
   * maturity day. Computed on read; nothing is stored.
   */
  public getStatus(on: Date): 'active' | 'matured' | 'closed' {
    // Only a market price is 0 once sold out; a deposit's value comes from its cash flows.
    const holdings = this.getCurrentHoldings();
    if (this.valueModel === ValueModel.MARKET_BASED && holdings === 0) return 'closed';
    if (
      holdings === undefined &&
      this.getMarketValue() === 0 &&
      this.investments.some(tx => tx.isSell())
    )
      return 'closed';
    if (
      (this.valueModel === ValueModel.FIXED_INCOME ||
        this.valueModel === ValueModel.MATURITY_BASED) &&
      this.maturityDate &&
      this.maturityDate <= utcDay(on)
    )
      return 'matured';
    return 'active';
  }

  /**
   * What a per-unit price from `from` is worth per unit at `to`: units before ÷ units after for
   * each ₹0 buy (split, bonus) in between, so a price fetched before a split isn't applied to the
   * units it added (#57). 1 with none.
   */
  private splitFactor(from: Date, to: Date): number {
    let units = 0;
    let factor = 1;
    // On its day a split comes before other trades: those happen at the post-split price.
    const isSplit = (tx: Investment) => tx.totalAmount === 0 && !tx.isSell();
    const ordered = this.getInvestments(to, false).sort(
      (a, b) => a.date.getTime() - b.date.getTime() || Number(isSplit(b)) - Number(isSplit(a))
    );
    for (const tx of ordered) {
      const before = units;
      units += tx.getSignedQuantity();
      if (tx.date > from && isSplit(tx) && before > 0 && units > 0) factor *= before / units;
    }
    return factor;
  }

  /** A script value exists and is at least as new as the manual one. */
  private isScriptValueCurrent(): boolean {
    if (!this.scriptValue || !this.scriptValueUpdatedAt) return false;
    const yearEnd = this.yearEndPoints().at(-1);
    if (yearEnd && yearEnd.date > this.scriptValueUpdatedAt) return false;
    return !this.manualValueUpdatedAt || this.scriptValueUpdatedAt >= this.manualValueUpdatedAt;
  }

  /**
   * Solved once per entity. The inputs are all fixed at construction, and the
   * timeline asks for it once per asset per plotted date, each a full run of
   * the iterative solver.
   */
  public getIRR(): number | undefined {
    if (!this.irr) this.irr = { value: this.solveIRR(true) };
    return this.irr.value;
  }

  /**
   * The IRR without dividends: what the holding itself grows by. Back-projection and goals use it,
   * since a dividend paid out is not in the value and must not compound into it.
   */
  public getGrowthRate(): number | undefined {
    if (!this.investments.some(tx => tx.isDividend())) return this.getIRR();
    if (!this.growthRate) this.growthRate = { value: this.solveIRR(false) };
    return this.growthRate.value;
  }

  /**
   * The flows an IRR measured to `till` is solved from. A dividend paid after `till` still counts,
   * dated at `till`: an old recorded value would otherwise lose it.
   */
  private returnFlows(till: Date, withDividends: boolean) {
    return this.getInvestments(new Date(), false)
      .filter(tx => (tx.isDividend() ? withDividends : tx.date <= till))
      .map(tx => ({
        date: tx.date > till ? till : tx.date,
        paidOn: tx.date,
        amount: tx.getCashFlow(),
      }));
  }

  /**
   * What the money cost and earned in the primary currency (`docs/yearly-currency-rates.md`), or
   * undefined when this currency has no rate: a zero there would read as a real figure.
   */
  public getPrimaryFigures(converter: CurrencyConverter): PrimaryFigures | undefined {
    if (!converter.hasRate(this.currency)) return undefined;
    return {
      value:
        this.getValue() === undefined
          ? undefined
          : converter.toBase(this.getValue()!, this.currency),
      invested: this.getTotalInvestedAmount(undefined, false, converter),
      received: this.getTotalReceivedAmount(undefined, false, converter),
      realised: this.getRealisedGain(converter),
      dividends: this.getDividends(converter),
      profitLoss: this.getProfitLoss(converter),
      returnPercent: this.getReturnPercent(converter),
      irr: this.getPrimaryIRR(converter),
    };
  }

  /**
   * The IRR in the primary currency: each cash flow at its year's rate against today's value at
   * today's, so it includes currency movement. One formula for every value model, since `getValue`
   * already embodies each. The own-currency `getIRR` stays what back-projection and goals grow by.
   * Undefined without a rate for this asset's currency.
   */
  public getPrimaryIRR(converter: CurrencyConverter): number | undefined {
    if (this.currency === converter.getBaseCurrency()) return this.getIRR();
    if (!converter.hasRate(this.currency)) return undefined;
    if (this.primaryIrr?.converter !== converter)
      this.primaryIrr = { converter, value: this.solvePrimaryIRR(converter) };
    return this.primaryIrr.value;
  }

  private solvePrimaryIRR(converter: CurrencyConverter): number | undefined {
    // A market price is measured to its valuation date, as `solveIRR` does, so a stale price
    // ranks the same in either currency; other models to today.
    const market = this.valueModel === ValueModel.MARKET_BASED;
    const horizon = (market ? this.getMarketValueDate() : undefined) ?? new Date();
    const value = market ? this.getMarketValue() : this.getValue();
    // No value, or worth nothing: the own IRR already says what that means (0, or a total loss).
    if (value === undefined || value === 0) return this.getIRR();
    const flows = this.returnFlows(horizon, true);
    // Under a year the solver gives the plain return, not a yearly rate: keep the own one.
    if (flows.length === 0 || addUtcYears(flows[0].date, 1) > horizon) return this.getIRR();
    return IRRCalculator.getInstance().calculateIRR({
      transactions: flows.map(flow => ({
        date: flow.date,
        amount: converter.toBase(flow.amount, this.currency, flow.paidOn),
      })),
      value: converter.toBase(value, this.currency, horizon),
      valueUpdatedOn: horizon,
    });
  }

  private solveIRR(withDividends: boolean): number | undefined {
    switch (this.valueModel) {
      case ValueModel.MARKET_BASED: {
        // No price yet: valued at cost. Worth 0 while still held: a total loss.
        // (Sold in full is also 0, but the sells carry the return.)
        const value = this.getMarketValue();
        if (value === undefined) return 0;
        if (value === 0 && this.getCurrentHoldings() !== 0) return -100;
        // Only the money the recorded value measured: a later deposit would make
        // the older, smaller value fit at -100% and zero the asset.
        const valuedOn = this.getMarketValueDate() ?? new Date();
        return IRRCalculator.getInstance().calculateIRR({
          transactions: this.returnFlows(valuedOn, withDividends),
          value,
          valueUpdatedOn: valuedOn,
        });
      }
      case ValueModel.MATURITY_BASED:
        if (this.maturityAmount === undefined || this.maturityDate === undefined) return undefined;
        return IRRCalculator.getInstance().calculateIRR({
          transactions: this.returnFlows(new Date(), withDividends),
          value: this.maturityAmount ?? 0,
          valueUpdatedOn: this.maturityDate ?? new Date(),
          wholeFirstYear: false,
        });
      case ValueModel.FIXED_INCOME:
        return this.interestRate;
      default:
        return undefined;
    }
  }

  public needsScriptExecution(): boolean {
    return needsScriptExecution(this);
  }
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const STALE_VALUE_DAYS = 90;

/** Fractional units bought and sold leave float dust (0.1 × 3 − 0.3 ≈ 5.5e-17), not 0. */
function soldOutToZero(quantity: number): number {
  return Math.abs(quantity) < 1e-9 ? 0 : quantity;
}

/**
 * Whether this asset's value script is due a run.
 *
 * A free function as well as a method because the startup refresh decides from
 * the stored rows: loading every asset's transactions and SIPs — two queries
 * each — only to ask which scripts are stale is N+1 for data the question never
 * reads.
 */
export function needsScriptExecution(asset: IAsset): boolean {
  if (asset.valueModel !== ValueModel.MARKET_BASED || !asset.script) return false;
  if (asset.scriptValue === undefined || asset.scriptValueUpdatedAt === undefined) return true;
  return Date.now() - asset.scriptValueUpdatedAt.getTime() > ONE_DAY_MS;
}
