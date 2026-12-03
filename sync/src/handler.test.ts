import { beforeEach, describe, expect, it, vi } from "vitest";
import { handler } from "./handler";

// In-memory stand-in for the table, honouring only the conditions the handler uses.
const table = vi.hoisted(() => new Map<string, any>());

vi.mock("@aws-sdk/lib-dynamodb", () => {
  const command = (type: string) =>
    class {
      type = type;
      constructor(public input: any) {}
    };
  const fail = (name: string) => Object.assign(new Error(name), { name });
  const holds = ({ Item, Key, ConditionExpression: c, ExpressionAttributeValues: v }: any) => {
    const current = table.get((Key ?? Item).keyId);
    if (!c) return true;
    if (c.startsWith("attribute_not_exists")) return !current;
    return !!current && (!c.includes(":expected") || current.version === v[":expected"]);
  };
  const send = async ({ type, input }: any) => {
    if (type === "get") return { Item: table.get(input.Key.keyId) };
    if (type === "transact") {
      const puts = input.TransactItems.map((t: any) => t.Put);
      if (!puts.every(holds)) throw fail("TransactionCanceledException");
      puts.forEach((p: any) => table.set(p.Item.keyId, p.Item));
      return {};
    }
    if (!holds(input)) throw fail("ConditionalCheckFailedException");
    if (type === "put") table.set(input.Item.keyId, input.Item);
    if (type === "delete") table.delete(input.Key.keyId);
    if (type === "update") {
      const { keyId, version } = table.get(input.Key.keyId);
      const next = { keyId, version: version + 1, updatedAt: input.ExpressionAttributeValues[":updatedAt"] };
      table.set(keyId, next);
      return { Attributes: next };
    }
    return {};
  };
  return {
    DynamoDBDocumentClient: { from: () => ({ send }) },
    PutCommand: command("put"),
    GetCommand: command("get"),
    UpdateCommand: command("update"),
    DeleteCommand: command("delete"),
    TransactWriteCommand: command("transact"),
  };
});

async function call(httpMethod: string, resource: string, keyId?: string, body?: object) {
  const result = await handler({ httpMethod, resource, pathParameters: { keyId }, body: body && JSON.stringify(body) });
  return { status: result.statusCode, body: JSON.parse(result.body) };
}

const create = async () => (await call("POST", "/data", undefined, { payload: "first" })).body.keyId;
const put = (keyId: string, body: object) => call("PUT", "/data/{keyId}", keyId, body);
const get = (keyId: string) => call("GET", "/data/{keyId}", keyId);

describe("sync handler", () => {
  beforeEach(() => table.clear());

  it("creates, reads and deletes a dataset", async () => {
    const keyId = await create();
    expect((await get(keyId)).body).toMatchObject({ version: 1, payload: "first" });
    expect((await call("DELETE", "/data/{keyId}", keyId)).status).toBe(200);
    expect((await get(keyId)).status).toBe(404);
  });

  it("refuses a stale write and stores nothing from it", async () => {
    const keyId = await create();
    expect((await put(keyId, { payload: "second", expectedVersion: 1 })).status).toBe(200);
    expect(await put(keyId, { payload: "stale", expectedVersion: 1 })).toMatchObject({ status: 409, body: { version: 2 } });
    expect((await get(keyId)).body).toMatchObject({ version: 2, payload: "second" });
  });

  it("still accepts a write with no expectedVersion", async () => {
    const keyId = await create();
    expect((await put(keyId, { payload: "legacy" })).body.version).toBe(2);
    expect((await call("GET", "/data/{keyId}/version", keyId)).body.version).toBe(2);
  });

  it("rejects bad input and unknown keys", async () => {
    expect((await call("POST", "/data", undefined, {})).status).toBe(400);
    expect((await put("missing", { payload: "x" })).status).toBe(404);
    expect((await put("missing", { payload: "x", expectedVersion: 1 })).status).toBe(404);
  });
});
