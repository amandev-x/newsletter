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

export function getPublicNewslettersCacheKey(storeId, page, limit) {
  return `store:${storeId}:newsletters:page:${page}:limit:${limit}`;
}

export function getManagedNewslettersCacheKey(
  storeId,
  userId,
  status = "all",
  page,
  limit,
) {
  return `store:${storeId}:newsletters:manage:owner:${userId}:status:${status}:page:${page}:limit:${limit}`;
}

export function getNewsletterByIdCacheKey(storeId, newsletterId) {
  return `store:${storeId}:newsletter:${newsletterId}`;
}

// Use when a draft is created, updated or deleted
export async function invalidateDraftNewsletterCache(storeId, newsletterId) {
  const tasks = [deleteByPattern(`store:${storeId}:newsletters:manage:*`)];

  if (newsletterId) {
    tasks.push(deleteCache(getNewsletterByIdCacheKey(storeId, newsletterId)));
  }

  await Promise.all(tasks);
}

// Use when a newsletter is published (affects  public list, manage list and single)
export async function invalidatePublishedNewsletterCache(
  storeId,
  newsletterId,
) {
  const tasks = [
    deleteByPattern(`store:${storeId}:newsletters:page:*`),
    deleteByPattern(`store:${storeId}:newsletters:manage:*`),
  ];

  if (newsletterId) {
    tasks.push(client.del(getNewsletterByIdCacheKey(storeId, newsletterId)));
  }

  await Promise.all(tasks);
}
