// main.ts — boost-x-daily-20261202-0600 entry program (Node 22, stdlib only).
//
// Job: read POSTS.json from the repository, check it names 1-4 public X posts
// from ONE account, and copy its exact bytes to the output directory.
//
// The bounty reads POSTS.json from the repository itself and scores the posts
// on X; nothing this program writes is scored. So the program's whole duty is
// to be a strict, deterministic pass-through: the same input bytes must come
// out unchanged, twice in a row, and anything malformed must fail loudly
// (exit 1, no output file) instead of passing a bad list on silently.
//
// Input:  $MAKEFUN_BOT_DIR/POSTS.json (default /bot)
// Output: $MAKEFUN_OUTPUT_DIR/POSTS.json (default /output)
//
// Accepted post addresses (per the kit's RULES.txt):
//   https://x.com/<handle>/status/<digits>
//   https://twitter.com/<handle>/status/<digits>
//   www. / mobile. prefixes of either host, and /i/web/status/<id> (handle
//   unknown there) are also read. A query string or fragment after the id is
//   read past. Every post whose handle is known must share one handle:
//   posts from two different X accounts fail the entry.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const POSTS_FILE = "POSTS.json";

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

// Split one post address into its X handle (null for /i/web/status/<id>)
// and its numeric id. Returns null when the address is not a post URL.
function parsePostUrl(raw: string): { handle: string | null; id: string } | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|mobile)\./, "");
  if (host !== "x.com" && host !== "twitter.com") return null;
  const parts = url.pathname.split("/").filter((p) => p.length > 0);
  // /<handle>/status/<digits>
  if (parts.length === 3 && parts[1] === "status" && /^\d+$/.test(parts[2])) {
    return { handle: parts[0], id: parts[2] };
  }
  // /i/web/status/<digits> — the handle is not in the address
  if (
    parts.length === 4 &&
    parts[0] === "i" &&
    parts[1] === "web" &&
    parts[2] === "status" &&
    /^\d+$/.test(parts[3])
  ) {
    return { handle: null, id: parts[3] };
  }
  return null;
}

function main(): void {
  const inputPath = join(BOT_DIR, POSTS_FILE);
  let raw: Buffer;
  try {
    raw = readFileSync(inputPath);
  } catch {
    fail(`cannot read ${inputPath} (set MAKEFUN_BOT_DIR to the repository dir)`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw!.toString("utf8"));
  } catch {
    fail("POSTS.json is not valid JSON");
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    fail('POSTS.json must be an object of the form {"posts": [...]}');
  }
  const posts = (data as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    fail('POSTS.json must carry a "posts" array');
  }
  if (posts.length < 1 || posts.length > 4) {
    fail(`POSTS.json names ${posts.length} posts (need 1-4)`);
  }

  const handles = new Set<string>();
  const seenIds = new Set<string>();
  for (const item of posts) {
    if (typeof item !== "string") {
      fail("every entry in POSTS.json posts must be a URL string");
    }
    const parsed = parsePostUrl(item);
    if (parsed === null) {
      fail(`not an X post URL: ${item}`);
    }
    if (parsed.handle !== null) handles.add(parsed.handle.toLowerCase());
    // A post named twice is read once by the house, so it is a warning,
    // not a refusal — but flag it, so a copy-paste slip is noticed.
    if (seenIds.has(parsed.id)) {
      console.error(`warning: post ${parsed.id} is listed twice`);
    }
    seenIds.add(parsed.id);
  }
  if (handles.size > 1) {
    fail(
      `posts are from more than one X account: ${[...handles].sort().join(", ")}`,
    );
  }

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, POSTS_FILE), raw!);
}

main();
