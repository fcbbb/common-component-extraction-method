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
  const library = join(task, "outputs", "full_library");
  const component = join(library, "components", "demo_component");
  mkdirSync(join(task, "inputs"), { recursive: true });
  mkdirSync(component, { recursive: true });
  mkdirSync(join(task, "runs", "demo_task", "review_v1"), { recursive: true });
  mkdirSync(join(task, "task_attempts", "task_01"), { recursive: true });
  writeFileSync(join(task, "summary.json"), JSON.stringify({ status: "completed" }));
  writeFileSync(join(task, "inputs", "focus_context_packets.json"), JSON.stringify({ packets: [{ packet_id: "p1" }] }));
  writeFileSync(join(task, "inputs", "frozen_components.json"), JSON.stringify({ components: [{ component_id: "c1" }] }));
  writeFileSync(
    join(library, "manifest.json"),
    JSON.stringify({
      version: 1,
      generated_at: "2026-12-09T00:00:00Z",
      components: [
        {
          bundle_id: "demo_component",
          component_id: "c1",
          title: "演示组件",
          kind: "transformation",
          capability: "io",
          metadata: "components/demo_component/component.json",
          readme: "components/demo_component/README.md",
        },
      ],
    }),
  );
  writeFileSync(
    join(component, "component.json"),
    JSON.stringify({
      bundle_id: "demo_component",
      title: "演示组件",
      kind: "transformation",
      capability: "io",
      language: "python",
      when_to_use: "需要把一种输入协议转换成另一种输出协议时使用。",
      boundary: "只覆盖协议转换，不覆盖业务逻辑。",
      verification: ["运行单元测试", "检查错误路径"],
      provenance: { projects: ["demo/project"], task_ids: ["demo_task"] },
    }),
  );
  writeFileSync(join(component, "README.md"), "# 演示组件\n\n这是一个用于测试的组件。\n");

  // A second task with an extracted component but no published manifest.
  const unpublished = join(root, "tasks", "unpublished_task", "outputs", "full_library", "only_component");
  mkdirSync(unpublished, { recursive: true });
  writeFileSync(
    join(unpublished, "component.json"),
    JSON.stringify({
      bundle_id: "only_component",
      title: "未发布组件",
      kind: "transformation",
      capability: "io",
      when_to_use: "尚未发布但已经被提取出来的组件。",
    }),
  );
  writeFileSync(join(unpublished, "README.md"), "# 未发布组件\n");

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

test("host plugin registers the API prefix and serves run artifacts and components", async () => {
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
  assert.equal(tasks.body.tasks.length, 2);
  assert.equal(tasks.body.tasks[0].taskId, "demo_task");
  assert.equal(tasks.body.tasks[0].packetCount, 1);
  assert.equal(tasks.body.tasks[0].componentCount, 1);
  assert.equal(tasks.body.tasks[1].taskId, "unpublished_task");
  assert.equal(tasks.body.tasks[1].componentCount, 1);

  const components = await callRoute(route, "GET", "/component-method/api/components");
  assert.equal(components.status, 200);
  assert.equal(components.body.total, 2);
  assert.equal(components.body.tasks.length, 2);
  assert.equal(components.body.tasks[0].count, 1);
  assert.equal(components.body.tasks[1].count, 1);
  assert.equal(components.body.tasks[1].published, false);
  const demoRow = components.body.components.find((row) => row.taskId === "demo_task");
  const unpublishedRow = components.body.components.find((row) => row.taskId === "unpublished_task");
  assert.equal(demoRow.title, "演示组件");
  assert.equal(demoRow.capability, "io");
  assert.equal(demoRow.published, true);
  assert.equal(unpublishedRow.title, "未发布组件");
  assert.equal(unpublishedRow.published, false);

  const component = await callRoute(
    route,
    "GET",
    "/component-method/api/components/demo_task/demo_component",
  );
  assert.equal(component.status, 200);
  assert.equal(component.body.metadata.language, "python");
  assert.match(component.body.metadata.when_to_use, /协议转换/);
  assert.match(component.body.readme.content, /演示组件/);

  const unpublishedDetail = await callRoute(
    route,
    "GET",
    "/component-method/api/components/unpublished_task/only_component",
  );
  assert.equal(unpublishedDetail.status, 200);
  assert.equal(unpublishedDetail.body.published, false);
  assert.match(unpublishedDetail.body.metadata.when_to_use, /尚未发布/);

  const missingComponent = await callRoute(
    route,
    "GET",
    "/component-method/api/components/demo_task/missing_component",
  );
  assert.equal(missingComponent.status, 404);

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

test("client plugin registers the left sidebar entry and main component-library page", async () => {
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
    Fragment: Symbol("Fragment"),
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
  assert.deepEqual([...exports.inject], ["slots", "locale"]);
  assert.equal(exports.PANEL_ID, "component-library");

  const slots = [];
  const ctx = {
    effect(fn) {
      fn();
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

  const names = slots.map((entry) => entry.definition.name);
  assert.ok(names.includes("main"));
  assert.ok(names.includes("sidebar.panellist"));
  assert.ok(names.includes("tool.call.toolview"));
  assert.ok(names.includes("conversation.chat.turnTail"));
  assert.ok(names.includes("settings.section"));
  assert.ok(!names.includes("sidebar.right.pane.tab"));
  assert.ok(!names.includes("sidebar.footer.action"));

  const main = slots.find((entry) => entry.definition.name === "main");
  assert.equal(main.definition.key, "component-library");

  const panel = slots.find((entry) => entry.definition.name === "sidebar.panellist");
  assert.equal(panel.definition.id, "component-library");
  assert.equal(panel.definition.order, 20);
  assert.equal(panel.definition.label(), "共性组件");
  assert.equal(panel.component.name, "LibraryIcon");

  const toolViews = slots
    .filter((entry) => entry.definition.name === "tool.call.toolview")
    .map((entry) => entry.definition.key);
  assert.deepEqual(toolViews.sort(), ["component_check_submission", "component_run_stage"]);
});
