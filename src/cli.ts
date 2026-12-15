import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { applyPlan, planInstall, type InstallPlan, type PlannedHook } from "./install.ts";

const USAGE = "usage: hookinstall <hooks-dir> [--target .git/hooks] [--force] [--dry-run] [--json]";

function formatLine(entry: PlannedHook): string {
  return [entry.action, entry.name, entry.digest].join("\t");
}

function render(plan: InstallPlan, asJson: boolean): string {
  if (asJson) return JSON.stringify(plan, null, 2);
  return plan.entries.map(formatLine).join("\n");
}

async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      target: { type: "string", default: ".git/hooks" },
      force: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      json: { type: "boolean", default: false },
    },
  });

  const hooksDir = positionals[0];
  if (!hooksDir) {
    console.error(USAGE);
    return 2;
  }

  const options = {
    hooksDir: resolve(hooksDir),
    targetDir: resolve(values.target ?? ".git/hooks"),
    force: values.force ?? false,
    dryRun: values["dry-run"] ?? false,
  };

  try {
    const plan = await planInstall(options);
    const output = render(plan, values.json ?? false);
    if (output.length > 0) console.log(output);
    if (!options.dryRun) await applyPlan(plan);
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

const code = await run(process.argv.slice(2));
process.exitCode = code;
