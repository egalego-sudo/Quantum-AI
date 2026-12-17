import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const backendDir = dirname(fileURLToPath(import.meta.url));

export async function reservePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

// Starts `node server.js` with the given environment and waits for /health.
// Captured stdout/stderr are returned so tests can prove secrets stay out of logs.
export async function startBackend(t, extraEnv = {}) {
  let lastFailure = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const port = await reservePort();
    const child = spawn(process.execPath, ["server.js"], {
      cwd: backendDir,
      env: { PORT: String(port), ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    const base = "http://127.0.0.1:" + port;
    for (let poll = 0; poll < 80; poll++) {
      // Do not accept another concurrently-starting test server's health response
      // during the small window between reserving and binding this port.
      if (stdout.includes(`QUANTUM AI backend listening on port ${port};`)) {
        try {
          const response = await fetch(base + "/health");
          if (response.ok && child.exitCode === null) {
            t.after(() => { if (child.exitCode === null) child.kill("SIGTERM"); });
            return { base, child, logs: () => stdout + stderr };
          }
        } catch {}
      }
      if (child.exitCode !== null) break;
      await sleep(75);
    }
    lastFailure = stderr || "server exited before the health check";
    if (child.exitCode === null) child.kill("SIGTERM");
    if (!/EADDRINUSE/.test(stderr)) throw new Error("server should start: " + lastFailure);
  }
  throw new Error("could not reserve a free backend port: " + lastFailure);
}

export function bearer(token) {
  return token ? { authorization: "Bearer " + token } : {};
}
