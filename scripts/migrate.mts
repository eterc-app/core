import { run_migrations } from "../src/engine/migrations";

const result = await run_migrations();
console.log(
  result.applied.length > 0
    ? `Applied migrations: ${result.applied.join(", ")}`
    : "No pending migrations."
);
