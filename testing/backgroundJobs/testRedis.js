import {
  client,
  connectRedis,
  closeRedis,
} from "../../src/config/redis.js";

const testRedis = async () => {
  try {
    await connectRedis();

    // 1. SET
    await client.set("test:message", "Hello from Node.js");

    // 2. GET
    const message = await client.get("test:message");
    console.log("GET:", message);

    // 3. SET with TTL
    await client.set("test:ttl", "Expires soon", {
      EX: 60,
    });

    // 4. TTL
    const ttl = await client.ttl("test:ttl");
    console.log("TTL:", ttl);

    // 5. INCR
    await client.set("test:counter", "0");

    await client.incr("test:counter");
    await client.incr("test:counter");

    const counter = await client.get("test:counter");
    console.log("COUNTER:", counter);

    // 6. DELETE
    await client.del([
      "test:message",
      "test:ttl",
      "test:counter",
    ]);

    console.log("Redis operations completed successfully!");

  } catch (error) {
    console.error("Redis test failed:", error);
  } finally {
    await closeRedis();
  }
};

testRedis();