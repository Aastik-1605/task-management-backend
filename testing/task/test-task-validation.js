import { createTaskSchema } from "../../src/validations/task.validation.js";

const testCases = [
  {
    name: "Valid title only",
    data: {
      title: "Redis caching",
    },
  },

  {
    name: "Invalid priority",
    data: {
      title: "Redis caching",
      priority: "urgent",
    },
  },

  {
    name: "Protected status field",
    data: {
      title: "Redis caching",
      status: "done",
    },
  },

  {
    name: "Empty tags",
    data: {
      title: "Redis caching",
      tags: [],
    },
  },

  {
    name: "Duplicate tags",
    data: {
      title: "Redis caching",
      tags: ["Redis", "redis"],
    },
  },

  {
    name: "Tags normalized",
    data: {
      title: "Redis caching",
      tags: [" Redis ", "Backend"],
    },
  },

  {
    name: "Unknown field",
    data: {
      title: "Redis caching",
      foo: "bar",
    },
  },
];

for (const testCase of testCases) {
  const result = createTaskSchema.safeParse(testCase.data);

  console.log(`\n${testCase.name}`);

  if (result.success) {
    console.log("✅ VALID");
    console.log("Parsed data:", result.data);
  } else {
    console.log("❌ INVALID");

    console.log(
      result.error.issues.map((issue) => ({
        path: issue.path,
        message: issue.message,
      }))
    );
  }
}