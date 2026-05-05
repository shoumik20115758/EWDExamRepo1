import { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";

import type { DBSchedule, Schedule } from "../shared/types";

import { verifyToken } from "./utils";

const client = createDDbDocClient();

const jsonHeaders = {
  "content-type": "application/json",
};

export const handler: APIGatewayProxyHandlerV2 = async (event: any) => {
  try {
    console.log("Event: ", JSON.stringify(event));

    const token = getCookieToken(event);

    if (!token) {
      return {
        statusCode: 401,
        headers: jsonHeaders,
        body: JSON.stringify({
          message: "Authentication required",
        }),
      };
    }

    const verifiedJwt = (await verifyToken(
      token,
      process.env.USER_POOL_ID,
      process.env.REGION!
    )) as any;

    if (!verifiedJwt) {
      return {
        statusCode: 401,
        headers: jsonHeaders,
        body: JSON.stringify({
          message: "Invalid authentication token",
        }),
      };
    }

    const username =
      verifiedJwt["cognito:username"] || verifiedJwt.username;

    if (username !== "admin") {
      return {
        statusCode: 403,
        headers: jsonHeaders,
        body: JSON.stringify({
          message: "Only admin can add a schedule",
        }),
      };
    }

    const schedule = JSON.parse(event.body || "{}") as Schedule;

    const existingScreenSchedule = await client.send(
      new QueryCommand({
        TableName: process.env.TABLE_NAME,
        IndexName: "screenIx",
        KeyConditionExpression: "pk = :pk AND screenNo = :screenNo",
        ExpressionAttributeValues: {
          ":pk": `s#${schedule.cinemaId}`,
          ":screenNo": schedule.screenNo,
        },
      })
    );

    if (
      existingScreenSchedule.Items &&
      existingScreenSchedule.Items.length > 0
    ) {
      return {
        statusCode: 409,
        headers: jsonHeaders,
        body: JSON.stringify({
          message: `A schedule already exists for cinema ${schedule.cinemaId} and screen ${schedule.screenNo}`,
        }),
      };
    }

    const dbSchedule: DBSchedule = {
      pk: `s#${schedule.cinemaId}`,
      sk: `s#${schedule.movieId}`,
      screenNo: schedule.screenNo,
    };

    await client.send(
      new PutCommand({
        TableName: process.env.TABLE_NAME,
        Item: dbSchedule,
        ConditionExpression: "attribute_not_exists(pk) AND attribute_not_exists(sk)",
      })
    );

    return {
      statusCode: 201,
      headers: jsonHeaders,
      body: JSON.stringify({
        message: "Schedule added",
        schedule,
      }),
    };
  } catch (error: any) {
    console.log(JSON.stringify(error));

    return {
      statusCode: 500,
      headers: jsonHeaders,
      body: JSON.stringify({
        message: "Server error",
        error,
      }),
    };
  }
};

function getCookieToken(event: any): string | undefined {
  const cookieHeader = event.headers?.Cookie || event.headers?.cookie;

  if (!cookieHeader) return undefined;

  const cookies: Record<string, string> = {};

  cookieHeader.split(";").forEach((cookie: string) => {
    const [key, ...valueParts] = cookie.trim().split("=");
    cookies[key] = valueParts.join("=");
  });

  return cookies.token;
}

function createDDbDocClient() {
  const ddbClient = new DynamoDBClient({
    region: process.env.REGION,
  });

  const marshallOptions = {
    convertEmptyValues: true,
    removeUndefinedValues: true,
    convertClassInstanceToMap: true,
  };

  const unmarshallOptions = {
    wrapNumbers: false,
  };

  const translateConfig = { marshallOptions, unmarshallOptions };

  return DynamoDBDocumentClient.from(ddbClient, translateConfig);
}