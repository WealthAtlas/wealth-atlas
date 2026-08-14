import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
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
 * A PUT bumps the pointer first and writes the blob second. If it dies in
 * between, the pointer is briefly ahead of the blob: a client pulls, gets the
 * older blob, records *the blob's* version, and pulls again on its next tick.
 * Stale-forward is self-correcting; the opposite order would let a client
 * record a version it never actually received and skip the update for good.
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
