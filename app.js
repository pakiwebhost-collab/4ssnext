const { existsSync, readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const path = require("node:path");

async function start() {
  process.env.NODE_ENV ||= "production";

  const releaseFile = path.join(__dirname, "current-release");
  let dir = __dirname;
  if (existsSync(releaseFile)) {
    const releaseName = readFileSync(releaseFile, "utf8").trim();
    if (!/^release-[0-9a-f]{12}-[a-zA-Z0-9]+$/.test(releaseName)) {
      throw new Error("Invalid cPanel release name");
    }
    dir = path.join(__dirname, "releases", releaseName);
    if (!path.isAbsolute(process.env.DATA_DIR || "")) {
      throw new Error("Set DATA_DIR to an absolute path in cPanel Application Manager");
    }
  }

  process.chdir(dir);
  const next = require(require.resolve("next", { paths: [dir] }));
  const app = next({ dir, dev: false });
  const handle = app.getRequestHandler();
  await app.prepare();

  // Passenger intercepts the first HTTP listener and binds its own socket.
  const port = Number(process.env.PORT || 3000);
  const server = createServer(handle);
  server.once("error", fail);
  server.listen(port, "127.0.0.1", () => console.log(`Next.js is ready (${path.basename(dir)})`));
}

function fail(error) {
  console.error(error);
  process.exit(1);
}

start().catch(fail);
