import { DBCinema, DBMovie, DBSchedule } from "./types";
type Item = DBCinema | DBMovie | DBSchedule;
export declare const generateItem: (item: Item) => {
    PutRequest: {
        Item: Record<string, import("@aws-sdk/client-dynamodb").AttributeValue>;
    };
};
export declare const generateBatch: (data: Item[]) => {
    PutRequest: {
        Item: Record<string, import("@aws-sdk/client-dynamodb").AttributeValue>;
    };
}[];
export declare const generateSeedData: () => any[];
export {};
