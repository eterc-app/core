import fs from "node:fs";
import path from "node:path";

const { ensure_cms_schema } = await import("../src/modules/cms/cms-schema");
const { list_collections } = await import("../src/modules/cms/cms-store");
const { generate_collection_types } = await import(
  "../src/modules/cms/cms-typegen"
);

await ensure_cms_schema();
const collections = await list_collections({ include_hidden: true });
const output = generate_collection_types(collections);
const directory = path.join(process.cwd(), "src", "generated");
fs.mkdirSync(directory, { recursive: true });
const file = path.join(directory, "cms-types.ts");
fs.writeFileSync(file, output, "utf8");
console.log(`Generated ${collections.length} collection types in ${file}`);
