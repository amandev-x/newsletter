import client from "../config/redis.js";

export function getSubscriptionsCacheKey(userId, page, limit) {
  return `user:${userId}:subscriptions:page:${page}:limit:${limit}`;
}

export async function invalidateUserSubscriptionsCache(userId) {
  const pattern = `user:${userId}:subscriptions:*`;
  const keysToDelete = [];

  for await (const batch of client.scanIterator({
    MATCH: pattern,
    COUNT: 50,
  })) {
    if (batch.length > 0) {
      await client.del(batch);
    }

    if (keysToDelete.length > 0) {
      await client.del(keysToDelete);
    }
  }
}
