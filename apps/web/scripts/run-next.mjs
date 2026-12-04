import { spawnSync } from "node:child_process";

const [major, minor] = process.versions.node.split(".").map(Number);
const needsNode22 = major === 23 && minor < 5;
const nextBin = "node_modules/next/dist/bin/next";
const nextArgs = process.argv.slice(2);

const command = needsNode22 ? "npx" : process.execPath;
const args = needsNode22 ? ["-y", "node@22", nextBin, ...nextArgs] : [nextBin, ...nextArgs];

const env = { ...process.env };
if (needsNode22) {
  env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ""} --max-old-space-size=8192`.trim();
}

const result = spawnSync(command, args, {
  stdio: "inherit",
  shell: process.platform === "win32",
  env,
});

process.exit(result.status ?? 1);
