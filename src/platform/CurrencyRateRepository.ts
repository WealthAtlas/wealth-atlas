import { db } from './database';
import { Currency } from '@/shared/Currency';
import { ICurrencyRate } from '@/shared/CurrencyRate';

export class CurrencyRateRepository {
  public async getAll(): Promise<ICurrencyRate[]> {
    return await db.currencyRates.toArray();
  }

  public async getByCode(code: Currency): Promise<ICurrencyRate | undefined> {
    return await db.currencyRates.where('code').equals(code).first();
  }

  /** One row per currency: an existing row for the same code is replaced. */
  public async save(rate: ICurrencyRate): Promise<ICurrencyRate> {
    const existing = await this.getByCode(rate.code);
    const row = { ...rate, id: rate.id ?? existing?.id };
    const id = await db.currencyRates.put(row);
    return { ...row, id };
  }

  /**
   * The two script columns only, found by code: the row may have been edited or
   * replaced by a pull (with other ids) while the script ran.
   */
  public async updateScriptRate(code: Currency, value: number, updatedAt: Date): Promise<void> {
    await db.currencyRates
      .where('code')
      .equals(code)
      .modify({ scriptPerUnitInBase: value, scriptUpdatedAt: updatedAt });
  }

  public async delete(id: number): Promise<void> {
    await db.currencyRates.delete(id);
  }

  /** Used when the base currency changes and every stored rate loses its meaning. */
  public async clearAll(): Promise<void> {
    await db.currencyRates.clear();
  }
}
