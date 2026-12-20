import { get } from "@vercel/blob";
import { chmod, copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { loadPartnerEngine } from "../server/partner-engine.js";
import { PARTNER_ROOT } from "../server/partner-inference.js";

// Keep the function separate from the direct inference pack. Only these
// eight files may be staged, never raw human records or study directories.
const files = [
  "owner/manifest.json",
  "owner/bge.f32",
  "owner/gemini.f32",
  "owner/gemma.f32",
  "owner/mini.f32",
  "mobile/norms/decision.json",
  "mobile/norms/decision.bin",
  "mobile/norms/lookup.json",
];
export async function stagePartnerPack(env, provider, fetchBlob = get) {
  const base = ".cache/strategy-study";
  const target = (file) => join(PARTNER_ROOT, base, file);
  const clean = () => Promise.all(files.map((file) => rm(target(file), { force: true })));
  await clean();
  if (env.TREATS_HUMAN_PLAY !== "1") return false;
  if (!provider) throw Error("Partner Play needs a configured Play provider");
  const prefix = env.TREATS_PARTNER_BLOB_PREFIX?.replace(/\/+$/, "");
  const token = env.BLOB_READ_WRITE_TOKEN;
  if ((env.VERCEL || env.TREATS_PARTNER_BLOB_PREFIX) && (!prefix || !token))
    throw Error("Missing private partner pack");
  if (prefix && !prefix.split("/").every((part) => /^[\w-][\w.-]*$/.test(part)))
    throw Error("Invalid private Blob pathname");
  try {
    const directories = new Set([PARTNER_ROOT]);
    for (const file of files) {
      for (let dir = dirname(join(base, file)); dir !== "."; dir = dirname(dir)) {
        directories.add(join(PARTNER_ROOT, dir));
      }
    }
    for (const dir of directories) {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      // Reusing a local build directory must work even under a strict umask.
      await chmod(dir, env.VERCEL ? 0o755 : 0o700);
    }
    for (const file of files) {
      if (prefix) {
        const response = await fetchBlob(prefix + "/" + file, { access: "private", token });
        if (response?.statusCode !== 200 || !response.stream) throw Error("Partner file unavailable");
        await writeFile(target(file), response.stream, { mode: 0o600 });
      } else {
        await copyFile(join(base, file), target(file));
      }
      // The packaged function may run as a different user from the build.
      // Only change staged copies, never the originals in the study cache.
      await chmod(target(file), 0o644);
    }
    await loadPartnerEngine(PARTNER_ROOT);
    return true;
  } catch (error) {
    await clean();
    throw error;
  }
}
