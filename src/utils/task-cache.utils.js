import { createHash } from "node:crypto";
import { client } from '../config/redis.js';
import logger from './logger.js';

const TASK_CACHE_VERSION_KEY = "tasks:cache:version";

const buildTaskListCacheKey = ({version, userId, role, query}) => {
   // Normalize query parameters into a predictable structure.
   const normalizedQuery = {
    page: query.page,
    limit: query.limit,
    status: query.status ?? null,
    priority: query.priority ?? null,
    search: query.search ?? null,
    sortBy: query.sortBy,
    order: query.order,
  };

  // Generate a deterministic hash of the query.
  const queryHash = createHash("sha256")
    .update(JSON.stringify(normalizedQuery))
    .digest("hex");

  return `tasks:list:v${version}:${role}:${userId}:${queryHash}`;
};

const getTaskCacheVersion = async () => {
  try {
    // Initialize version only if the key doesn't exist.
    await client.set( TASK_CACHE_VERSION_KEY, "1", {
      NX: true,
    });

    const version = await client.get(TASK_CACHE_VERSION_KEY);

    return Number(version);
  } catch (error) {
    logger.error(
      { err: error },
      "Failed to retrieve task cache version"
    );
    throw error;
  }
};

const invalidateTaskListCache = async () => {
  try {
    const version = await client.incr(TASK_CACHE_VERSION_KEY);

    logger.info(
      { version },
      "Task list cache invalidated successfully"
    );

    return version;
  } catch (error) {
    logger.error(
      { err: error }, 
      "Failed to invalidate task list cache"
    );
    throw error;
  }
};

export { buildTaskListCacheKey, getTaskCacheVersion, invalidateTaskListCache };