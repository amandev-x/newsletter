import { createClient } from "redis";
import { configDotenv } from "dotenv";
import { fileURLToPath } from "node:url";

configDotenv({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

if (!process.env.REDIS_BULLMQ_URL) {
  throw new Error("REDIS_BULLMQ_URL is not defined");
}

const message_queue_client = createClient({
  url: process.env.REDIS_BULLMQ_URL,

  socket: {
    connectTimeout: 5000,

    reconnectStrategy: (retries) => {
      if (retries > 5) {
        console.error("Redis reconnection attempts exhausted");
        return false;
      }

      return Math.min(retries * 500, 3000);
    },
  },
});

message_queue_client.on("error", (err) => {
  console.log("Redis client error", err);
});

message_queue_client.on("connect", () => {
  console.log("BullMQ Redis container connecting...");
});

message_queue_client.on("ready", () => {
  console.log("BullMQ Redis container connection ready");
});

message_queue_client.on("reconnecting", () => {
  console.log("BullMQ Redis container reconnecting");
});

message_queue_client.on("end", () => {
  console.log("BullMQ Redis container connection closed");
});

export default message_queue_client;
