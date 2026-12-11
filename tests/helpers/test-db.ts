import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Creates an isolated SQLite database from the starter template.
 * Call before importing any CMS module that reads database configuration.
 */
export function create_test_database(label = "test"): {
  file: string;
  cleanup: () => void;
} {
  const file = path.join(os.tmpdir(), `eterc-${label}-${process.pid}-${Date.now()}.db`);
  fs.copyFileSync(path.join(process.cwd(), "prisma", "template.db"), file);
  process.env.ET_SQLITE_FILE = file;
  process.env.ET_DATABASE_PROVIDER = "sqlite";
  return {
    file,
    cleanup: () => {
      for (const suffix of ["", "-wal", "-shm"]) {
        try {
          fs.rmSync(`${file}${suffix}`, { force: true });
        } catch {
          /* ignore */
        }
      }
    },
  };
}
