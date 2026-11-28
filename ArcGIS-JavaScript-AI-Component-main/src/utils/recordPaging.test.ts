import assert from "node:assert/strict";
import test from "node:test";
import { queryRecordPage } from "./recordPaging";

test("record pages load only their 50-record window, including the final partial page", async () => {
  const ids = Array.from({ length: 123 }, (_, i) => (9007199254740993n + BigInt(i)).toString());
  const requests: string[][] = [];
  const fetchBatch = async (batch: string[]) => {
    requests.push(batch);
    return { features: batch };
  };
  const signal = new AbortController().signal;
  const first = await queryRecordPage(ids, 0, fetchBatch, signal);
  const second = await queryRecordPage(ids, 1, fetchBatch, signal);
  const last = await queryRecordPage(ids, 2, fetchBatch, signal);
  assert.deepEqual(requests.map((batch) => batch.length), [50, 50, 23]);
  assert.deepEqual([...first, ...second, ...last], ids);
});

test("record pages split transfer-limited requests without fetching other pages or dropping records", async () => {
  const ids = Array.from({ length: 123 }, (_, i) => i + 1);
  const requests: number[][] = [];
  const features = await queryRecordPage(ids, 1, async (batch) => {
    requests.push(batch);
    return { features: batch.slice(0, 12), exceededTransferLimit: batch.length > 12 };
  }, new AbortController().signal);
  assert.deepEqual(features, ids.slice(50, 100));
  assert.ok(requests.every((batch) => batch.length <= 50 && batch.every((id) => id >= 51 && id <= 100)));
});

test("canceling a page prevents follow-up requests even when the service ignores cancellation", async () => {
  const controller = new AbortController();
  let requests = 0;
  const page = queryRecordPage([1, 2, 3], 0, async () => {
    requests++;
    controller.abort();
    return { features: [1], exceededTransferLimit: true };
  }, controller.signal);
  await assert.rejects(page, { name: "AbortError" });
  assert.equal(requests, 1);
});
