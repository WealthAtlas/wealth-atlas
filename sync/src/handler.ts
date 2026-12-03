import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand, DeleteCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import * as crypto from "crypto";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

/**
 * A dataset is stored as two items so that a freshness check never reads the
 * blob. DynamoDB bills GetItem on the *stored* item size, so a
 * ProjectionExpression would trim the response without trimming the cost — the
 * version has to live in an item of its own.
 *
 *   <keyId>           pointer: { version, updatedAt }              ~100 bytes
 *   <keyId>#payload   blob:    { version, payload, meta, ... }     100s of KB
 *
 * A PUT that names the version it is replacing writes both items in one
 * transaction, so they cannot disagree. A PUT that does not (an older client)
 * keeps the original two-step path: bump the pointer, then write the blob.
 *
 * The two-step path is why the transaction exists. Its writes are separately
 * ordered, so two concurrent PUTs can allocate versions 6 and 7 and then land
 * their blobs the other way round, leaving the pointer on 7 and the stored blob
 * on 6 — permanently, since nothing reconciles them. A client then sees
 * /version answer 7 and /data answer 6 for ever: its cheap freshness check never
 * matches again, so every poll downloads the whole blob, and its every push is
 * refused because its base can never equal the pointer. The same state follows a
 * Lambda dying between the two writes. The comment that used to sit here called
 * that self-correcting, which was wrong: nothing heals it but a later successful
 * PUT.
 *
 * Datasets written before the split are a single item holding everything under
 * <keyId>. Reads fall back to that shape, and the next PUT migrates it.
 */
const PAYLOAD_SUFFIX = "#payload";

function payloadKey(keyId: string): string {
  return `${keyId}${PAYLOAD_SUFFIX}`;
}

export const handler = async (event: any) => {
  const tableName = process.env.TABLE_NAME!;

  try {
    if (event.httpMethod === "OPTIONS") {
      return response(200, {});
    }

    // POST /data - Create new dataset
    if (event.httpMethod === "POST" && event.resource === "/data") {
      return await createData(event, tableName);
    }

    // GET /data/{keyId}/version - Cheap freshness check, no payload
    if (event.httpMethod === "GET" && event.resource === "/data/{keyId}/version") {
      return await getVersion(event, tableName);
    }

    // GET /data/{keyId} - Retrieve dataset
    if (event.httpMethod === "GET" && event.resource === "/data/{keyId}") {
      return await getData(event, tableName);
    }

    // PUT /data/{keyId} - Update existing dataset
    if (event.httpMethod === "PUT" && event.resource === "/data/{keyId}") {
      return await updateData(event, tableName);
    }

    // DELETE /data/{keyId} - Delete dataset
    if (event.httpMethod === "DELETE" && event.resource === "/data/{keyId}") {
      return await deleteData(event, tableName);
    }

    return response(400, { error: "Unsupported method or path" });
  } catch (err) {
    console.error("Handler error:", err);
    return response(500, { error: "Internal Server Error" });
  }
};

// Create new dataset
async function createData(event: any, tableName: string) {
  try {
    const body = JSON.parse(event.body || "{}");

    // Validate required fields
    if (!body.payload) {
      return response(400, { error: "payload is required" });
    }

    const keyId = crypto.randomUUID();
    const version = 1;
    const updatedAt = new Date().toISOString();

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          keyId: payloadKey(keyId),
          version,
          payload: body.payload,
          meta: body.meta || null,
          updatedAt
        }
      })
    );

    // The pointer is the commit record, so it goes in last.
    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: { keyId, version, updatedAt },
        ConditionExpression: "attribute_not_exists(keyId)"
      })
    );

    return response(201, {
      keyId,
      version,
      updatedAt
    });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return response(409, { error: "Dataset already exists" });
    }
    throw error;
  }
}

// Get just the version - what a poll actually needs
async function getVersion(event: any, tableName: string) {
  const keyId = event.pathParameters?.keyId;

  if (!keyId) {
    return response(400, { error: "keyId is required" });
  }

  const result = await docClient.send(
    new GetCommand({
      TableName: tableName,
      Key: { keyId },
      ProjectionExpression: "#version, updatedAt",
      ExpressionAttributeNames: { "#version": "version" }
    })
  );

  if (!result.Item) {
    return response(404, { error: "Dataset not found" });
  }

  return response(200, {
    keyId,
    version: result.Item.version,
    updatedAt: result.Item.updatedAt
  });
}

// Get existing dataset
async function getData(event: any, tableName: string) {
  const keyId = event.pathParameters?.keyId;

  if (!keyId) {
    return response(400, { error: "keyId is required" });
  }

  const split = await docClient.send(
    new GetCommand({
      TableName: tableName,
      Key: { keyId: payloadKey(keyId) }
    })
  );

  // Pre-split datasets keep the payload on the pointer item itself.
  const item =
    split.Item ??
    (
      await docClient.send(
        new GetCommand({
          TableName: tableName,
          Key: { keyId }
        })
      )
    ).Item;

  if (!item || !item.payload) {
    return response(404, { error: "Dataset not found" });
  }

  return response(200, {
    keyId,
    version: item.version,
    payload: item.payload,
    meta: item.meta,
    updatedAt: item.updatedAt
  });
}

// Update existing dataset
async function updateData(event: any, tableName: string) {
  const keyId = event.pathParameters?.keyId;

  if (!keyId) {
    return response(400, { error: "keyId is required" });
  }

  try {
    const body = JSON.parse(event.body || "{}");

    if (!body.payload) {
      return response(400, { error: "payload is required" });
    }

    const updatedAt = new Date().toISOString();
    const expectedVersion = body.expectedVersion;

    if (expectedVersion !== undefined) {
      if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion)) {
        return response(400, { error: "expectedVersion must be an integer" });
      }
      return await updateIfUnchanged(tableName, keyId, body, expectedVersion, updatedAt);
    }

    // No expected version: an older client, which cannot be told about a
    // conflict because it has no idea it might be in one. Left on the original
    // last-writer-wins path rather than being refused, so an app that has not
    // updated yet keeps working exactly as it did.
    //
    // Allocating the version on the pointer keeps the increment atomic. REMOVE
    // sheds the inlined payload left behind by pre-split datasets, which is what
    // makes the pointer cheap to read from here on.
    const pointer = await docClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { keyId },
        UpdateExpression:
          "SET #version = #version + :inc, updatedAt = :updatedAt REMOVE payload, #meta",
        ExpressionAttributeNames: { "#version": "version", "#meta": "meta" },
        ExpressionAttributeValues: {
          ":inc": 1,
          ":updatedAt": updatedAt
        },
        ConditionExpression: "attribute_exists(keyId)",
        ReturnValues: "ALL_NEW"
      })
    );

    const version = pointer.Attributes!.version;

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          keyId: payloadKey(keyId),
          version,
          payload: body.payload,
          meta: body.meta || null,
          updatedAt
        }
      })
    );

    return response(200, {
      keyId,
      version,
      updatedAt
    });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return response(404, { error: "Dataset not found" });
    }
    throw error;
  }
}

/**
 * The compare-and-swap the client has always had to fake.
 *
 * The client reads the version and then writes, with a network round trip in
 * between, and this API used to accept every PUT — so two devices could both
 * read v5, both believe they were current, and both be taken. The loser was told
 * its push succeeded, so it stopped tracking the work as unpushed, and its next
 * pull took the winner's copy over the top. A whole database lost to two
 * ordinary edits, with nothing said.
 *
 * The condition moves that decision to the one place it can be made atomically.
 * The pointer only accepts a write from the version it is actually on, so the
 * second of two racing pushes is refused with a 409 rather than applied, and the
 * client turns that into the conflict it already knows how to ask about.
 *
 * Both items go in one transaction, which is what stops the pointer and the blob
 * disagreeing: either the new version and its payload are both visible or
 * neither is. Putting the pointer whole (rather than updating it) also sheds any
 * payload inlined on it by a pre-split dataset, the job the REMOVE used to do.
 */
async function updateIfUnchanged(
  tableName: string,
  keyId: string,
  body: any,
  expectedVersion: number,
  updatedAt: string
) {
  const version = expectedVersion + 1;

  try {
    await docClient.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tableName,
              Item: { keyId, version, updatedAt },
              ConditionExpression: "attribute_exists(keyId) AND #version = :expected",
              ExpressionAttributeNames: { "#version": "version" },
              ExpressionAttributeValues: { ":expected": expectedVersion }
            }
          },
          {
            Put: {
              TableName: tableName,
              Item: {
                keyId: payloadKey(keyId),
                version,
                payload: body.payload,
                meta: body.meta || null,
                updatedAt
              }
            }
          }
        ]
      })
    );

    return response(200, { keyId, version, updatedAt });
  } catch (error: any) {
    if (error.name !== "TransactionCanceledException") {
      throw error;
    }

    // The condition is the only one in the transaction, so a cancellation means
    // either the dataset is gone or its version has moved. Which of the two is
    // worth telling apart: one is a client pointing at nothing, the other is the
    // ordinary "another device got there first".
    const pointer = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: { keyId },
        ProjectionExpression: "#version, updatedAt",
        ExpressionAttributeNames: { "#version": "version" }
      })
    );

    if (!pointer.Item) {
      return response(404, { error: "Dataset not found" });
    }

    // The current version travels with the refusal so the client can say what it
    // is behind without a second request.
    return response(409, {
      error: "Version mismatch: another device has written since this one last synced",
      keyId,
      expectedVersion,
      version: pointer.Item.version,
      updatedAt: pointer.Item.updatedAt
    });
  }
}

// Delete dataset
async function deleteData(event: any, tableName: string) {
  const keyId = event.pathParameters?.keyId;

  if (!keyId) {
    return response(400, { error: "keyId is required" });
  }

  try {
    await docClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: { keyId },
        ConditionExpression: "attribute_exists(keyId)"
      })
    );

    await docClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: { keyId: payloadKey(keyId) }
      })
    );

    return response(200, {
      message: "Dataset deleted successfully",
      keyId
    });
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      return response(404, { error: "Dataset not found" });
    }
    throw error;
  }
}

function response(statusCode: number, body: any) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
    },
    body: JSON.stringify(body),
  };
}
