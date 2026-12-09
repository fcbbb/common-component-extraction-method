/**
 * Component Method console — DSH browser half.
 *
 * The DSH shell loads this file as a classic script.  It registers one new
 * right-sidebar tab ("Pipeline"), a footer shortcut, two business tool views,
 * a turn-tail result card, and a settings section.  No DSH frontend bundle is
 * forked or rebuilt.
 */

window.__ModuleLoader__.load({
  id: "@component-method/dsh-console",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    const React = require("react");
    const h = React.createElement;

    const CONSOLE_ID = "@component-method/dsh-console";
    const CONSOLE_KIND = "component-method";
    const CONSOLE_NS = "component-method-console";
    const API = "/component-method/api";

    const BLOCKS = ["prepare", "build", "audit", "publish", "retrieval", "task"];

    function ensureStyles() {
      if (typeof document === "undefined") return;
      if (document.getElementById("cm-console-style")) return;
      const style = document.createElement("style");
      style.id = "cm-console-style";
      style.textContent = `
        .cm-console {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 10px;
          min-height: 0;
          height: 100%;
          overflow: auto;
          color: var(--dsw-alias-label-primary, #1f2328);
          background: var(--dsw-alias-bg-l1, transparent);
          font: 13px/1.45 var(--dsw-font-sans, system-ui, -apple-system, "Segoe UI", sans-serif);
        }
        .cm-console__header,
        .cm-console__row {
          display: flex;
          align-items: center;
          gap: 8px;
          justify-content: space-between;
        }
        .cm-console__title { font-weight: 600; }
        .cm-console__muted {
          color: var(--dsw-alias-label-tertiary, #6b7280);
          font-size: 12px;
        }
        .cm-console__button,
        .cm-console__task {
          font: inherit;
          color: inherit;
          background: var(--dsw-alias-bg-l2, rgba(127, 127, 127, 0.10));
          border: 0.5px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.35));
          border-radius: 6px;
          padding: 4px 8px;
          cursor: pointer;
        }
        .cm-console__button:hover,
        .cm-console__task:hover { background: var(--dsw-alias-bg-l3, rgba(127, 127, 127, 0.18)); }
        .cm-console__task[data-active="true"] {
          border-color: var(--dsw-alias-state-business-primary, #3b82f6);
          background: var(--dsw-alias-state-business-bg, rgba(59, 130, 246, 0.12));
        }
        .cm-console__tasks {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .cm-console__section {
          border: 0.5px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.35));
          border-radius: 8px;
          padding: 8px;
          background: var(--dsw-alias-bg-l2, rgba(127, 127, 127, 0.06));
        }
        .cm-console__section h4 {
          margin: 0 0 6px;
          font-size: 12px;
          font-weight: 600;
        }
        .cm-console__pre {
          margin: 0;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          font: 11px/1.4 var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
          max-height: 260px;
          overflow: auto;
        }
        .cm-console__runs {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .cm-console__run {
          display: flex;
          gap: 8px;
          align-items: baseline;
        }
        .cm-console__status {
          border-radius: 999px;
          padding: 0 7px;
          font-size: 11px;
          background: var(--dsw-alias-bg-l3, rgba(127, 127, 127, 0.18));
        }
        .cm-console__status[data-status="succeeded"],
        .cm-console__status[data-status="completed"] { color: var(--dsw-alias-state-success-primary, #15803d); }
        .cm-console__status[data-status="failed"] { color: var(--dsw-alias-state-error-primary, #b91c1c); }
        .cm-console__status[data-status="running"] { color: var(--dsw-alias-state-business-primary, #1d4ed8); }
        .cm-console__error {
          color: var(--dsw-alias-state-error-primary, #b91c1c);
          white-space: pre-wrap;
        }
        .cm-console__footer {
          font: 11px/1 var(--dsw-font-sans, system-ui, sans-serif);
          font-weight: 700;
          letter-spacing: 0.04em;
          color: inherit;
          background: transparent;
          border: 0.5px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.35));
          border-radius: 6px;
          padding: 5px 7px;
          cursor: pointer;
        }
        .cm-console__tool {
          border: 0.5px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.35));
          border-radius: 8px;
          padding: 8px;
          background: var(--dsw-alias-bg-l2, rgba(127, 127, 127, 0.06));
        }
        .cm-console__tool-title { font-weight: 600; margin-bottom: 4px; }
      `;
      document.head.appendChild(style);
    }

    async function api(path, options) {
      const response = await fetch(`${API}${path}`, {
        credentials: "same-origin",
        ...options,
        headers: {
          ...(options && options.body ? { "content-type": "application/json" } : {}),
          ...((options && options.headers) || {}),
        },
      });
      if (!response.ok) {
        let detail = `${response.status} ${response.statusText}`;
        try {
          const payload = await response.json();
          if (payload && payload.error) detail = payload.error;
        } catch {
          /* ignore */
        }
        throw new Error(detail);
      }
      return response.json();
    }

    function statusClass(status) {
      return String(status || "unknown").toLowerCase();
    }

    function PipelineTitle() {
      return h("span", { className: "cm-console__title" }, "Pipeline");
    }

    function ConsoleFooterButton(props) {
      const open = props && typeof props.open === "function" ? props.open : () => {};
      return h(
        "button",
        {
          type: "button",
          className: "cm-console__footer",
          title: "Component Method Pipeline",
          onClick: () => {
            try {
              open();
            } catch {
              /* the tab may already be open */
            }
          },
        },
        "CM",
      );
    }

    function RunForm({ taskId, onStarted }) {
      const [blocks, setBlocks] = React.useState(["prepare", "build"]);
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState("");
      const toggle = (block) => {
        setBlocks((current) =>
          current.includes(block)
            ? current.filter((value) => value !== block)
            : [...current, block],
        );
      };
      const submit = async () => {
        if (!taskId || blocks.length === 0) return;
        setBusy(true);
        setError("");
        try {
          const payload = await api("/runs", {
            method: "POST",
            body: JSON.stringify({ taskId, blocks, workers: 1 }),
          });
          onStarted?.(payload.jobId);
        } catch (exc) {
          setError(String(exc.message || exc));
        } finally {
          setBusy(false);
        }
      };
      return h(
        "div",
        { className: "cm-console__section" },
        h("h4", null, "Trigger block"),
        h(
          "div",
          { className: "cm-console__tasks" },
          ...BLOCKS.map((block) =>
            h(
              "label",
              { key: block, className: "cm-console__muted" },
              h("input", {
                type: "checkbox",
                checked: blocks.includes(block),
                onChange: () => toggle(block),
              }),
              ` ${block}`,
            ),
          ),
        ),
        h(
          "div",
          { className: "cm-console__row", style: { marginTop: "8px" } },
          h(
            "button",
            {
              type: "button",
              className: "cm-console__button",
              disabled: busy || !taskId || blocks.length === 0,
              onClick: submit,
            },
            busy ? "Starting..." : "Run",
          ),
          h("span", { className: "cm-console__muted" }, taskId || "select a task"),
        ),
        error ? h("div", { className: "cm-console__error" }, error) : null,
      );
    }

    function JobPanel({ jobId }) {
      const [job, setJob] = React.useState(null);
      const [error, setError] = React.useState("");
      React.useEffect(() => {
        if (!jobId) return undefined;
        let cancelled = false;
        const tick = async () => {
          try {
            const payload = await api(`/jobs/${encodeURIComponent(jobId)}`);
            if (!cancelled) setJob(payload);
          } catch (exc) {
            if (!cancelled) setError(String(exc.message || exc));
          }
        };
        tick();
        const timer = setInterval(tick, 1500);
        return () => {
          cancelled = true;
          clearInterval(timer);
        };
      }, [jobId]);
      if (!jobId) return null;
      return h(
        "div",
        { className: "cm-console__section" },
        h(
          "div",
          { className: "cm-console__row" },
          h("h4", null, `Job ${jobId}`),
          h(
            "span",
            { className: "cm-console__status", "data-status": statusClass(job?.status) },
            job?.status || "starting",
          ),
        ),
        error ? h("div", { className: "cm-console__error" }, error) : null,
        h("pre", { className: "cm-console__pre" }, job?.log || ""),
      );
    }

    class ConsoleErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }

      static getDerivedStateFromError(error) {
        return { error };
      }

      componentDidCatch(error, info) {
        console.error("component-method-console: Pipeline render failed", error, info);
      }

      render() {
        if (this.state.error) {
          return h(
            "div",
            { className: "cm-console" },
            h("div", { className: "cm-console__title" }, "Component Method UI error"),
            h(
              "pre",
              { className: "cm-console__pre" },
              String((this.state.error && this.state.error.stack) || this.state.error),
            ),
          );
        }
        return this.props.children;
      }
    }

    function PipelineBodySafe(props) {
      return h(ConsoleErrorBoundary, null, h(PipelineBody, props));
    }

    function PipelineBody() {
      if (typeof window !== "undefined" && !window.__CM_CONSOLE_RENDERED__) {
        window.__CM_CONSOLE_RENDERED__ = true;
        console.info("component-method-console: PipelineBody rendered");
      }
      const [tasks, setTasks] = React.useState([]);
      const [selected, setSelected] = React.useState(null);
      const [detail, setDetail] = React.useState(null);
      const [error, setError] = React.useState("");
      const [jobId, setJobId] = React.useState(null);

      const refresh = React.useCallback(async () => {
        setError("");
        try {
          const payload = await api("/tasks");
          setTasks(payload.tasks || []);
          setSelected((current) => current || payload.tasks?.[0]?.taskId || null);
        } catch (exc) {
          setError(String(exc.message || exc));
        }
      }, []);

      React.useEffect(() => {
        refresh();
      }, [refresh]);

      React.useEffect(() => {
        if (!selected) {
          setDetail(null);
          return;
        }
        let cancelled = false;
        api(`/tasks/${encodeURIComponent(selected)}`)
          .then((payload) => {
            if (!cancelled) setDetail(payload);
          })
          .catch((exc) => {
            if (!cancelled) setError(String(exc.message || exc));
          });
        return () => {
          cancelled = true;
        };
      }, [selected]);

      const runStarted = React.useCallback((id) => {
        setJobId(id);
      }, []);

      return h(
        "div",
        { className: "cm-console" },
        h(
          "div",
          { className: "cm-console__header" },
          h("span", { className: "cm-console__title" }, "Component Method"),
          h(
            "button",
            { type: "button", className: "cm-console__button", onClick: refresh },
            "Refresh",
          ),
        ),
        error ? h("div", { className: "cm-console__error" }, error) : null,
        h(
          "div",
          { className: "cm-console__section" },
          h(
            "div",
            { className: "cm-console__row" },
            h("h4", null, "Tasks"),
            h("span", { className: "cm-console__muted" }, `${tasks.length} task(s)`),
          ),
          tasks.length === 0
            ? h("div", { className: "cm-console__muted" }, "No tasks under COMPONENT_METHOD_RUN_ROOT/tasks.")
            : h(
                "div",
                { className: "cm-console__tasks" },
                ...tasks.map((task) =>
                  h(
                    "button",
                    {
                      key: task.taskId,
                      type: "button",
                      className: "cm-console__task",
                      "data-active": selected === task.taskId,
                      onClick: () => setSelected(task.taskId),
                    },
                    task.taskId,
                  ),
                ),
              ),
        ),
        selected
          ? h(
              "div",
              { className: "cm-console__section" },
              h(
                "div",
                { className: "cm-console__row" },
                h("h4", null, selected),
                h(
                  "span",
                  {
                    className: "cm-console__status",
                    "data-status": statusClass(detail?.status),
                  },
                  detail?.status || "unknown",
                ),
              ),
              h(
                "div",
                { className: "cm-console__muted" },
                `packets=${detail?.packetCount ?? "?"} · components=${detail?.componentCount ?? "?"} · library=${detail?.hasLibrary ? "yes" : "no"}`,
              ),
              detail?.runs?.length
                ? h(
                    "div",
                    { className: "cm-console__runs", style: { marginTop: "8px" } },
                    ...detail.runs.map((run) =>
                      h(
                        "div",
                        { key: run.runId, className: "cm-console__run" },
                        h(
                          "span",
                          {
                            className: "cm-console__status",
                            "data-status": statusClass(run.status),
                          },
                          run.kind,
                        ),
                        h("span", null, run.name),
                        h("span", { className: "cm-console__muted" }, run.status || ""),
                      ),
                    ),
                  )
                : h("div", { className: "cm-console__muted", style: { marginTop: "8px" } }, "No runs yet."),
            )
          : null,
        h(RunForm, { taskId: selected, onStarted: runStarted }),
        h(JobPanel, { jobId }),
        detail?.summary
          ? h(
              "div",
              { className: "cm-console__section" },
              h("h4", null, "Summary"),
              h("pre", { className: "cm-console__pre" }, JSON.stringify(detail.summary, null, 2)),
            )
          : null,
      );
    }

    function resultValue(props) {
      const value = props && (props.value !== undefined ? props.value : props.result);
      if (value && typeof value === "object" && value.value !== undefined) return value.value;
      return value;
    }

    function StageToolView(props) {
      const value = resultValue(props) || {};
      const stage = value.stage ?? (props && props.block && props.block.input && props.block.input.stage);
      const status = value.status ?? (props && props.block && props.block.status);
      return h(
        "div",
        { className: "cm-console__tool" },
        h("div", { className: "cm-console__tool-title" }, `component_run_stage · ${String(stage ?? "?")} · ${String(status ?? "?")}`),
        h("pre", { className: "cm-console__pre" }, JSON.stringify(value, null, 2)),
      );
    }

    function SubmissionToolView(props) {
      const value = resultValue(props) || {};
      const ok = value.ok === true;
      return h(
        "div",
        { className: "cm-console__tool" },
        h(
          "div",
          { className: "cm-console__tool-title" },
          ok ? "submission validated" : `submission rejected${value.error ? `: ${value.error}` : ""}`,
        ),
        h("pre", { className: "cm-console__pre" }, JSON.stringify(value, null, 2)),
      );
    }

    function TurnTail(props) {
      const sessionId = props && props.sessionId;
      const [result, setResult] = React.useState(null);
      React.useEffect(() => {
        if (!sessionId) return undefined;
        let cancelled = false;
        api(`/sessions/${encodeURIComponent(sessionId)}/result`)
          .then((payload) => {
            if (!cancelled) setResult(payload);
          })
          .catch(() => {
            if (!cancelled) setResult(null);
          });
        return () => {
          cancelled = true;
        };
      }, [sessionId]);
      const value = result || resultValue(props);
      if (!value || typeof value !== "object") return null;
      const usage = value.componentUsage !== undefined ? value.componentUsage : value.component_usage;
      if (!value.status && !usage && !value.patch) return null;
      return h(
        "div",
        { className: "cm-console__tool" },
        h(
          "div",
          { className: "cm-console__row" },
          h("span", { className: "cm-console__tool-title" }, "Component Method result"),
          h(
            "span",
            { className: "cm-console__status", "data-status": statusClass(value.status) },
            value.status || "unknown",
          ),
        ),
        value.patch ? h("div", { className: "cm-console__muted" }, String(value.patch)) : null,
        usage
          ? h("div", { className: "cm-console__muted" }, `components: ${Array.isArray(usage) ? usage.length : "recorded"}`)
          : null,
      );
    }

    function RuntimeSettings() {
      const [runtime, setRuntime] = React.useState(null);
      const [error, setError] = React.useState("");
      React.useEffect(() => {
        api("/runtime")
          .then(setRuntime)
          .catch((exc) => setError(String(exc.message || exc)));
      }, []);
      return h(
        "section",
        null,
        h("h3", null, "Component Method Runtime"),
        error ? h("div", { className: "cm-console__error" }, error) : null,
        h("pre", { className: "cm-console__pre" }, JSON.stringify(runtime, null, 2)),
      );
    }

    function currentSession(ctx) {
      try {
        const mounted = ctx.sidebarRight && ctx.sidebarRight.mounted;
        if (mounted && typeof mounted.getSnapshot === "function") {
          return mounted.getSnapshot();
        }
      } catch (error) {
        console.debug("component-method-console: read mounted session failed", error);
      }
      return undefined;
    }

    async function ensureSession(ctx) {
      if (currentSession(ctx) !== undefined) return;
      if (!ctx.sessions || typeof ctx.sessions.create !== "function") return;
      try {
        const sessionId = await ctx.sessions.create({});
        if (sessionId && ctx.uiWorkspace && typeof ctx.uiWorkspace.openSession === "function") {
          ctx.uiWorkspace.openSession(sessionId);
        }
      } catch (error) {
        console.debug("component-method-console: create session failed", error);
      }
    }

    function openPipeline(ctx) {
      const sidebar = ctx.sidebarRight;
      const layout = ctx.layout;
      // The right panel must be shown before its session view mounts and
      // creates the sidebar store.  The welcome screen has no session at all,
      // so create one there before retrying; the seat then adopts the store.
      try {
        if (layout && typeof layout.openRightbar === "function") {
          layout.openRightbar(true, false);
        }
      } catch (error) {
        console.debug("component-method-console: openRightbar failed", error);
      }

      let attempts = 0;
      let createdSession = false;
      const attempt = async () => {
        attempts += 1;
        if (!createdSession && currentSession(ctx) === undefined) {
          createdSession = true;
          await ensureSession(ctx);
          if (attempts < 12) setTimeout(() => void attempt(), 120);
          return;
        }
        try {
          const target = typeof sidebar.commandTarget === "function" ? sidebar.commandTarget() : undefined;
          if (target !== undefined) {
            if (!sidebar.isExpanded()) sidebar.toggleExpanded();
            sidebar.openTabFromTarget(CONSOLE_KIND, target);
            return;
          }
        } catch (error) {
          console.debug("component-method-console: command target failed", error);
        }
        try {
          const sessionId =
            sidebar.mounted && typeof sidebar.mounted.getSnapshot === "function"
              ? sidebar.mounted.getSnapshot()
              : undefined;
          if (sessionId !== undefined && typeof sidebar.openTabIn === "function") {
            sidebar.openTabIn(sessionId, CONSOLE_KIND, {});
          } else {
            sidebar.openTab(CONSOLE_KIND, {});
          }
          if (!sidebar.isExpanded()) sidebar.toggleExpanded();
          return;
        } catch (error) {
          console.debug("component-method-console: open tab failed", error);
        }
        if (attempts < 12) {
          setTimeout(() => void attempt(), 80);
        }
      };
      void attempt();
    }

    function apply(ctx) {
      ensureStyles();

      ctx.effect(
        () =>
          ctx.sidebarRightTabs.register({
            id: CONSOLE_ID,
            kind: CONSOLE_KIND,
            priority: "builtin",
            title: () => "Pipeline",
            guide: [{ id: "pipeline", commandId: "component-method.pipeline" }],
          }),
        "component-method-console: tab type",
      );

      for (const key of [CONSOLE_ID, CONSOLE_KIND]) {
        ctx.effect(
          () =>
            ctx.slots.inject("sidebar.right.pane.tab", () =>
              ctx.slots.register(
                {
                  name: "sidebar.right.pane.tab",
                  key,
                  locale: CONSOLE_NS,
                },
                PipelineBodySafe,
              ),
            ),
          `component-method-console: tab body ${key}`,
        );
      }

      for (const key of [CONSOLE_ID, CONSOLE_KIND]) {
        ctx.effect(
          () =>
            ctx.slots.inject("sidebar.right.pane.tab.title", () =>
              ctx.slots.register(
                {
                  name: "sidebar.right.pane.tab.title",
                  key,
                },
                PipelineTitle,
              ),
            ),
          `component-method-console: tab title ${key}`,
        );
      }

      ctx.effect(
        () =>
          ctx.slots.inject("sidebar.footer.action", () =>
            ctx.slots.register(
              {
                name: "sidebar.footer.action",
                id: CONSOLE_ID,
                locale: CONSOLE_NS,
                inject: () => ({
                  open: () => openPipeline(ctx),
                }),
              },
              ConsoleFooterButton,
            ),
          ),
        "component-method-console: footer",
      );

      ctx.effect(
        () =>
          ctx.slots.inject("tool.call.toolview", () =>
            ctx.slots.register(
              {
                name: "tool.call.toolview",
                key: "component_run_stage",
                locale: CONSOLE_NS,
              },
              StageToolView,
            ),
          ),
        "component-method-console: stage view",
      );

      ctx.effect(
        () =>
          ctx.slots.inject("tool.call.toolview", () =>
            ctx.slots.register(
              {
                name: "tool.call.toolview",
                key: "component_check_submission",
                locale: CONSOLE_NS,
              },
              SubmissionToolView,
            ),
          ),
        "component-method-console: submission view",
      );

      ctx.effect(
        () =>
          ctx.slots.inject("conversation.chat.turnTail", () =>
            ctx.slots.register(
              {
                name: "conversation.chat.turnTail",
                id: "component-method-result",
                locale: CONSOLE_NS,
                inject: (sessionId) => ({ sessionId }),
              },
              TurnTail,
            ),
          ),
        "component-method-console: turn tail",
      );

      ctx.inject(["shortcuts"], (shortcutCtx) => {
        shortcutCtx.effect(
          () =>
            shortcutCtx.shortcuts.register({
              id: "component-method.pipeline",
              label: () => "Pipeline",
              aliases: ["pipeline", "component method", "components"],
              defaults: {
                "web:linux": { code: "KeyM", modifiers: ["primary", "alt"] },
                "web:macos": { code: "KeyM", modifiers: ["primary", "alt"] },
                "web:windows": { code: "KeyM", modifiers: ["primary", "alt"] },
              },
              regions: ["page", "editable", "terminal"],
              modals: [],
              resolve: () => ({
                status: "handled",
                run: () => openPipeline(ctx),
              }),
            }),
          "component-method-console: shortcut",
        );
      });

      ctx.effect(
        () =>
          ctx.slots.inject("settings.section", () =>
            ctx.slots.register(
              {
                name: "settings.section",
                id: "component-method-runtime",
                order: 90,
                label: () => "Component Method",
                locale: CONSOLE_NS,
              },
              RuntimeSettings,
            ),
          ),
        "component-method-console: settings",
      );
    }

    const inject = [
      "slots",
      "locale",
      "layout",
      "sidebarRightTabs",
      "sidebarRight",
      "sessions",
      "uiWorkspace",
    ];

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});