import { matchedData } from "express-validator";
import pool from "../db/db.js";
import { getPagination } from "../utils/pagination.js";
import { getCache, setCache } from "../cache/cache.js";
import {
  getPublicNewslettersCacheKey,
  getManagedNewslettersCacheKey,
  getNewsletterByIdCacheKey,
  invalidateDraftNewsletterCache,
  invalidatePublishedNewsletterCache,
} from "../cache/newsletterCache.js";

import { newsletterEmailQueue } from "../queues/newsletter.queue.js";

const UPDATABLE_FIELDS = ["subject", "body", "target_country"];
const NEWSLETTERS_CACHE_TTL_SECONDS = 120; // 2 Minutes

export const createStoreNewsletter = async (req, res) => {
  try {
    const { subject, body, target_country } = matchedData(req, {
      locations: ["body"],
    });
    const id = req.user.id;
    const storeId = req.params.storeId;

    const result = await pool.query(
      `INSERT INTO newsletters (store_id, subject, body, target_country, status)
            SELECT id, $2, $3, $4, 'draft'
            FROM stores
            WHERE id = $1 AND owner_id = $5
            RETURNING *`,
      [storeId, subject, body, target_country ?? null, id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Store not found",
      });
    }

    try {
      await invalidateDraftNewsletterCache(storeId);
    } catch (cacheErr) {
      console.error("Failed to invalidate draft newsletter cache:", cacheErr);
    }
    return res.status(201).json({
      success: true,
      message: "Newsletter draft created",
      newsletter: result.rows[0],
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const publishNewsletter = async (req, res) => {
  const owner_id = req.user.id;
  const newsletterId = req.params.newsletterId;

  try {
    const newsletter = await pool.query(
      `UPDATE newsletters AS n
        SET status = 'published', published_at = CURRENT_TIMESTAMP
        FROM stores AS s
        WHERE n.store_id = s.id
        AND n.id = $1
        AND s.owner_id = $2
        AND n.status = 'draft'
        RETURNING n.*`,
      [newsletterId, owner_id],
    );

    if (newsletter.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Newsletter not found or you don't have permission to publish it",
      });
    }

    const publishedNewsletter = newsletter.rows[0];
    const storeId = publishedNewsletter.store_id;
    try {
      await invalidatePublishedNewsletterCache(storeId, newsletterId);
    } catch (cacheErr) {
      console.error(
        "Failed to invalidate published newsletter cache:",
        cacheErr,
      );
    }

    await newsletterEmailQueue.add(
      "dispatch-newsletter",
      {
        newsletterId,
        storeId,
        target_country: publishedNewsletter.target_country ?? null,
      },
      {
        jobId: `dispatch-nl-${newsletterId}`,
      },
    );

    return res.status(200).json({
      success: true,
      message: "Newsletter published and email jobs queued",
      data: publishedNewsletter,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getStoreNewsletters = async (req, res) => {
  const storeId = req.params.storeId;

  const { page, limit, offset } = getPagination(req);
  const cacheKey = getPublicNewslettersCacheKey(storeId, page, limit);

  const cachedPayload = await getCache(cacheKey);

  if (cachedPayload !== null) {
    console.log("Cache hit: /api/newsletters/stores/:newsletterId");
    return res.status(200).json(cachedPayload);
  }

  // const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  // const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);

  // Calculate Offset
  // const offset = (page - 1) * limit;

  try {
    const [{ rows }, { rows: countRows }] = await Promise.all([
      pool.query(
        `SELECT id, subject, published_at FROM newsletters 
        WHERE store_id = $1 AND status = 'published'
        ORDER BY published_at DESC, id DESC
        LIMIT $2 OFFSET $3`,
        [storeId, limit, offset],
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
        FROM newsletters WHERE store_id = $1 AND status = 'published'`,
        [storeId],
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

    await setCache(cacheKey, responseBody, NEWSLETTERS_CACHE_TTL_SECONDS);

    console.log("Cache miss");
    return res.status(200).json(responseBody);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getManagedStoreNewsletters = async (req, res) => {
  const { storeId } = req.params;
  const ownerId = req.user.id;
  const status = req.query.status ?? null; // null = no status filter

  const { page, limit, offset } = getPagination(req);
  const cacheKey = getManagedNewslettersCacheKey(
    storeId,
    ownerId,
    status,
    page,
    limit,
  );

  const cachedPayload = await getCache(cacheKey);

  if (cachedPayload !== null) {
    console.log("Cache hit: /api/stores/:storeId/newsletters/manage");
    return res.status(200).json(cachedPayload);
  }

  try {
    const storeCheck = await pool.query(
      "SELECT 1 FROM stores WHERE id = $1 AND owner_id = $2",
      [storeId, ownerId],
    );

    if (storeCheck.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Store not found",
      });
    }
    const [{ rows }, { rows: countRows }] = await Promise.all([
      pool.query(
        `SELECT n.id, n.subject, n.status, n.target_country,
                    n.created_at, n.published_at
            FROM newsletters AS n
            JOIN stores AS s ON s.id = n.store_id
            WHERE n.store_id = $1
                AND s.owner_id = $2
                AND ($3::text IS NULL OR n.status = $3)
            ORDER BY n.created_at DESC, n.id DESC
            LIMIT $4 OFFSET $5 `,
        [storeId, ownerId, status, limit, offset],
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
            FROM newsletters AS n
            JOIN stores AS s ON s.id = n.store_id
            WHERE n.store_id = $1
              AND s.owner_id = $2
              AND ($3::text IS NULL OR n.status = $3)`,
        [storeId, ownerId, status],
      ),
    ]);
    const totalItems = countRows[0].total;
    const totalPages = Math.ceil(totalItems / limit);

    const responseBody = {
      success: true,
      pagination: {
        currentPage: page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      data: rows,
    };

    await setCache(cacheKey, responseBody, NEWSLETTERS_CACHE_TTL_SECONDS);

    console.log("cache miss");
    return res.status(200).json(responseBody);
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getStoreNewsletterById = async (req, res) => {
  const storeId = req.params.storeId;
  const newsletterId = req.params.newsletterId;
  const cacheKey = getNewsletterByIdCacheKey(storeId, newsletterId);

  const cachedPayload = await getCache(cacheKey);

  if (cachedPayload !== null) {
    console.log("Cache hit");
    return res.status(200).json(cachedPayload);
  }

  try {
    const result = await pool.query(
      `SELECT * FROM newsletters 
            WHERE id = $1 AND store_id = $2 AND status = 'published'`,
      [newsletterId, storeId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "No newsletter found",
      });
    }

    const newsletter = result.rows[0];
    const responseBody = {
      success: true,
      message: "Newsletter found",
      data: newsletter,
    };

    await setCache(cacheKey, responseBody, NEWSLETTERS_CACHE_TTL_SECONDS);

    console.log("Cache miss");
    return res.status(200).json(responseBody);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const updateNewsletter = async (req, res) => {
  const data = matchedData(req, {
    locations: ["body"],
  });

  const user_id = req.user.id;
  const newsletterId = req.params.newsletterId;
  const fields = Object.keys(data).filter((key) =>
    UPDATABLE_FIELDS.includes(key),
  );

  if (fields.length === 0) {
    return res.status(400).json({
      message: "No fields provided to update",
    });
  }

  const setClause = fields.map((field, i) => `${field} = $${i + 1}`).join(", ");
  const values = fields.map((field) => data[field]);

  try {
    const result = await pool.query(
      `UPDATE newsletters AS n 
          SET ${setClause}, updated_at = CURRENT_TIMESTAMP
        FROM stores AS s
        WHERE n.store_id = s.id
         AND n.id = $${fields.length + 1}
         AND s.owner_id = $${fields.length + 2}
         AND n.status = 'draft'
        RETURNING n.*`,
      [...values, newsletterId, user_id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Draft newsletter not found",
      });
    }

    const updatedNewsletter = result.rows[0];
    const storeId = updatedNewsletter.store_id;
    try {
      await invalidateDraftNewsletterCache(storeId, newsletterId);
    } catch (cacheErr) {
      console.error("Failed to invalidate draft newsletter cache:", cacheErr);
    }
    return res.status(200).json({
      success: true,
      newsletter: updatedNewsletter,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const deleteNewsletter = async (req, res) => {
  const user_id = req.user.id;
  const newsletterId = req.params.newsletterId;

  try {
    const result = await pool.query(
      `DELETE FROM newsletters
        WHERE id = $1
        AND status = 'draft'
        AND store_id IN (SELECT id FROM stores WHERE owner_id = $2)
        RETURNING *`,
      [newsletterId, user_id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Draft newsletter not found",
      });
    }

    const deletedNewsletter = result.rows[0];
    const storeId = deletedNewsletter.store_id;

    try {
      await invalidateDraftNewsletterCache(storeId, newsletterId);
    } catch (cacheErr) {
      console.error("Failed to invalidate draft newsletter cache:", cacheErr);
    }
    return res.status(204).send();
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
