/**
 * Component Method console — DSH host half.
 *
 * Registers the read/action routes the browser half consumes under
 * `/component-method/api`.  The routes are guarded by the DSH browser-trust
 * fence, so the browser sends the same DSH cookie as every other `/api`
 * request and no extra CORS or token layer is needed.
 *
 * The host half only reads run artifacts and spawns the existing Python
 * entrypoint; it does not reimplement stage dependency rules.
 */

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  createWriteStream,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { join, resolve, sep } from "node:path";

export const name = "component-method-console";
export const inject = ["webServer", "connection"];

const API_PREFIX = "/component-method/api";
const ALLOWED_BLOCKS = new Set([
  "prepare",
  "build",
  "audit",
  "publish",
  "retrieval",
  "task",
  "deliver",
  "report",
]);
const TASK_ID = /^[A-Za-z0-9_.@-]+$/;
const MAX_BODY_BYTES = 64 * 1024;
const LOG_TAIL_BYTES = 32 * 1024;

const jobs = new Map();

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(payload));
}

function runRoot() {
  return resolve(process.env.COMPONENT_METHOD_RUN_ROOT || "");
}

function methodRoot() {
  const configured = process.env.COMPONENT_DSH_METHOD_ROOT;
  if (configured) return resolve(configured);
  const cwd = process.cwd();
  return cwd.endsWith(`${sep}dsh`) ? resolve(cwd, "..") : cwd;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function readText(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function listDirectories(path) {
  try {
    return readdirSync(path)
      .filter((entry) => isDirectory(join(path, entry)))
      .sort();
  } catch {
    return [];
  }
}

function listFiles(path, suffix) {
  try {
    return readdirSync(path)
      .filter((entry) => entry.endsWith(suffix) && isFile(join(path, entry)))
      .sort();
  } catch {
    return [];
  }
}

function safeTaskId(raw) {
  const value = String(raw || "");
  if (!TASK_ID.test(value)) {
    throw new Error("invalid task id");
  }
  return value;
}

function taskDirectory(taskId) {
  const root = join(runRoot(), "tasks");
  const directory = resolve(root, taskId);
  if (directory !== resolve(root) && !directory.startsWith(resolve(root) + sep)) {
    throw new Error("task path escapes the run root");
  }
  return directory;
}

function componentCount(directory) {
  const library = join(directory, "outputs", "full_library");
  const manifest = readJson(join(library, "manifest.json"));
  const components = manifest?.components;
  if (Array.isArray(components)) return components.length;
  return scanComponentRecords(library).length;
}

function taskRow(taskId) {
  const directory = taskDirectory(taskId);
  const summary = readJson(join(directory, "summary.json"));
  const packets = readJson(join(directory, "inputs", "focus_context_packets.json"));
  const frozen = readJson(join(directory, "inputs", "frozen_components.json"));
  return {
    taskId,
    status: summary?.status ?? null,
    updatedAt: summary?.updated_at ?? null,
    packetCount: Array.isArray(packets?.packets) ? packets.packets.length : null,
    componentCount: Array.isArray(frozen?.components)
      ? frozen.components.length
      : componentCount(directory),
    hasLibrary: isFile(join(directory, "outputs", "full_library", "manifest.json")),
  };
}

function listTasks() {
  const root = join(runRoot(), "tasks");
  return listDirectories(root)
    .filter((taskId) => TASK_ID.test(taskId))
    .map((taskId) => taskRow(taskId));
}

function reviewSummaries(directory) {
  const runsRoot = join(directory, "runs");
  const rows = [];
  for (const runName of listDirectories(runsRoot)) {
    const summaryPath = join(runsRoot, runName, "review_v1", "summary.json");
    if (!isFile(summaryPath)) continue;
    const summary = readJson(summaryPath);
    rows.push({
      runId: `review:${runName}`,
      kind: "review",
      name: runName,
      status: summary?.status ?? null,
      artifact: `runs/${runName}/review_v1/summary.json`,
    });
  }
  return rows;
}

function attemptRows(directory) {
  const rows = [];
  for (const attempt of listDirectories(join(directory, "attempts"))) {
    const resultPath = join(directory, "attempts", attempt, "result.json");
    if (!isFile(resultPath)) continue;
    const result = readJson(resultPath);
    rows.push({
      runId: `retrieval:${attempt}`,
      kind: "retrieval",
      name: attempt,
      status: result?.status ?? null,
      artifact: `attempts/${attempt}/result.json`,
    });
  }
  for (const attempt of listDirectories(join(directory, "task_attempts"))) {
    const manifestPath = join(directory, "task_attempts", attempt, "run_manifest.json");
    if (!isFile(manifestPath)) continue;
    const manifest = readJson(manifestPath);
    rows.push({
      runId: `task:${attempt}`,
      kind: "task",
      name: attempt,
      status: manifest?.status ?? null,
      artifact: `task_attempts/${attempt}/run_manifest.json`,
    });
  }
  return rows;
}

function taskDetail(taskId) {
  const directory = taskDirectory(taskId);
  if (!isDirectory(directory)) return null;
  return {
    ...taskRow(taskId),
    summary: readJson(join(directory, "summary.json")),
    packets: readJson(join(directory, "inputs", "focus_context_packets.json")),
    frozenComponents: readJson(join(directory, "inputs", "frozen_components.json")),
    library: readJson(join(directory, "outputs", "full_library", "manifest.json")),
    runs: [...reviewSummaries(directory), ...attemptRows(directory)],
  };
}

function allRunRows() {
  const rows = [];
  for (const task of listTasks()) {
    const directory = taskDirectory(task.taskId);
    for (const run of [...reviewSummaries(directory), ...attemptRows(directory)]) {
      rows.push({ taskId: task.taskId, ...run });
    }
  }
  return rows;
}

function safeComponentId(raw) {
  const value = String(raw || "");
  if (!value || value === "." || value === ".." || value.includes("/") || value.includes("\\")) {
    throw new Error("invalid component id");
  }
  return value;
}

function containedPath(base, relative) {
  const root = resolve(base);
  const target = resolve(root, relative);
  if (target !== root && !target.startsWith(root + sep)) {
    throw new Error("component path escapes the library");
  }
  return target;
}

function componentId(record) {
  const value = record?.bundle_id ?? record?.component_id;
  return typeof value === "string" && value ? value : null;
}

function shortText(value, max = 260) {
  if (typeof value !== "string") return "";
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length <= max ? compact : `${compact.slice(0, max - 1)}…`;
}

function selectedComponentIds(directory) {
  const summary = readJson(join(directory, "summary.json")) || {};
  const values = summary.selected_component_ids ?? summary.selected_components ?? [];
  if (!Array.isArray(values)) return new Set();
  return new Set(
    values
      .map((value) =>
        typeof value === "string"
          ? value
          : value && typeof value === "object"
            ? value.component_id ?? value.bundle_id
            : null,
      )
      .filter((value) => typeof value === "string" && value),
  );
}

function componentMetadata(library, record, id) {
  const relative =
    typeof record?.metadata === "string" && record.metadata
      ? record.metadata
      : join("components", id, "component.json");
  try {
    return readJson(containedPath(library, relative));
  } catch {
    return null;
  }
}

function scanComponentRecords(library) {
  const records = [];
  let entries;
  try {
    entries = readdirSync(library, { withFileTypes: true });
  } catch {
    return records;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const directory = join(library, entry.name);
    const metadataPath = join(directory, "component.json");
    if (!isFile(metadataPath)) continue;
    const metadata = readJson(metadataPath);
    if (!metadata || typeof metadata !== "object") continue;
    const id = componentId(metadata) || entry.name;
    records.push({
      bundle_id: id,
      title: metadata.title || id,
      kind: metadata.kind || null,
      capability: metadata.capability || null,
      metadata: join(entry.name, "component.json"),
      readme: join(entry.name, "README.md"),
    });
  }
  return records;
}

function componentRows(taskId, directory) {
  const library = join(directory, "outputs", "full_library");
  const manifest = readJson(join(library, "manifest.json"));
  const published = Boolean(manifest && Array.isArray(manifest.components));
  const records = [];
  if (published) {
    for (const record of manifest.components) {
      records.push({ ...record, __published: true });
    }
  }
  for (const record of scanComponentRecords(library)) {
    const id = componentId(record);
    if (!id || records.some((entry) => componentId(entry) === id)) continue;
    records.push({ ...record, __published: false });
  }
  if (!records.length) return [];
  const selected = selectedComponentIds(directory);
  const rows = [];
  for (const record of records) {
    const id = componentId(record);
    if (!id) continue;
    const metadata = componentMetadata(library, record, id);
    rows.push({
      taskId,
      bundleId: id,
      title: metadata?.title || record.title || id,
      kind: metadata?.kind || record.kind || null,
      capability: metadata?.capability || record.capability || null,
      language: metadata?.language || record.language || null,
      summary: shortText(metadata?.summary || record.summary || ""),
      whenToUse: shortText(metadata?.when_to_use || ""),
      selected: selected.has(id) || selected.has(record.component_id),
      published: record.__published === true,
      readme: record.readme || record.library || null,
      metadata: record.metadata || null,
      review: metadata?.review || null,
      provenance: metadata?.provenance || null,
    });
  }
  rows.sort((left, right) => left.title.localeCompare(right.title));
  return rows;
}

function allComponents() {
  const rows = [];
  const groups = [];
  for (const task of listTasks()) {
    const directory = taskDirectory(task.taskId);
    const library = join(directory, "outputs", "full_library");
    const manifest = readJson(join(library, "manifest.json"));
    const components = componentRows(task.taskId, directory);
    rows.push(...components);
    groups.push({
      taskId: task.taskId,
      status: task.status,
      count: components.length,
      published: components.length > 0 && components.every((row) => row.published),
      libraryVersion: manifest?.version ?? null,
      generatedAt: manifest?.generated_at ?? null,
    });
  }
  return {
    runRoot: runRoot(),
    total: rows.length,
    tasks: groups,
    components: rows,
  };
}

function componentDetail(taskId, bundleId) {
  const directory = taskDirectory(taskId);
  const id = safeComponentId(bundleId);
  const library = join(directory, "outputs", "full_library");
  const manifest = readJson(join(library, "manifest.json"));
  const publishedRecord = Array.isArray(manifest?.components)
    ? manifest.components.find((entry) => componentId(entry) === id)
    : undefined;
  const record =
    publishedRecord || scanComponentRecords(library).find((entry) => componentId(entry) === id);
  if (!record) return null;
  const published = publishedRecord !== undefined;
  const metadata = componentMetadata(library, record, id);
  const readmePath =
    typeof record.readme === "string" && record.readme
      ? record.readme
      : typeof record.library === "string" && record.library
        ? record.library
        : published
          ? join("components", id, "README.md")
          : join(id, "README.md");
  let readme = "";
  let readmeTruncated = false;
  try {
    const text = readText(containedPath(library, readmePath));
    const limit = 64 * 1024;
    readmeTruncated = text.length > limit;
    readme = readmeTruncated ? `${text.slice(0, limit)}\n\n…（已截断）` : text;
  } catch {
    readme = "";
  }
  return {
    taskId,
    bundleId: id,
    title: metadata?.title || record.title || id,
    kind: metadata?.kind || record.kind || null,
    capability: metadata?.capability || record.capability || null,
    language: metadata?.language || record.language || null,
    selected: selectedComponentIds(directory).has(id),
    published,
    record,
    metadata,
    readme: { path: readmePath, content: readme, truncated: readmeTruncated },
  };
}

function findSessionResult(sessionId) {
  for (const task of listTasks()) {
    const directory = taskDirectory(task.taskId);
    for (const attempt of listDirectories(join(directory, "task_attempts"))) {
      const manifestPath = join(directory, "task_attempts", attempt, "run_manifest.json");
      if (!isFile(manifestPath)) continue;
      const manifest = readJson(manifestPath);
      const trajectory = readJson(join(directory, "task_attempts", attempt, "trajectory.json"));
      const record = manifest && typeof manifest === "object" ? manifest : {};
      const info = trajectory && typeof trajectory === "object" ? trajectory.info : null;
      const recorded =
        record.session_id ??
        (info && typeof info === "object" ? info.session_id : null);
      if (recorded !== sessionId) continue;
      return {
        taskId: task.taskId,
        attempt,
        status: record.status ?? null,
        sessionId,
        completionValidated: record.completion_validated ?? null,
        componentUsage: record.component_usage ?? null,
        patch: isFile(join(directory, "task_attempts", attempt, "submitted.patch"))
          ? `task_attempts/${attempt}/submitted.patch`
          : null,
        artifact: `task_attempts/${attempt}/run_manifest.json`,
      };
    }
  }
  return null;
}

function runtimeInfo() {
  const dshPackage = join(methodRoot(), "dsh", "package.json");
  const dsh = readJson(dshPackage);
  return {
    plugin: "@component-method/dsh-console",
    node: process.version,
    dshVersion: dsh?.dependencies?.["@deepseek-ai/dsh"] ?? null,
    releaseRoot: process.env.COMPONENT_METHOD_RELEASE_ROOT ?? null,
    runRoot: runRoot(),
    methodRoot: methodRoot(),
    telemetry: process.env.DSH_TELEMETRY_MODE ?? null,
  };
}

function tailLog(path) {
  const text = readText(path);
  return text.length <= LOG_TAIL_BYTES ? text : text.slice(-LOG_TAIL_BYTES);
}

function readBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        rejectBody(new Error("request body is too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) return resolveBody({});
      try {
        const value = JSON.parse(raw);
        resolveBody(value && typeof value === "object" ? value : {});
      } catch (error) {
        rejectBody(new Error(`invalid JSON body: ${error.message}`));
      }
    });
    req.on("error", rejectBody);
  });
}

function startJob(payload) {
  const taskId = safeTaskId(payload.taskId);
  const blocks = Array.isArray(payload.blocks) ? payload.blocks.map(String) : [];
  if (blocks.length === 0) throw new Error("blocks must be a non-empty array");
  const unknown = blocks.filter((block) => !ALLOWED_BLOCKS.has(block));
  if (unknown.length > 0) throw new Error(`unknown blocks: ${unknown.join(", ")}`);

  const jobId = randomUUID().replaceAll("-", "").slice(0, 16);
  const logDirectory = join(runRoot(), "_console_jobs");
  const logPath = join(logDirectory, `${jobId}.log`);
  const python = process.env.COMPONENT_DSH_PYTHON_BIN || "python3";
  const args = [
    "-m",
    "component_method.workflow.run_batch",
    "--task",
    taskId,
    "--blocks",
    blocks.join(","),
    "--no-report",
  ];
  if (payload.workers !== undefined) {
    args.push("--task-workers", String(Number(payload.workers) || 1));
  }
  if (payload.resume === true) args.push("--resume");

  const log = createWriteStream(logPath, { flags: "a" });
  const child = spawn(python, args, {
    cwd: methodRoot(),
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);

  const job = {
    id: jobId,
    taskId,
    blocks,
    status: "running",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    exitCode: null,
    logPath,
    child,
    log,
  };
  child.on("error", (error) => {
    job.status = "failed";
    job.error = String(error);
    job.finishedAt = new Date().toISOString();
    job.log.end();
  });
  child.on("exit", (code, signal) => {
    job.status = code === 0 ? "succeeded" : "failed";
    job.exitCode = code;
    job.signal = signal;
    job.finishedAt = new Date().toISOString();
    job.log.end();
  });
  jobs.set(jobId, job);
  return job;
}

function jobRow(job) {
  return {
    id: job.id,
    taskId: job.taskId,
    blocks: job.blocks,
    status: job.status,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    exitCode: job.exitCode,
    error: job.error ?? null,
    log: tailLog(job.logPath),
  };
}

function dispatch(req, res, pathname) {
  const path = pathname.slice(API_PREFIX.length) || "/";
  const parts = path.split("/").filter(Boolean);

  if (req.method === "GET" && path === "/health") {
    return sendJson(res, 200, { ok: true, plugin: "@component-method/dsh-console" });
  }
  if (req.method === "GET" && path === "/runtime") {
    return sendJson(res, 200, runtimeInfo());
  }
  if (req.method === "GET" && parts[0] === "tasks" && parts.length === 1) {
    return sendJson(res, 200, { tasks: listTasks() });
  }
  if (req.method === "GET" && parts[0] === "tasks" && parts.length === 2) {
    let detail;
    try {
      detail = taskDetail(decodeURIComponent(parts[1]));
    } catch (error) {
      return sendJson(res, 400, { error: String(error.message || error) });
    }
    return detail === null
      ? sendJson(res, 404, { error: "task not found" })
      : sendJson(res, 200, detail);
  }
  if (req.method === "GET" && parts[0] === "runs" && parts.length === 1) {
    return sendJson(res, 200, { runs: allRunRows() });
  }
  if (req.method === "GET" && parts[0] === "runs" && parts.length === 2) {
    const runId = decodeURIComponent(parts[1]);
    const run = allRunRows().find((row) => row.runId === runId);
    return run === undefined
      ? sendJson(res, 404, { error: "run not found" })
      : sendJson(res, 200, run);
  }
  if (req.method === "GET" && parts[0] === "components" && parts.length === 1) {
    return sendJson(res, 200, allComponents());
  }
  if (req.method === "GET" && parts[0] === "components" && parts.length === 3) {
    let detail;
    try {
      detail = componentDetail(
        decodeURIComponent(parts[1]),
        decodeURIComponent(parts[2]),
      );
    } catch (error) {
      return sendJson(res, 400, { error: String(error.message || error) });
    }
    return detail === null
      ? sendJson(res, 404, { error: "component not found" })
      : sendJson(res, 200, detail);
  }
  if (req.method === "GET" && parts[0] === "library" && parts.length === 2) {
    let directory;
    try {
      directory = taskDirectory(decodeURIComponent(parts[1]));
    } catch (error) {
      return sendJson(res, 400, { error: String(error.message || error) });
    }
    const manifest = readJson(join(directory, "outputs", "full_library", "manifest.json"));
    return manifest === null
      ? sendJson(res, 404, { error: "library not found" })
      : sendJson(res, 200, manifest);
  }
  if (req.method === "GET" && parts[0] === "library" && parts.length === 3 && parts[2] === "components") {
    let directory;
    try {
      directory = taskDirectory(decodeURIComponent(parts[1]));
    } catch (error) {
      return sendJson(res, 400, { error: String(error.message || error) });
    }
    const manifest = readJson(join(directory, "outputs", "full_library", "manifest.json"));
    return sendJson(res, 200, { components: manifest?.components ?? [] });
  }
  if (req.method === "GET" && parts[0] === "sessions" && parts.length === 3 && parts[2] === "result") {
    const sessionId = decodeURIComponent(parts[1]);
    const result = findSessionResult(sessionId);
    return result === null
      ? sendJson(res, 404, { error: "session result not found" })
      : sendJson(res, 200, result);
  }
  if (req.method === "POST" && path === "/runs") {
    readBody(req)
      .then((payload) => {
        const job = startJob(payload);
        sendJson(res, 202, { jobId: job.id });
      })
      .catch((error) => sendJson(res, 400, { error: String(error.message || error) }));
    return;
  }
  if (req.method === "GET" && parts[0] === "jobs" && parts.length === 2) {
    const job = jobs.get(parts[1]);
    return job === undefined
      ? sendJson(res, 404, { error: "job not found" })
      : sendJson(res, 200, jobRow(job));
  }
  if (req.method === "POST" && parts[0] === "jobs" && parts.length === 3 && parts[2] === "cancel") {
    const job = jobs.get(parts[1]);
    if (job === undefined) return sendJson(res, 404, { error: "job not found" });
    job.child.kill("SIGTERM");
    return sendJson(res, 200, { jobId: job.id, status: "cancelling" });
  }

  return sendJson(res, 404, { error: "not found" });
}

export function apply(ctx) {
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: "prefix",
        path: API_PREFIX,
        handler: async (req, res) => {
          const rejection = ctx.connection.requestRejection(req);
          if (rejection !== undefined) {
            res.statusCode = rejection;
            res.end();
            return;
          }
          try {
            const url = new URL(req.url, "http://localhost");
            dispatch(req, res, url.pathname);
          } catch (error) {
            sendJson(res, 500, { error: String(error.message || error) });
          }
        },
      }),
    "component-method-console: /component-method/api",
  );
}