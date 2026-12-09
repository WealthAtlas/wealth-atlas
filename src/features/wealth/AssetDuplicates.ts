import { IAsset } from './Asset';

type Named = Pick<IAsset, 'name' | 'isin'>;

export interface PossibleDuplicate<T extends Named> {
  by: 'name' | 'ISIN';
  assets: T[];
}

/**
 * Assets that may be one holding recorded twice: the same name (trimmed, any case) or the same
 * ISIN. A group matching on both is reported once, by name.
 */
export function findPossibleDuplicates<T extends Named>(assets: T[]): PossibleDuplicate<T>[] {
  const groupBy = (key: (asset: T) => string | undefined) => {
    const groups = new Map<string, T[]>();
    for (const asset of assets) {
      const k = key(asset);
      if (k) groups.set(k, [...(groups.get(k) ?? []), asset]);
    }
    return [...groups.values()].filter(group => group.length > 1);
  };
  const byName = groupBy(asset => asset.name.trim().toLocaleLowerCase());
  const byIsin = groupBy(asset => asset.isin?.trim().toUpperCase()).filter(
    group =>
      !byName.some(named => named.length === group.length && group.every(a => named.includes(a)))
  );
  return [
    ...byName.map(group => ({ by: 'name' as const, assets: group })),
    ...byIsin.map(group => ({ by: 'ISIN' as const, assets: group })),
  ];
}
