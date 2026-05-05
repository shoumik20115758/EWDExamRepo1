import { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  QueryCommand,
  GetCommand,
} from "@aws-sdk/lib-dynamodb";

import type { DBSchedule, Schedule } from "../shared/types";

const client = createDDbDocClient();

const jsonHeaders = {
  "content-type": "application/json",
};

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    console.log("Event: ", JSON.stringify(event));

    const cinemaId = event.pathParameters?.cinemaId;
    const movieId = event.queryStringParameters?.movieId;

    if (!cinemaId) {
      return {
        statusCode: 400,
        headers: jsonHeaders,
        body: JSON.stringify({
          message: "Missing cinemaId path parameter",
        }),
      };
    }

    if (movieId) {
      const result = await client.send(
        new GetCommand({
          TableName: process.env.TABLE_NAME,
          Key: {
            pk: `s#${cinemaId}`,
            sk: `s#${movieId}`,
          },
        })
      );

      if (!result.Item) {
        return {
          statusCode: 404,
          headers: jsonHeaders,
          body: JSON.stringify({
            message: `No schedule found for movie ${movieId} in cinema ${cinemaId}`,
          }),
        };
      }

      return {
        statusCode: 200,
        headers: jsonHeaders,
        body: JSON.stringify(result.Item.screenNo),
      };
    }

    const result = await client.send(
      new QueryCommand({
        TableName: process.env.TABLE_NAME,
        KeyConditionExpression: "pk = :pk",
        ExpressionAttributeValues: {
          ":pk": `s#${cinemaId}`,
        },
      })
    );

    const schedules: Schedule[] =
      result.Items?.map((item) => {
        const dbSchedule = item as DBSchedule;

        return {
          cinemaId,
          movieId: dbSchedule.sk.replace("s#", ""),
          screenNo: dbSchedule.screenNo,
        };
      }) || [];

    return {
      statusCode: 200,
      headers: jsonHeaders,
      body: JSON.stringify(schedules),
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