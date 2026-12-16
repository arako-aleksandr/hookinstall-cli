import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { applyPlan, digest, installHooks, planInstall, readHookSources } from "../src/install.ts";

async function workspace(): Promise<string> {
  return mkdtemp(join(tmpdir(), "hookinstall-"));
}

async function seedHooks(dir: string, files: Record<string, string>): Promise<void> {
  await mkdir(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(dir, name), content, "utf8");
  }
}

test("readHookSources keeps only hook shaped files", async () => {
  const root = await workspace();
  const hooksDir = join(root, "hooks");
  await seedHooks(hooksDir, {
    "pre-commit": "#!/bin/sh\ntrue\n",
    "Pre-Push": "#!/bin/sh\ntrue\n",
    ".keep": "x",
    "pre-push": "   \n",
  });
  const sources = await readHookSources(hooksDir);
  assert.deepEqual(sources.map((source) => source.name), ["pre-commit"]);
});

test("digest is short and stable", () => {
  assert.equal(digest("abc").length, 12);
  assert.equal(digest("abc"), digest("abc"));
  assert.notEqual(digest("abc"), digest("abd"));
});

test("planInstall marks fresh hooks as install", async () => {
  const root = await workspace();
  const hooksDir = join(root, "hooks");
  await seedHooks(hooksDir, { "pre-commit": "#!/bin/sh\ntrue\n" });
  const plan = await planInstall({ hooksDir, targetDir: join(root, "target") });
  assert.equal(plan.entries.length, 1);
  assert.equal(plan.entries[0].action, "install");
});

test("planInstall skips identical hooks", async () => {
  const root = await workspace();
  const hooksDir = join(root, "hooks");
  const targetDir = join(root, "target");
  await seedHooks(hooksDir, { "pre-commit": "#!/bin/sh\ntrue\n" });
  await seedHooks(targetDir, { "pre-commit": "#!/bin/sh\ntrue\n" });
  const plan = await planInstall({ hooksDir, targetDir });
  assert.equal(plan.entries[0].action, "skip");
});

test("planInstall keeps a changed hook unless force is set", async () => {
  const root = await workspace();
  const hooksDir = join(root, "hooks");
  const targetDir = join(root, "target");
  await seedHooks(hooksDir, { "pre-commit": "#!/bin/sh\necho new\n" });
  await seedHooks(targetDir, { "pre-commit": "#!/bin/sh\necho old\n" });
  const plan = await planInstall({ hooksDir, targetDir });
  assert.equal(plan.entries[0].action, "skip");
  const forced = await planInstall({ hooksDir, targetDir, force: true });
  assert.equal(forced.entries[0].action, "overwrite");
});

test("applyPlan writes content and sets the mode", async () => {
  const root = await workspace();
  const hooksDir = join(root, "hooks");
  const targetDir = join(root, "target");
  await seedHooks(hooksDir, { "pre-commit": "#!/bin/sh\ntrue\n" });
  const plan = await planInstall({ hooksDir, targetDir });
  const applied = await applyPlan(plan);
  assert.equal(applied.length, 1);
  const written = await readFile(join(targetDir, "pre-commit"), "utf8");
  assert.equal(written, "#!/bin/sh\ntrue\n");
  const info = await stat(join(targetDir, "pre-commit"));
  assert.equal(info.mode & 0o777, 0o755);
});

test("installHooks honours dry run", async () => {
  const root = await workspace();
  const hooksDir = join(root, "hooks");
  const targetDir = join(root, "target");
  await seedHooks(hooksDir, { "pre-commit": "#!/bin/sh\ntrue\n" });
  const applied = await installHooks({ hooksDir, targetDir, dryRun: true });
  assert.equal(applied.length, 1);
  await assert.rejects(() => readFile(join(targetDir, "pre-commit"), "utf8"));
});
