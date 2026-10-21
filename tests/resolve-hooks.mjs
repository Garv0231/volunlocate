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
  if (target?.pathname.endsWith(".json")) {
    // The app imports JSON without import attributes (the bundler allows it); Node requires them.
    const resolved = await nextResolve(target.href, context);
    return { ...resolved, format: "json", importAttributes: { type: "json" } };
  }
  if (target && !/\.\w+$/.test(target.pathname)) {
    const withTs = fileURLToPath(target) + ".ts";
    if (existsSync(withTs)) return nextResolve(pathToFileURL(withTs).href, context);
  }
  return nextResolve(target ? target.href : specifier, context);
}
