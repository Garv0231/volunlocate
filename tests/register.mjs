// Lets Node's built-in test runner load the app's TypeScript modules:
// resolves the "@/..." path alias and extensionless imports to .ts files.
import { register } from "node:module";

register("./resolve-hooks.mjs", import.meta.url);
