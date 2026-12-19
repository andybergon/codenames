import { get } from "@vercel/blob";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { cloudModel } from "../server/cloud-provider.js";
import { readPack } from "../server/play-pack.js";

export async function stagePlayPack(env) {
  const modelId = cloudModel(env);
  const target = "server/assets/play.bin";
  await rm(target, { force: true });
  if (!modelId) return null;
  if (!env.DATABASE_URL || !/^[a-f0-9]{64}$/.test(env.TREATS_PACK_SHA256)) {
    throw Error("Missing admission database or Play pack digest");
  }
  let bytes;
  if (env.VERCEL || env.TREATS_PACK_BLOB) {
    if (!env.TREATS_PACK_BLOB || !env.BLOB_READ_WRITE_TOKEN) throw Error("Missing private Play pack");
    const result = await get(env.TREATS_PACK_BLOB, { access: "private", token: env.BLOB_READ_WRITE_TOKEN });
    if (result?.statusCode !== 200 || !result.stream) throw Error("Play pack unavailable");
    bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
  } else {
    bytes = await readFile(".cache/play-packs/" + env.TREATS_CLOUD_INFERENCE + ".bin");
  }
  readPack(bytes, modelId, env.TREATS_PACK_SHA256);
  await mkdir("server/assets", { recursive: true });
  await writeFile(target, bytes);
  return modelId;
}
