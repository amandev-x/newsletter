import client from "../config/redis.js";

export async function getCache(key) {
  try {
    const cachedData = await client.get(key);

    return cachedData ? JSON.parse(cachedData) : null;
  } catch (error) {
    console.log("Redis cache read failed:", error.message);
    return null;
  }
}

export async function setCache(key, data, TTL = 300) {
  try {
    const serializedData = JSON.stringify(data);
    if (serializedData === undefined) {
      throw new Error("Cache data must be JSON serializable");
    }

    await client.set(key, serializedData, {
      EX: TTL,
    });
  } catch (error) {
    console.error("Redis cache write failed:", error.message);
  }
}

export async function deleteCache(key) {
  try {
    await client.del(key);
  } catch (error) {
    console.error("Redis cache deletion failed:", error.message);
  }
}
