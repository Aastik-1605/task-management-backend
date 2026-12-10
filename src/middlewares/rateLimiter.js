import { client } from "../config/redis.js";
import { rateLimitScript } from "../utils/rateLimit.utils.js";
import logger from "../utils/logger.js";
import AppError from "../utils/AppError.js";

const rateLimiter = ({ windowSeconds, maxRequests, keyPrefix, failureMode = "open", }) => {
 
  if (!["open", "closed"].includes(failureMode)) {
    throw new Error(`Invalid rate limiter failure mode: ${failureMode}`);
  }

  if (!Number.isSafeInteger(windowSeconds) || windowSeconds <= 0) {
    throw new Error("windowSeconds must be a positive integer.");
  }
  
  if (!Number.isSafeInteger(maxRequests) || maxRequests <= 0) {
    throw new Error("maxRequests must be a positive integer.");
  }
  
  if (typeof keyPrefix !== "string" || keyPrefix.trim().length === 0) {
    throw new Error("keyPrefix must be a non-empty string.");
  }

  return async (req, res, next) => {
    const ip = req.ip;
    const key = `rate_limit:${keyPrefix}:${ip}`;

    try {
      const requests = await client.eval(rateLimitScript, {
        keys: [key],
        arguments: [String(windowSeconds)],
      });

      // Check the limit before retrieving TTL.
      if (requests > maxRequests) {
        logger.warn(
          {
            ip,
            requests,
            maxRequests,
            keyPrefix,
          },
          "Rate limit exceeded"
        );

        try {
          const ttl = await client.ttl(key);

          if (ttl >= 0) {
            res.set("Retry-After", ttl);
          }
        } catch (error) {
          logger.warn(
            { err: error, ip, keyPrefix },
            "Unable to retrieve rate-limit TTL"
          );
        }

        return next(new AppError("Too many requests. Try again later.", 429));
      }

      const remaining = Math.max(0, maxRequests - requests);
      try {
        const ttl = await client.ttl(key);

        res.set({
          "RateLimit-Limit": maxRequests,
          "RateLimit-Remaining": remaining,
          "RateLimit-Reset": Math.max(0, ttl),
        });
      } catch (error) {
        logger.warn(
          { err: error, ip, keyPrefix },
          "Unable to retrieve rate-limit headers"
        );
      }

      return next();
    } catch (error) {
      logger.error(
        { err: error, ip, keyPrefix, failureMode },
        "Rate limiter failed."
      );
    
      if (failureMode === "closed") {
        return next(
          new AppError(
            "Authentication service temporarily unavailable. Please try again later.",
            503
          )
        );
      }
      
      // Fail-open when the primary Redis operation fails.
      return next();
    }
  };
};

export default rateLimiter;
