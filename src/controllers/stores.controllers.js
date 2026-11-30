import { matchedData } from "express-validator";
import pool from "../db/db.js";
import { getPagination } from "../utils/pagination.js";
import { getCache, setCache } from "../cache/cache.js";
import {
  getAllStoresCacheKey,
  getUserStoresCacheKey,
  getStoreBySlugCacheKey,
  invalidateAllStoresCache,
  invalidateUserStoresCache,
  invalidateStoreBySlugCache,
} from "../cache/storesCache.js";

const UPDATABLE_FIELDS = ["name", "category", "country", "slug", "description"];
const STORES_CACHE_TTL_SECONDS = 120; // 2 Minutes

export const createStore = async (req, res) => {
  try {
    const { name, category, country, slug, description } = matchedData(req, {
      locations: ["body"], // same as req.body
    });

    const ownerId = req.user.id;

    const result = await pool.query(
      `INSERT INTO stores
              (owner_id, name, category, country, slug, description)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
      [ownerId, name, category, country, slug, description],
    );

    try {
      // await invalidateUserStoresCache(ownerId);
      await invalidateAllStoresCache()
    } catch (cacheErr) {
      console.error("Failed to invalidate stores cache:", cacheErr);
    }
    return res.status(201).json({
      message: "Store created successfully",
      store: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Slug already taken",
      });
    }

    if (error.code === "22001") {
      return res.status(400).json({
        message: "One or more store fields exceed their allowed length",
      });
    }

    console.error(error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const getStores = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);
    const cacheKey = getAllStoresCacheKey(page, limit);
    const cachedPayload = await getCache(cacheKey);

    if (cachedPayload !== null) {
      console.log("Cache hit: /api/stores");
      return res.status(200).json(cachedPayload);
    }

    // fetch stores and calcute total number of products
    const [{ rows }, { rows: countRows }] = await Promise.all([
      pool.query(
        "SELECT * FROM stores ORDER BY created_at DESC LIMIT $1 OFFSET $2",
        [limit, offset],
      ),
      pool.query("SELECT COUNT(*)::int AS total FROM stores"),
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

    await setCache(cacheKey, responseBody, STORES_CACHE_TTL_SECONDS);

    console.log("Cache miss: /api/stores");
    return res.status(200).json(responseBody);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getStoresOwnedByUser = async (req, res) => {
  try {
    const id = req.user.id;
    const cacheKey = getUserStoresCacheKey(id);

    const cachedPayload = await getCache(cacheKey);

    if (cachedPayload !== null) {
      console.log("Cache hit for /api/stores/my-stores");
      return res.status(200).json(cachedPayload);
    }

    const stores = await pool.query(
      `SELECT * FROM stores WHERE owner_id = $1`,
      [id],
    );

    if (stores.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No store found for user ${req.user.name}`,
      });
    }

    const responseBody = {
      success: true,
      data: stores.rows,
    };

    console.log("Cache miss: /api/stores/my-stores");
    await setCache(cacheKey, responseBody, STORES_CACHE_TTL_SECONDS);
    res.status(200).json(responseBody);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getParticularStore = async (req, res) => {
  const slug = req.params.slug;

  const cacheKey = getStoreBySlugCacheKey(slug);

  const cachedPayload = await getCache(cacheKey);

  if (cachedPayload !== null) {
    console.log("Cache hit: /api/stores/:slug");
    return res.status(200).json(cachedPayload);
  }

  try {
    const store = await pool.query(
      `SELECT * FROM stores
      WHERE slug = $1`,
      [slug],
    );

    if (store.rows.length === 0) {
      return res.status(404).json({
        message: `No store exists with slug: ${slug}`,
      });
    }

    const responseBody = {
      success: true,
      data: store.rows[0],
    };

    await setCache(cacheKey, responseBody, STORES_CACHE_TTL_SECONDS);

    console.log("Cache miss: /api/stores/:slug");
    return res.status(200).json(responseBody);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const updateStore = async (req, res) => {
  const data = matchedData(req, {
    locations: ["body"],
  });

  const id = req.user.id;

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
      `UPDATE stores
    SET ${setClause}
    WHERE slug = $${fields.length + 1}
      AND owner_id = $${fields.length + 2}
    RETURNING *`,
      [...values, req.params.slug, id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Store not found",
      });
    }

    const updatedStore = result.rows[0];
    const oldSlug = req.params.slug;
    const newSlug = updatedStore.slug;

    try {
      const invalidations = [
        invalidateAllStoresCache(),
        invalidateUserStoresCache(id),
        invalidateStoreBySlugCache(oldSlug),
      ];

      if (newSlug && newSlug !== oldSlug) {
        invalidations.push(invalidateStoreBySlugCache(newSlug));
      }
      await Promise.all(invalidations);
    } catch (cacheErr) {
      console.error("Failed to invalidate stores cache:", cacheErr);
    }
    return res.status(200).json({
      message: "Store updated successfully",
      store: updatedStore,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Slug already taken",
      });
    }

    if (error.code === "22001") {
      return res.status(400).json({
        message: "One or more store fields exceed their allowed length",
      });
    }

    console.error(error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const deleteStore = async (req, res) => {
  const slug = req.params.slug;
  const id = req.user.id;

  try {
    const result = await pool.query(
      `DELETE FROM stores
      WHERE slug = $1 AND owner_id = $2
      RETURNING *`,
      [slug, id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Store not found",
      });
    }

    try {
      await Promise.all([
        invalidateAllStoresCache(),
        invalidateUserStoresCache(id),
        invalidateStoreBySlugCache(slug),
      ]);
      // await invalidateUserStoresCache(ownerId);
    } catch (cacheErr) {
      console.error("Failed to invalidate stores cache:", cacheErr);
    }

    return res.status(200).json({
      message: "Store deleted successfully",
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};
