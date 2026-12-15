import { createHash } from "node:crypto";
import { chmod, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface HookSource {
  name: string;
  path: string;
  content: string;
  digest: string;
}

export interface PlannedHook extends HookSource {
  action: "install" | "overwrite" | "skip";
  target: string;
}

export interface InstallPlan {
  hooksDir: string;
  targetDir: string;
  entries: PlannedHook[];
}

export interface InstallOptions {
  hooksDir: string;
  targetDir: string;
  force?: boolean;
  dryRun?: boolean;
}

const HOOK_NAME = /^[a-z][a-z0-9-]*$/;

export function digest(content: string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 12);
}

export async function readHookSources(hooksDir: string): Promise<HookSource[]> {
  const names = await readdir(hooksDir);
  const sources: HookSource[] = [];
  for (const name of names.sort()) {
    if (name.startsWith(".") || !HOOK_NAME.test(name)) continue;
    const path = join(hooksDir, name);
    const content = await readFile(path, "utf8");
    if (content.trim().length === 0) continue;
    sources.push({ name, path, content, digest: digest(content) });
  }
  return sources;
}

async function existingDigest(target: string): Promise<string | null> {
  try {
    return digest(await readFile(target, "utf8"));
  } catch {
    return null;
  }
}

export async function planInstall(options: InstallOptions): Promise<InstallPlan> {
  const { hooksDir, targetDir, force = false } = options;
  const sources = await readHookSources(hooksDir);
  const entries: PlannedHook[] = [];
  for (const source of sources) {
    const target = join(targetDir, source.name);
    const current = await existingDigest(target);
    let action: PlannedHook["action"] = "install";
    if (current === source.digest) {
      action = "skip";
    } else if (current !== null) {
      action = force ? "overwrite" : "skip";
    }
    entries.push({ ...source, action, target });
  }
  return { hooksDir, targetDir, entries };
}

export async function applyPlan(plan: InstallPlan, dryRun = false): Promise<PlannedHook[]> {
  const pending = plan.entries.filter((entry) => entry.action !== "skip");
  if (dryRun) return pending;
  await mkdir(plan.targetDir, { recursive: true });
  const applied: PlannedHook[] = [];
  for (const entry of pending) {
    await writeFile(entry.target, entry.content, "utf8");
    await chmod(entry.target, 0o755);
    applied.push(entry);
  }
  return applied;
}

export async function installHooks(options: InstallOptions): Promise<PlannedHook[]> {
  const plan = await planInstall(options);
  return applyPlan(plan, options.dryRun ?? false);
}
