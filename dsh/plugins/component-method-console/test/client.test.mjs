import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import vm from "node:vm";

import { apply as applyHost, inject as hostInject, name as hostName } from "../src/index.js";

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), "cm-console-"));
  const task = join(root, "tasks", "demo_task");
  mkdirSync(join(task, "inputs"), { recursive: true });
  mkdirSync(join(task, "outputs", "full_library"), { recursive: true });
  mkdirSync(join(task, "runs", "demo_task", "review_v1"), { recursive: true });
  mkdirSync(join(task, "task_attempts", "task_01"), { recursive: true });
  writeFileSync(join(task, "summary.json"), JSON.stringify({ status: "completed" }));
  writeFileSync(join(task, "inputs", "focus_context_packets.json"), JSON.stringify({ packets: [{ packet_id: "p1" }] }));
  writeFileSync(join(task, "inputs", "frozen_components.json"), JSON.stringify({ components: [{ component_id: "c1" }] }));
  writeFileSync(join(task, "outputs", "full_library", "manifest.json"), JSON.stringify({ components: [{ component_id: "c1" }] }));
  writeFileSync(join(task, "runs", "demo_task", "review_v1", "summary.json"), JSON.stringify({ status: "completed" }));
  writeFileSync(join(task, "task_attempts", "task_01", "run_manifest.json"), JSON.stringify({ status: "Submitted", session_id: "s-demo" }));
  return root;
}

function fakeRequest(method, url) {
  const listeners = new Map();
  return {
    method,
    url,
    on(event, listener) {
      listeners.set(event, listener);
      return this;
    },
    emit(event, value) {
      const listener = listeners.get(event);
      if (listener) listener(value);
    },
  };
}

function fakeResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: "",
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(value = "") {
      this.body += value;
    },
  };
}

async function callRoute(route, method, url) {
  const req = fakeRequest(method, url);
  const res = fakeResponse();
  await route.handler(req, res);
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
}

test("host plugin registers the API prefix and serves run artifacts", async () => {
  const root = fixtureRoot();
  process.env.COMPONENT_METHOD_RUN_ROOT = root;
  process.env.COMPONENT_DSH_METHOD_ROOT = process.cwd();

  const routes = [];
  const ctx = {
    connection: { requestRejection: () => undefined },
    effect(fn) {
      fn();
    },
    webServer: {
      register(route) {
        routes.push(route);
        return () => {};
      },
    },
  };

  assert.equal(hostName, "component-method-console");
  assert.deepEqual(hostInject, ["webServer", "connection"]);
  applyHost(ctx);

  assert.equal(routes.length, 1);
  const route = routes[0];
  assert.equal(route.kind, "prefix");
  assert.equal(route.path, "/component-method/api");

  const health = await callRoute(route, "GET", "/component-method/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);

  const tasks = await callRoute(route, "GET", "/component-method/api/tasks");
  assert.equal(tasks.status, 200);
  assert.equal(tasks.body.tasks.length, 1);
  assert.equal(tasks.body.tasks[0].taskId, "demo_task");
  assert.equal(tasks.body.tasks[0].packetCount, 1);
  assert.equal(tasks.body.tasks[0].componentCount, 1);

  const detail = await callRoute(route, "GET", "/component-method/api/tasks/demo_task");
  assert.equal(detail.status, 200);
  assert.equal(detail.body.taskId, "demo_task");
  assert.equal(detail.body.runs.length, 2);

  const missing = await callRoute(route, "GET", "/component-method/api/tasks/..%2Fetc");
  assert.equal(missing.status, 400);

  const session = await callRoute(route, "GET", "/component-method/api/sessions/s-demo/result");
  assert.equal(session.status, 200);
  assert.equal(session.body.taskId, "demo_task");
  assert.equal(session.body.status, "Submitted");

  const missingSession = await callRoute(route, "GET", "/component-method/api/sessions/unknown/result");
  assert.equal(missingSession.status, 404);

  const runtime = await callRoute(route, "GET", "/component-method/api/runtime");
  assert.equal(runtime.status, 200);
  assert.equal(runtime.body.plugin, "@component-method/dsh-console");
});

test("client plugin registers the DSH slots without rendering", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const clientPath = fileURLToPath(new URL("../src/client/index.js", import.meta.url));
  const source = readFileSync(clientPath, "utf8");

  let factory = null;
  const window = {
    __ModuleLoader__: {
      load(registration) {
        factory = registration.factory;
      },
    },
  };
  const document = {
    head: { appendChild() {} },
    getElementById() {
      return null;
    },
    createElement() {
      return { id: "", textContent: "" };
    },
  };
  vm.runInNewContext(source, { window, document });
  assert.ok(factory, "client bundle must call window.__ModuleLoader__.load");

  class FakeComponent {
    constructor(props) {
      this.props = props;
      this.state = {};
    }

    setState(value) {
      this.state = { ...this.state, ...(typeof value === "function" ? value(this.state) : value) };
    }
  }

  const React = {
    Component: FakeComponent,
    createElement: () => null,
    useState: (value) => [value, () => {}],
    useEffect: () => {},
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useRef: () => ({ current: null }),
  };
  const exports = factory((specifier) => {
    if (specifier === "react") return React;
    throw new Error(`unexpected require: ${specifier}`);
  });

  assert.equal(typeof exports.apply, "function");
  assert.deepEqual([...exports.inject], ["slots", "locale", "layout", "sidebarRightTabs", "sidebarRight", "sessions", "uiWorkspace"]);

  const tabTypes = [];
  const slots = [];
  const shortcuts = [];
  const opened = [];
  const ctx = {
    effect(fn) {
      fn();
    },
    inject(_names, fn) {
      fn({
        effect(callback) {
          callback();
        },
        shortcuts: {
          register(definition) {
            shortcuts.push(definition);
            return () => {};
          },
        },
      });
    },
    sidebarRightTabs: {
      register(definition) {
        tabTypes.push(definition);
        return () => {};
      },
    },
    layout: {
      openRightbar() {},
    },
    sessions: {
      async create() {
        return "s1";
      },
    },
    uiWorkspace: {
      openSession() {},
    },
    sidebarRight: {
      mounted: { getSnapshot: () => "s1" },
      isExpanded: () => true,
      toggleExpanded() {},
      commandTarget() {
        return { sessionId: "s1" };
      },
      openTabFromTarget(kind, target) {
        opened.push({ kind, target });
      },
    },
    slots: {
      inject(name, fn) {
        return fn();
      },
      register(definition, component) {
        slots.push({ definition, component });
        return () => {};
      },
    },
  };

  exports.apply(ctx);

  assert.equal(tabTypes.length, 1);
  assert.equal(tabTypes[0].kind, "component-method");
  assert.equal(tabTypes[0].title(), "Pipeline");

  const names = slots.map((entry) => entry.definition.name);
  assert.ok(names.includes("sidebar.right.pane.tab"));
  assert.ok(names.includes("sidebar.right.pane.tab.title"));
  assert.ok(names.includes("sidebar.footer.action"));
  assert.ok(names.includes("tool.call.toolview"));
  assert.ok(names.includes("conversation.chat.turnTail"));
  assert.ok(names.includes("settings.section"));

  const toolViews = slots
    .filter((entry) => entry.definition.name === "tool.call.toolview")
    .map((entry) => entry.definition.key);
  assert.deepEqual(toolViews.sort(), ["component_check_submission", "component_run_stage"]);

  assert.equal(shortcuts.length, 1);
  assert.equal(shortcuts[0].id, "component-method.pipeline");

  const footer = slots.find((entry) => entry.definition.name === "sidebar.footer.action");
  footer.definition.inject().open();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].kind, "component-method");
  assert.equal(opened[0].target.sessionId, "s1");
});