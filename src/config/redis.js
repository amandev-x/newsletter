import { createClient } from "redis";
import "dotenv/config";
// import { configDotenv } from "dotenv";
// import { fileURLToPath } from "node:url";

// configDotenv({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

if (!process.env.REDIS_URL) {
  throw new Error("REDIS_URL is not defined");
}

const client = createClient({
  url: process.env.REDIS_URL,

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

client.on("error", (err) => {
  console.log("Redis client error", err);
});

client.on("connect", () => {
  console.log("Redis connecting...");
});

client.on("ready", () => {
  console.log("Redis connection ready");
});

client.on("reconnecting", () => {
  console.log("Redis reconnecting");
});

client.on("end", () => {
  console.log("Redis connection closed");
});

export default client;
