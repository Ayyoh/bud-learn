import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const target = new URL("../.env", import.meta.url);
const example = new URL("../.env.example", import.meta.url);

if (existsSync(target)) {
  console.log(".env already exists; leaving it unchanged.");
} else {
  const secret = randomBytes(32).toString("base64url");
  const contents = readFileSync(example, "utf8").replace(
    /^BETTER_AUTH_SECRET=.*$/m,
    `BETTER_AUTH_SECRET=${secret}`,
  );
  writeFileSync(target, contents);
  console.log("Created .env with a new secret.");
}
