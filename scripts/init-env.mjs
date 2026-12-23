import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const target = new URL("../.env", import.meta.url);
const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
const settings = (text) => [...text.matchAll(/^([A-Z][A-Z0-9_]*)=.*$/gm)];

if (existsSync(target)) {
  // Newer versions of BudLearn need more settings. Existing values are never touched.
  const current = readFileSync(target, "utf8");
  const present = new Set(settings(current).map(([, name]) => name));
  const missing = settings(example).filter(([, name]) => !present.has(name));
  if (missing.length === 0) {
    console.log(".env already has every setting; leaving it unchanged.");
  } else {
    appendFileSync(target, `${current.endsWith("\n") ? "" : "\n"}${missing.map(([line]) => line).join("\n")}\n`);
    console.log(`Added to .env: ${missing.map(([, name]) => name).join(", ")}`);
  }
} else {
  const secret = randomBytes(32).toString("base64url");
  writeFileSync(target, example.replace(/^BETTER_AUTH_SECRET=.*$/m, `BETTER_AUTH_SECRET=${secret}`));
  console.log("Created .env with a new secret.");
}
