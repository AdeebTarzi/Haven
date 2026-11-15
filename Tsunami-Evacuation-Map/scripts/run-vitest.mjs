/**
 * Runs vitest from the canonical (correctly cased) project path.
 *
 * Why: on Windows, terminals such as VS Code's often start in "c:\..." while Node resolves modules as
 * "C:\...". Vitest then loads two copies of itself and every suite fails with "failed to find the
 * current suite". realpathSync.native returns the real drive-letter casing, which avoids the split.
 */
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";

const projectRoot = realpathSync.native(process.cwd());
const result = spawnSync("npx", ["vitest", ...process.argv.slice(2)], {
  cwd: projectRoot,
  stdio: "inherit",
  shell: true,
});
process.exit(result.status ?? 1);
