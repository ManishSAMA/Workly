// Scaffold a frontend feature folder from the template (Folder Structure §9.4).
// Usage: node scripts/new_feature.mjs <kebab-name>
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const name = process.argv[2];
if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) {
  console.error("usage: node scripts/new_feature.mjs <kebab-name>");
  process.exit(1);
}
const dir = path.resolve(import.meta.dirname, "..", "apps/web/src/features", name);
if (existsSync(dir)) {
  console.error(`${dir} already exists`);
  process.exit(1);
}
const camel = name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const files = {
  "index.ts": `/** Public exports of the ${name} feature. */\nexport {};\n`,
  "api.ts": `/** Backend calls for ${name}, via apiFetch (lib/api/client.ts). */\nexport {};\n`,
  "hooks.ts": `/** TanStack Query hooks for ${name}. */\nexport {};\n`,
  "query-keys.ts": `/** Query-key factory for ${name}. */\nexport const ${camel}Keys = { all: ["${name}"] as const };\n`,
  "schema.ts": `/** Zod schemas for ${name} forms. */\nexport {};\n`,
  "components/.gitkeep": "",
  "__tests__/.gitkeep": "",
};
for (const [rel, text] of Object.entries(files)) {
  const p = path.join(dir, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, text);
}
console.log(`created ${dir}`);
