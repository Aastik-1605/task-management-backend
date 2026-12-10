import "dotenv/config";
import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import { performance } from "node:perf_hooks";

const DATABASE_NAME = "task-manager";
const SOURCE_COLLECTION = "tasks_benchmark";
const TEMP_PREFIX = "tasks_write_bench";

const EXPECTED_SOURCE_COUNT = 50000;
const ROUNDS = Number(process.env.BENCHMARK_ROUNDS || 3);
const BATCH_SIZE = Number(process.env.BENCHMARK_BATCH_SIZE || 5000);
const COPY_BATCH_SIZE = 1000;

function buildInsertDocuments(template, count) {
  const now = new Date();

  return Array.from({ length: count }, (_, index) => ({
    ...template,
    _id: new ObjectId(),
    title: `Write benchmark task ${index + 1}`,
    description: "Synthetic benchmark document.",
    status: "todo",
    priority: ["low", "medium", "high"][index % 3],
    assignedTo:
      index % 4 === 0
        ? null
        : new ObjectId("6a8fc8c264d0d80e34266d9f"),
    dueDate: new Date(
      now.getTime() + (index % 90) * 86400000
    ),
    tags: ["benchmark", "write-test"],
    createdAt: now,
    updatedAt: now,
  }));
}

async function copySourceDocuments(source, target) {
  let batch = [];

  for await (const document of source.find({}).batchSize(COPY_BATCH_SIZE)) {
    batch.push(document);

    if (batch.length === COPY_BATCH_SIZE) {
      await target.insertMany(batch, { ordered: false });
      batch = [];
    }
  }

  if (batch.length > 0) {
    await target.insertMany(batch, { ordered: false });
  }
}

async function createBenchmarkPair(db, suffix, sourceIndexes) {
  const baselineName = `${TEMP_PREFIX}_${suffix}_noidx`;
  const indexedName = `${TEMP_PREFIX}_${suffix}_withidx`;

  for (const name of [baselineName, indexedName]) {
    await db.collection(name).drop().catch((error) => {
      if (error.codeName !== "NamespaceNotFound") {
        throw error;
      }
    });
  }

  const source = db.collection(SOURCE_COLLECTION);
  const baseline = db.collection(baselineName);
  const indexed = db.collection(indexedName);

  await copySourceDocuments(source, baseline);
  await copySourceDocuments(source, indexed);

  const applicationIndexes = sourceIndexes
    .filter((index) => index.name !== "_id_")
    .map((index) => ({
      key: index.key,
      name: index.name,
    }));

  if (applicationIndexes.length !== 6) {
    throw new Error(
      `Expected 6 application indexes, found ${applicationIndexes.length}`
    );
  }

  // Index creation is outside the timed workload.
  await indexed.createIndexes(applicationIndexes);

  const baselineCount = await baseline.countDocuments();
  const indexedCount = await indexed.countDocuments();

  if (
    baselineCount !== EXPECTED_SOURCE_COUNT ||
    indexedCount !== EXPECTED_SOURCE_COUNT
  ) {
    throw new Error("Benchmark dataset count mismatch.");
  }

  return { baseline, indexed };
}

const workloads = [
  {
    key: "insert",
    label: "Insert 5000 documents",

    run: async (collection, context) => {
      const docs = buildInsertDocuments(
        context.template,
        BATCH_SIZE
      );

      const start = performance.now();

      const result = await collection.insertMany(docs, {
        ordered: false,
      });

      return {
        elapsedMs: performance.now() - start,
        affected: result.insertedCount,
      };
    },
  },

  {
    key: "update_indexed",
    label: "Update indexed fields",

    run: async (collection) => {
      const start = performance.now();

      const result = await collection.updateMany(
        {},
        [
          {
            $set: {
              status: {
                $switch: {
                  branches: [
                    {
                      case: { $eq: ["$status", "todo"] },
                      then: "in-progress",
                    },
                    {
                      case: { $eq: ["$status", "in-progress"] },
                      then: "review",
                    },
                    {
                      case: { $eq: ["$status", "review"] },
                      then: "done",
                    },
                    {
                      case: { $eq: ["$status", "done"] },
                      then: "todo",
                    },
                  ],
                  default: "todo",
                },
              },

              assignedTo: {
                $cond: [
                  { $eq: ["$assignedTo", null] },
                  new ObjectId("6a8fc8c264d0d80e34266d9f"),
                  null,
                ],
              },

              dueDate: {
                $cond: [
                  { $eq: ["$dueDate", null] },
                  new Date("2027-03-15T00:00:00.000Z"),
                  {
                    $dateAdd: {
                      startDate: "$dueDate",
                      unit: "day",
                      amount: 1,
                    },
                  },
                ],
              },

              updatedAt: "$$NOW",
            },
          },
        ]
      );

      return {
        elapsedMs: performance.now() - start,
        affected: result.modifiedCount,
      };
    },
  },

  {
    key: "update_nonindexed",
    label: "Update non-indexed fields",

    run: async (collection) => {
      const start = performance.now();

      const result = await collection.updateMany(
        {},
        {
          $set: {
            title: "Benchmark updated title",
            description: "Benchmark updated description.",
          },
        }
      );

      return {
        elapsedMs: performance.now() - start,
        affected: result.modifiedCount,
      };
    },
  },

  {
    key: "delete",
    label: "Delete 5000 documents",

    run: async (collection) => {
      const ids = await collection
        .find({}, { projection: { _id: 1 } })
        .sort({ _id: 1 })
        .limit(BATCH_SIZE)
        .map((doc) => doc._id)
        .toArray();

      const start = performance.now();

      const result = await collection.deleteMany({
        _id: { $in: ids },
      });

      return {
        elapsedMs: performance.now() - start,
        affected: result.deletedCount,
      };
    },
  },
];

function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);

  const median = sorted[Math.floor(sorted.length / 2)];

  const average =
    samples.reduce((sum, value) => sum + value, 0) /
    samples.length;

  return {
    samplesMs: samples.map((value) =>
      Number(value.toFixed(2))
    ),
    medianMs: Number(median.toFixed(2)),
    averageMs: Number(average.toFixed(2)),
  };
}

async function main() {
  const uri =
    process.env.MONGODB_URI ||
    process.env.MONGO_URI;

  if (!uri) {
    throw new Error("MONGODB_URI or MONGO_URI is missing.");
  }

  if (!Number.isInteger(ROUNDS) || ROUNDS < 3) {
    throw new Error("BENCHMARK_ROUNDS must be at least 3.");
  }

  if (!Number.isInteger(BATCH_SIZE) || BATCH_SIZE < 1) {
    throw new Error("Invalid benchmark batch size.");
  }

  await mongoose.connect(uri, {
    dbName: DATABASE_NAME,
  });

  const db = mongoose.connection.db;

  try {
    if (db.databaseName !== DATABASE_NAME) {
      throw new Error("Connected to unexpected database.");
    }

    const source = db.collection(SOURCE_COLLECTION);

    const sourceCount = await source.countDocuments();

    if (sourceCount !== EXPECTED_SOURCE_COUNT) {
      throw new Error(
        `Expected 50000 documents, found ${sourceCount}.`
      );
    }

    const sourceIndexes =
      await source.listIndexes().toArray();

    const template = await source.findOne({});

    if (!template) {
      throw new Error("Source collection is empty.");
    }

    const results = [];

    console.log("Starting index write-overhead benchmark");
    console.log(`Database: ${DATABASE_NAME}`);
    console.log(`Source documents: ${sourceCount}`);
    console.log(`Rounds: ${ROUNDS}`);
    console.log(`Batch size: ${BATCH_SIZE}`);

    for (const workload of workloads) {
      const baselineSamples = [];
      const indexedSamples = [];

      for (let round = 1; round <= ROUNDS; round++) {
        const suffix = `${workload.key}_r${round}`;

        const { baseline, indexed } =
          await createBenchmarkPair(
            db,
            suffix,
            sourceIndexes
          );

        const context = { template };

        // Alternate execution order.
        const baselineFirst = round % 2 === 1;

        const first = baselineFirst ? baseline : indexed;
        const second = baselineFirst ? indexed : baseline;

        const firstResult = await workload.run(first, context);
        const secondResult = await workload.run(second, context);

        const baselineResult = baselineFirst
          ? firstResult
          : secondResult;

        const indexedResult = baselineFirst
          ? secondResult
          : firstResult;

        baselineSamples.push(baselineResult.elapsedMs);
        indexedSamples.push(indexedResult.elapsedMs);

        console.log(
          `${workload.label} | Round ${round}: ` +
          `No-index ${baselineResult.elapsedMs.toFixed(2)} ms | ` +
          `Indexed ${indexedResult.elapsedMs.toFixed(2)} ms`
        );

        // Delete only temporary benchmark collections.
        await baseline.drop();
        await indexed.drop();
      }

      const baselineSummary = summarize(baselineSamples);
      const indexedSummary = summarize(indexedSamples);

      const overhead =
        (
          (indexedSummary.medianMs -
            baselineSummary.medianMs) /
          baselineSummary.medianMs
        ) * 100;

      results.push({
        workload: workload.label,
        baseline: baselineSummary,
        indexed: indexedSummary,
        overheadPercent: Number(overhead.toFixed(2)),
      });
    }

    console.log("\n========== BENCHMARK RESULTS ==========\n");

    console.table(
      results.map((result) => ({
        workload: result.workload,
        baselineMedianMs: result.baseline.medianMs,
        indexedMedianMs: result.indexed.medianMs,
        overheadPercent: result.overheadPercent,
      }))
    );

    console.log("\nComplete JSON report:\n");
    console.log(
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          database: DATABASE_NAME,
          sourceCollection: SOURCE_COLLECTION,
          sourceDocuments: sourceCount,
          rounds: ROUNDS,
          batchSize: BATCH_SIZE,
          results,
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error("Benchmark failed:", error);
  process.exitCode = 1;
});