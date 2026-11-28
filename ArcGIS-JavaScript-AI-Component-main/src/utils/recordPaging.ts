import type { ObjectId } from "@arcgis/core/views/types";

export const RECORD_PAGE_SIZE = 50;

export async function queryRecordPage<T, Id extends ObjectId>(
  objectIds: readonly Id[],
  page: number,
  fetchBatch: (ids: Id[]) => Promise<{ features: T[]; exceededTransferLimit?: boolean }>,
  signal: AbortSignal,
): Promise<T[]> {
  if (!Number.isInteger(page) || page < 0 || page * RECORD_PAGE_SIZE >= objectIds.length) {
    throw new RangeError("עמוד הרשומות המבוקש אינו זמין");
  }
  const fetchCompleteBatch = async (ids: Id[]): Promise<T[]> => {
    signal.throwIfAborted();
    const result = await fetchBatch(ids);
    signal.throwIfAborted();
    if (!result.exceededTransferLimit) return result.features;
    if (ids.length === 1) throw new Error("לא ניתן לטעון את כל הרשומות בעמוד");
    const middle = Math.ceil(ids.length / 2);
    const first = await fetchCompleteBatch(ids.slice(0, middle));
    const second = await fetchCompleteBatch(ids.slice(middle));
    return [...first, ...second];
  };
  const pageIds = objectIds.slice(page * RECORD_PAGE_SIZE, (page + 1) * RECORD_PAGE_SIZE);
  const features = await fetchCompleteBatch(pageIds);
  if (features.length === 0) throw new Error("לא נמצאו רשומות בעמוד המבוקש");
  return features;
}
