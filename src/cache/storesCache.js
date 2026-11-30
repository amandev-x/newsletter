import client from "../config/redis.js";
import { deleteCache } from "./cache.js";

async function deleteByPattern(pattern) {
  for await (const batch of client.scanIterator({
    MATCH: pattern,
    COUNT: 50,
  })) {
    if (batch.length > 0) {
      await client.del(batch);
    }
  }
}

export function getAllStoresCacheKey(page, limit) {
  return `stores:all:page:${page}:limit:${limit}`;
}

export function getUserStoresCacheKey(userId, page, limit) {
  return `users:${userId}:stores:page:${page}:limit:${limit}`;
}

export function getStoreBySlugCacheKey(slug) {
  return `store:slug:${slug}`;
}

export async function invalidateAllStoresCache() {
  await deleteByPattern("stores:all:*");
}

export async function invalidateUserStoresCache(userId) {
  await deleteByPattern(`users:${userId}:stores:*`);
}

export async function invalidateStoreBySlugCache(slug) {
  if (!slug) return;
  await deleteCache(getStoreBySlugCacheKey(slug));
}
