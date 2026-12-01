import pool from "../db/db.js";
import { getPagination } from "../utils/pagination.js";
import { setCache, getCache } from "../cache/cache.js";
import {
  getSubscriptionsCacheKey,
  invalidateUserSubscriptionsCache,
} from "../cache/subscriptionCache.js";
import { newsletterEmailQueue } from "../queues/newsletter.queue.js";

const SUBSCRIPTIONS_CACHE_TTL_SECONDS = 120; // 2 Minutes

export const subscribe = async (req, res) => {
  try {
    const id = req.user.id;
    const storeId = req.params.storeId;

    // Check whether store exists
    const store = await pool.query(
      "SELECT owner_id, name FROM stores WHERE id = $1",
      [storeId],
    );

    if (store.rowCount === 0) {
      return res.status(404).json({
        message: "Store not found",
      });
    }

    // Not allowed to subscribe store owner there own store
    if (id === store.rows[0].owner_id) {
      return res.status(403).json({
        success: false,
        message: "You cannot subscribe to your own store",
      });
    }
    // Create or reactivate the subscription
    const result = await pool.query(
      `INSERT INTO subscriptions (user_id, store_id)
            VALUES ($1, $2)
            ON CONFLICT ON CONSTRAINT unique_user_store_subscription
            DO UPDATE SET status = 'active',
                          updated_at = CURRENT_TIMESTAMP
            RETURNING *`,
      [id, storeId],
    );

    await newsletterEmailQueue.add(
      "welcome-subscriber",
      {
        storeId,
        userId: id,
        recipientEmail: req.user.email,
        userName: req.user.name || "Subscriber",
        storeName: store.rows[0].name,
      },
      {
        jobId: `welcome-${storeId}-${id}`,
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000,
        },
        removeOnComplete: 1000,
        removeOnFail: false,
      },
    );
    // Clear stale cached subscription pages for this user
    try {
      await invalidateUserSubscriptionsCache(id);
    } catch (cacheErr) {
      console.error("Failed to invalidate subscriptions cache:", cacheErr);
    }

    return res.status(201).json({
      success: true,
      message: "Subscribed to store successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const unsubscribe = async (req, res) => {
  try {
    const id = req.user.id;
    const storeId = req.params.storeId;

    const store = await pool.query(
      `UPDATE subscriptions SET status = 'unsubscribed',
                                  updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $1 AND store_id = $2
        RETURNING *`,
      [id, storeId],
    );

    if (store.rowCount === 0) {
      return res.status(404).json({
        message: "Subscription not found",
      });
    }

    try {
      await invalidateUserSubscriptionsCache(id);
    } catch (cacheErr) {
      console.error("Failed to invalidate subscriptions cache:", cacheErr);
    }

    return res.status(200).json({
      success: true,
      message: "Unsubscribed successfully",
      data: store.rows[0],
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const listSubscriptions = async (req, res) => {
  const id = req.user.id;
  const { page, limit, offset } = getPagination(req);
  const cacheKey = getSubscriptionsCacheKey(id, page, limit);

  try {
    // 1. Check redis first
    const cachedPayload = await getCache(cacheKey);

    // 2. If redis has return the data
    if (cachedPayload !== null) {
      console.log("Redis hit");
      return res.status(200).json(cachedPayload);
    }

    const [{ rows }, { rows: countRows }] = await Promise.all([
      pool.query(
        `SELECT * FROM subscriptions 
        WHERE user_id = $1 AND status = 'active'
        ORDER BY created_at ASC, id ASC
        LIMIT $2 OFFSET $3`,
        [id, limit, offset],
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
        FROM subscriptions 
        WHERE user_id = $1 AND status = 'active'`,
        [id],
      ),
    ]);

    const totalItems = countRows[0].total;
    const totalPages = Math.ceil(totalItems / limit);

    const responseBody = {
      success: true,
      pagination: {
        currentPage: page,
        limit: limit,
        totalItems: totalItems,
        totalPages: totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      data: rows,
    };

    // 3. Store in redis and then return it
    await setCache(cacheKey, responseBody, SUBSCRIPTIONS_CACHE_TTL_SECONDS);

    console.log("Redis cache miss");
    return res.status(200).json(responseBody);
    // const result = await pool.query(
    //   `SELECT * FROM subscriptions WHERE user_id = $1`,
    //   [id],
    // );

    // if (result.rowCount === 0) {
    //   return res.status(404).json({
    //     message: "No subscriptions",
    //   });
    // }

    // return res.status(200).json({
    //   success: true,
    //   message: "Your subscribed store",
    //   data: result.rows[0],
    // });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};
