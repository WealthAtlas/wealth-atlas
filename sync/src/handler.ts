import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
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
 * Every PUT names the version it replaces and writes both items in one
 * transaction, so they cannot disagree.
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

  const item = split.Item;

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

// Update existing dataset, only from the version the client names
async function updateData(event: any, tableName: string) {
  const keyId = event.pathParameters?.keyId;

  if (!keyId) {
    return response(400, { error: "keyId is required" });
  }

  const body = JSON.parse(event.body || "{}");

  if (!body.payload) {
    return response(400, { error: "payload is required" });
  }
  if (!Number.isInteger(body.expectedVersion)) {
    return response(400, { error: "expectedVersion must be an integer" });
  }

  return await updateIfUnchanged(tableName, keyId, body, body.expectedVersion, new Date().toISOString());
}

/**
 * The compare-and-swap. The pointer accepts a write only from the version it is
 * on, so the second of two racing pushes gets a 409 instead of replacing the
 * first. Both items go in one transaction: the new version and its payload are
 * visible together or not at all.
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

function response(statusCode: number, body: any) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
      "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS"
    },
    body: JSON.stringify(body),
  };
}
