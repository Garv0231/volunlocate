import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const srcDir = new URL("../src/", import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  let target = null;
  if (specifier.startsWith("@/")) {
    target = new URL(specifier.slice(2), srcDir);
  } else if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts")) {
    target = new URL(specifier, context.parentURL);
  }
  if (target && !/\.\w+$/.test(target.pathname)) {
    const withTs = fileURLToPath(target) + ".ts";
    if (existsSync(withTs)) return nextResolve(pathToFileURL(withTs).href, context);
  }
  return nextResolve(target ? target.href : specifier, context);
}
