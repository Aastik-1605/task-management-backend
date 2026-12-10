import mongoose from "mongoose";
import { Faker, en } from "@faker-js/faker";

import Task from "../../src/models/task.model.js";
import env from "../../src/config/env.js";

const benchmarkFaker = new Faker({
  locale: [en],
});

benchmarkFaker.seed(20261103);

// Benchmark configuration
const CONFIG = {
  TOTAL_TASKS: 50000,
  BATCH_SIZE: 1000,
  TOTAL_USERS: 100,
  COLLECTION_NAME: "tasks_benchmark",
};

// Generate benchmark user IDs
const benchmarkUserIds = Array.from(
  { length: CONFIG.TOTAL_USERS },
  () => new mongoose.Types.ObjectId()
);

// Controlled data distributions
const DISTRIBUTIONS = {
  status: [
    { value: "todo", weight: 35 },
    { value: "in-progress", weight: 25 },
    { value: "review", weight: 15 },
    { value: "done", weight: 25 },
  ],

  priority: [
    { value: "low", weight: 25 },
    { value: "medium", weight: 50 },
    { value: "high", weight: 25 },
  ],

  assignment: {
    assigned: 70,
    unassigned: 30,
  },
};

// Select a value based on its weight
const weightedRandom = (items) => {
  const totalWeight = items.reduce((total, item) => total + item.weight, 0);

  let random = benchmarkFaker.number.float({ min: 0, max: 1 }) * totalWeight;

  for (const item of items) {
    random -= item.weight;

    if (random < 0) {
      return item.value;
    }
  }

  return items[items.length - 1].value;
};

// Generate a date between two dates
const randomDate = (start, end) => {
  return benchmarkFaker.date.between({ from: start, to: end });
};

// Generate one realistic task
const generateTask = () => {
  const createdAt = randomDate(new Date("2026-06-01"), new Date("2026-11-03"));

  // updatedAt cannot be earlier than createdAt
  const updatedAt = randomDate(createdAt, new Date());

  const createdBy = benchmarkFaker.helpers.arrayElement(benchmarkUserIds);

  const isAssigned =
    benchmarkFaker.number.float({ min: 0, max: 1 }) * 100 <
    DISTRIBUTIONS.assignment.assigned;

  let assignedTo = null;

  if (isAssigned) {
    assignedTo = benchmarkFaker.helpers.arrayElement(
      benchmarkUserIds.filter((userId) => !userId.equals(createdBy))
    );
  }

  return {
    createdBy,
    assignedTo,

    title: benchmarkFaker.helpers.arrayElement([
      `Implement ${benchmarkFaker.hacker.noun()} ${benchmarkFaker.hacker.verb()}`,
      `Fix ${benchmarkFaker.hacker.adjective()} ${benchmarkFaker.hacker.noun()}`,
      `Review ${benchmarkFaker.company.buzzPhrase()}`,
      `Optimize ${benchmarkFaker.hacker.noun()} performance`,
      `Update ${benchmarkFaker.commerce.productName()}`,
    ]),

    description: benchmarkFaker.lorem.paragraphs({
      min: 1,
      max: 3,
    }),

    status: weightedRandom(DISTRIBUTIONS.status),

    priority: weightedRandom(DISTRIBUTIONS.priority),

    dueDate: randomDate(new Date("2026-09-01"), new Date("2027-02-28")),

    tags: benchmarkFaker.helpers.arrayElements(
      [
        "backend",
        "frontend",
        "database",
        "redis",
        "api",
        "authentication",
        "performance",
        "security",
        "testing",
        "deployment",
        "bug",
        "feature",
      ],
      { min: 1, max: 4 }
    ),

    createdAt,
    updatedAt,
  };
};

// Reuse the existing Task schema but target a separate collection
const TaskBenchmark =
  mongoose.models.TaskBenchmark ||
  mongoose.model("TaskBenchmark", Task.schema, CONFIG.COLLECTION_NAME);

const clearBenchmarkCollection = async () => {
  await TaskBenchmark.deleteMany({});
};

// Insert benchmark data
const generateBenchmarkData = async () => {
  let generationCompleted = false;
  let cleanupAllowed = false;

  const startTime = Date.now();

  try {
    // Connect to MongoDB
    await mongoose.connect(env.MONGO_URI);

    console.log("MongoDB connected successfully.");

    const databaseName = mongoose.connection.db.databaseName;

    if (databaseName !== "task-manager") {
      throw new Error(
        `Unexpected database: ${databaseName}. Expected task-manager.`
      );
    }

    // Prevent accidental duplicate generation
    const existingCount = await TaskBenchmark.countDocuments();

    if (existingCount > 0) {
      throw new Error(
        `Benchmark collection already contains ${existingCount} documents. Aborting to prevent duplicate data.`
      );
    }

    // Cleanup is permitted only after confirming the collection was empty.
    cleanupAllowed = true;

    console.log("Starting benchmark data generation...");

    let insertedCount = 0;

    // Generate and insert documents in batches
    for (let i = 0; i < CONFIG.TOTAL_TASKS; i += CONFIG.BATCH_SIZE) {
      const remaining = CONFIG.TOTAL_TASKS - i;

      const currentBatchSize = Math.min(CONFIG.BATCH_SIZE, remaining);

      const batch = Array.from({ length: currentBatchSize }, () =>
        generateTask()
      );

      await TaskBenchmark.insertMany(batch, {
        ordered: true,
      });

      insertedCount += batch.length;

      console.log(
        `Inserted ${insertedCount.toLocaleString()} / ${CONFIG.TOTAL_TASKS.toLocaleString()} tasks`
      );
    }

    const finalCount = await TaskBenchmark.countDocuments();

    if (finalCount !== CONFIG.TOTAL_TASKS) {
      throw new Error(
        `Expected ${CONFIG.TOTAL_TASKS} documents, but found ${finalCount}.`
      );
    }

    generationCompleted = true;

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log("\nBenchmark dataset generated successfully!");
    console.log(`Total documents: ${insertedCount}`);
    console.log(`Total time: ${totalTime} seconds`);
  } catch (error) {
    console.error("Benchmark generation failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (!generationCompleted && cleanupAllowed) {
      console.log("Generation incomplete. Cleaning benchmark collection...");

      try {
        await clearBenchmarkCollection();
        console.log("Incomplete benchmark collection cleaned.");
      } catch (cleanupError) {
        console.error(
          "Failed to clean benchmark collection:",
          cleanupError.message
        );
        process.exitCode = 1;
      }
    }

    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

generateBenchmarkData();
