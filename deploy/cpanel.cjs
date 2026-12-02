const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const repository = path.resolve(__dirname, "..");
const appRoot = process.argv[2];
if (!appRoot || !path.isAbsolute(appRoot)) {
  throw new Error("Pass the absolute path to the Passenger application directory");
}

const releases = path.join(appRoot, "releases");
const currentFile = path.join(appRoot, "current-release");
const lock = path.join(appRoot, ".deploy-lock");
const git = fs.existsSync("/usr/local/cpanel/3rdparty/bin/git") ? "/usr/local/cpanel/3rdparty/bin/git" : "git";

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args[0]} failed (${result.signal || result.status})`);
  }
  return result.stdout;
}

function deploy() {
  fs.mkdirSync(appRoot, { recursive: true });
  try {
    fs.mkdirSync(lock);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(`A deployment is already running or was interrupted. Check ${lock}.`);
  }

  let release;
  let activated = false;
  try {
    fs.mkdirSync(releases, { recursive: true });
    fs.mkdirSync(path.join(appRoot, "tmp"), { recursive: true });
    const previous = fs.existsSync(currentFile) ? fs.readFileSync(currentFile, "utf8").trim() : "";
    const commit = run(git, ["rev-parse", "HEAD"], {
      cwd: repository, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
    }).trim();
    release = fs.mkdtempSync(path.join(releases, `release-${commit.slice(0, 12)}-`));
    const archive = path.join(lock, "source.tar");
    run(git, ["archive", "--format=tar", `--output=${archive}`, commit], { cwd: repository });
    run("tar", ["-xf", archive, "-C", release]);

    const buildData = path.join(lock, "build-data");
    const env = {
      ...process.env,
      PATH: [path.dirname(process.execPath), process.env.PATH].join(path.delimiter),
      CPANEL_BUILD: "1",
      DATA_DIR: buildData,
      SITE_URL: "https://dev.4ssecurity.pk",
      NODE_OPTIONS: [process.env.NODE_OPTIONS, "--max-old-space-size=2048 --disable-wasm-trap-handler"].filter(Boolean).join(" "),
      NEXT_TELEMETRY_DISABLED: "1",
    };
    const npm = process.platform === "win32" ? { command: "npm.cmd", shell: true } : { command: "npm", shell: false };
    const buildOptions = { cwd: release, env, shell: npm.shell };
    console.log(`Building ${commit} with Node ${process.version}`);
    run(npm.command, ["ci", "--include=dev", "--include=optional", "--no-audit", "--no-fund"], buildOptions);
    run(npm.command, ["run", "build"], buildOptions);
    run(process.execPath, ["-e", "require('node:sqlite'); require('sharp')"], { cwd: release });
    run(process.execPath, ["--check", "app.js"], { cwd: release });
    fs.accessSync(path.join(release, ".next", "BUILD_ID"));

    const entry = path.join(lock, "app.js");
    const nextFile = path.join(lock, "current-release");
    const releaseName = path.basename(release);
    fs.copyFileSync(path.join(release, "app.js"), entry);
    fs.writeFileSync(nextFile, `${releaseName}\n`);
    fs.renameSync(entry, path.join(appRoot, "app.js"));
    fs.renameSync(nextFile, currentFile);
    activated = true;
    const now = new Date();
    const restart = path.join(appRoot, "tmp", "restart.txt");
    fs.closeSync(fs.openSync(restart, "a"));
    fs.utimesSync(restart, now, now);
    console.log(`Activated ${commit} and requested a Passenger restart`);

    for (const name of fs.readdirSync(releases)) {
      if (!/^release-[0-9a-f]{12}-[a-zA-Z0-9]+$/.test(name) || name === releaseName || name === previous) continue;
      try {
        fs.rmSync(path.join(releases, name), { recursive: true, force: true });
      } catch (error) {
        console.warn(`Could not remove ${name}: ${error.message}`);
      }
    }
  } finally {
    try {
      if (release && !activated) fs.rmSync(release, { recursive: true, force: true });
    } finally {
      fs.rmSync(lock, { recursive: true, force: true });
    }
  }
}

deploy();
