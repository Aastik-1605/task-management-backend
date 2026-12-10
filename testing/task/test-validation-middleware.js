import { createTaskSchema } from "../../src/validations/task.validation.js";
import { validateRequest } from "../../src/middlewares/validation.middleware.js";

const middleware = validateRequest(createTaskSchema);

const req = {
  body: {
    title: " Redis caching ",
    tags: [" Redis ", "Backend"],
  },
};

const res = {};

const next = () => {
  console.log("✅ next() called");
  console.log("Validated body:", req.body);
};
const invalidReq = {
  body: {
    title: "Redis caching",
    priority: "urgent",
  },
};

const invalidNext = () => {
  console.log("❌ next() should NOT have been called");
};

try {
  middleware(invalidReq, {}, invalidNext);
} catch (error) {
  console.log("\nValidation failure:");
  console.log("Status:", error.statusCode);
  console.log("Message:", error.message);
  console.log("Details:", error.details);
}

middleware(req, res, next);