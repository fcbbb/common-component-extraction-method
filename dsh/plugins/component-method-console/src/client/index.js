/**
 * Component Method library — DSH browser half.
 *
 * The left sidebar gets one global entry (共性组件).  Selecting it swaps the
 * main panel to a Chinese component-library browser.  This is not the old
 * session-scoped "Pipeline" right-sidebar tab.
 */

window.__ModuleLoader__.load({
  id: "@component-method/dsh-console",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    const React = require("react");
    const h = React.createElement;

    const PANEL_ID = "component-library";
    const NS = "component-method-library";
    const API = "/component-method/api";

    function ensureStyles() {
      if (typeof document === "undefined") return;
      if (document.getElementById("cm-library-style")) return;
      const style = document.createElement("style");
      style.id = "cm-library-style";
      style.textContent = `
        .cm-library {
          --cm-gap: 14px;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: var(--cm-gap);
          height: 100%;
          min-height: 0;
          overflow: auto;
          padding: 18px 22px 28px;
          color: var(--dsw-alias-label-primary, #1f2328);
          background: var(--dsw-alias-bg-base, transparent);
          font: 13px/1.5 var(--dsw-font-sans, system-ui, -apple-system, "Segoe UI", sans-serif);
        }
        .cm-library__header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
        }
        .cm-library__title {
          margin: 0;
          font-size: 20px;
          line-height: 28px;
          font-weight: 650;
          letter-spacing: .01em;
        }
        .cm-library__subtitle {
          margin: 3px 0 0;
          color: var(--dsw-alias-label-tertiary, #6b7280);
          font-size: 12px;
        }
        .cm-library__actions { display: flex; gap: 8px; align-items: center; }
        .cm-library__button {
          font: inherit;
          color: inherit;
          background: var(--dsw-alias-bg-l2, rgba(127,127,127,.10));
          border: .5px solid var(--dsw-alias-border-l1, rgba(127,127,127,.35));
          border-radius: 7px;
          padding: 6px 11px;
          cursor: pointer;
        }
        .cm-library__button:hover { background: var(--dsw-alias-bg-l3, rgba(127,127,127,.18)); }
        .cm-library__button[data-primary="true"] {
          color: var(--dsw-alias-state-business-primary, #1d4ed8);
          border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #1d4ed8) 45%, transparent);
        }
        .cm-library__stats {
          display: grid;
          grid-template-columns: repeat(3, minmax(120px, 1fr));
          gap: 10px;
        }
        .cm-library__stat {
          border: .5px solid var(--dsw-alias-border-l1, rgba(127,127,127,.35));
          border-radius: 9px;
          padding: 10px 12px;
          background: var(--dsw-alias-bg-l2, rgba(127,127,127,.05));
        }
        .cm-library__stat-value { font-size: 22px; line-height: 26px; font-weight: 650; }
        .cm-library__stat-label {
          margin-top: 2px;
          color: var(--dsw-alias-label-tertiary, #6b7280);
          font-size: 11px;
        }
        .cm-library__toolbar {
          display: flex;
          gap: 8px;
          align-items: center;
          flex-wrap: wrap;
        }
        .cm-library__search,
        .cm-library__select {
          font: inherit;
          color: inherit;
          background: var(--dsw-alias-bg-l2, rgba(127,127,127,.08));
          border: .5px solid var(--dsw-alias-border-l1, rgba(127,127,127,.35));
          border-radius: 7px;
          padding: 7px 10px;
          min-height: 32px;
        }
        .cm-library__search { flex: 1 1 320px; min-width: 200px; }
        .cm-library__select { flex: 0 0 auto; max-width: 240px; }
        .cm-library__body {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 16px;
          min-height: 0;
        }
        .cm-library__body[data-detail="true"] {
          grid-template-columns: minmax(0, 1fr) minmax(320px, 42%);
          align-items: start;
        }
        .cm-library__list { min-width: 0; display: flex; flex-direction: column; gap: 18px; }
        .cm-library__group { min-width: 0; }
        .cm-library__group-head {
          display: flex;
          align-items: baseline;
          gap: 8px;
          margin: 0 0 8px;
          flex-wrap: wrap;
        }
        .cm-library__group-title {
          font-weight: 600;
          font-size: 13px;
          overflow-wrap: anywhere;
        }
        .cm-library__group-meta {
          color: var(--dsw-alias-label-tertiary, #6b7280);
          font-size: 11px;
        }
        .cm-library__grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
          gap: 9px;
        }
        .cm-library__card {
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
          text-align: left;
          font: inherit;
          color: inherit;
          background: var(--dsw-alias-bg-l2, rgba(127,127,127,.05));
          border: .5px solid var(--dsw-alias-border-l1, rgba(127,127,127,.32));
          border-radius: 9px;
          padding: 10px 11px;
          cursor: pointer;
        }
        .cm-library__card:hover { background: var(--dsw-alias-bg-l3, rgba(127,127,127,.13)); }
        .cm-library__card[data-active="true"] {
          border-color: var(--dsw-alias-state-business-primary, #1d4ed8);
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-business-primary, #1d4ed8) 35%, transparent);
        }
        .cm-library__card-title {
          font-weight: 600;
          font-size: 13px;
          line-height: 1.4;
          overflow-wrap: anywhere;
        }
        .cm-library__card-excerpt {
          margin: 0;
          color: var(--dsw-alias-label-secondary, #4b5563);
          font-size: 12px;
          display: -webkit-box;
          -webkit-line-clamp: 3;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .cm-library__badges { display: flex; gap: 4px; flex-wrap: wrap; }
        .cm-library__badge {
          border-radius: 999px;
          padding: 1px 7px;
          font-size: 10px;
          line-height: 16px;
          background: var(--dsw-alias-bg-l3, rgba(127,127,127,.16));
          color: var(--dsw-alias-label-secondary, #4b5563);
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .cm-library__badge[data-tone="selected"] {
          color: var(--dsw-alias-state-success-primary, #15803d);
          background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 12%, transparent);
        }
        .cm-library__badge[data-tone="kind"] {
          color: var(--dsw-alias-state-business-primary, #1d4ed8);
          background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #1d4ed8) 11%, transparent);
        }
        .cm-library__badge[data-tone="unpublished"] {
          color: var(--dsw-alias-state-warning-primary, #b45309);
          background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #b45309) 13%, transparent);
        }
        .cm-library__meta {
          color: var(--dsw-alias-label-tertiary, #6b7280);
          font-size: 10px;
          overflow-wrap: anywhere;
        }
        .cm-library__detail {
          position: sticky;
          top: 0;
          border: .5px solid var(--dsw-alias-border-l1, rgba(127,127,127,.35));
          border-radius: 10px;
          background: var(--dsw-alias-bg-l2, rgba(127,127,127,.05));
          padding: 13px;
          max-height: calc(100vh - 150px);
          overflow: auto;
        }
        .cm-library__detail-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 8px;
        }
        .cm-library__detail-title {
          margin: 0;
          font-size: 15px;
          line-height: 1.4;
          font-weight: 650;
          overflow-wrap: anywhere;
        }
        .cm-library__close {
          flex: none;
          border: none;
          background: transparent;
          color: var(--dsw-alias-label-tertiary, #6b7280);
          cursor: pointer;
          font-size: 18px;
          line-height: 18px;
          padding: 0 2px;
        }
        .cm-library__section { margin-top: 12px; }
        .cm-library__section-title {
          margin: 0 0 5px;
          font-size: 11px;
          font-weight: 650;
          letter-spacing: .04em;
          color: var(--dsw-alias-label-tertiary, #6b7280);
        }
        .cm-library__section p,
        .cm-library__section ul {
          margin: 0;
          color: var(--dsw-alias-label-secondary, #4b5563);
          font-size: 12px;
          overflow-wrap: anywhere;
        }
        .cm-library__section ul { padding-left: 18px; }
        .cm-library__section li { margin: 3px 0; }
        .cm-library__pre {
          margin: 0;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          font: 11px/1.45 var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
          color: var(--dsw-alias-label-secondary, #4b5563);
          max-height: 320px;
          overflow: auto;
        }
        .cm-library__empty {
          border: 1px dashed var(--dsw-alias-border-l1, rgba(127,127,127,.45));
          border-radius: 10px;
          padding: 24px;
          text-align: center;
          color: var(--dsw-alias-label-secondary, #4b5563);
        }
        .cm-library__empty h3 { margin: 0 0 8px; font-size: 15px; color: inherit; }
        .cm-library__empty p { margin: 6px 0; }
        .cm-library__empty pre {
          text-align: left;
          display: inline-block;
          max-width: 100%;
          margin: 10px auto;
          padding: 9px 11px;
          border-radius: 7px;
          background: var(--dsw-alias-bg-l2, rgba(127,127,127,.08));
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          font: 11px/1.45 var(--dsw-font-mono, ui-monospace, monospace);
        }
        .cm-library__error {
          color: var(--dsw-alias-state-error-primary, #b91c1c);
          white-space: pre-wrap;
          font-size: 12px;
        }
        .cm-library__loading { color: var(--dsw-alias-label-tertiary, #6b7280); padding: 8px 0; }
        .cm-tool {
          border: .5px solid var(--dsw-alias-border-l1, rgba(127,127,127,.35));
          border-radius: 8px;
          padding: 8px;
          background: var(--dsw-alias-bg-l2, rgba(127,127,127,.06));
        }
        .cm-tool__title { font-weight: 600; margin-bottom: 4px; }
        .cm-tool__pre {
          margin: 0;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          font: 11px/1.4 var(--dsw-font-mono, ui-monospace, monospace);
          max-height: 260px;
          overflow: auto;
        }
        .cm-tool__error { color: var(--dsw-alias-state-error-primary, #b91c1c); white-space: pre-wrap; }
        @media (max-width: 980px) {
          .cm-library { padding: 14px 14px 22px; }
          .cm-library__body[data-detail="true"] { grid-template-columns: minmax(0, 1fr); }
          .cm-library__detail { position: static; max-height: none; }
          .cm-library__stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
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

    function shortDate(value) {
      if (typeof value !== "string" || !value) return "";
      return value.replace("T", " ").replace(/(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/, "");
    }

    function LibraryIcon({ size }) {
      const edge = size || 18;
      return h(
        "svg",
        {
          width: edge,
          height: edge,
          viewBox: "0 0 24 24",
          fill: "none",
          "aria-hidden": "true",
        },
        h("path", {
          d: "M12 3.2 3.4 7.6 12 12l8.6-4.4L12 3.2Z",
          stroke: "currentColor",
          strokeWidth: 1.6,
          strokeLinejoin: "round",
        }),
        h("path", {
          d: "M3.4 12 12 16.4 20.6 12",
          stroke: "currentColor",
          strokeWidth: 1.6,
          strokeLinejoin: "round",
        }),
        h("path", {
          d: "M3.4 16.4 12 20.8l8.6-4.4",
          stroke: "currentColor",
          strokeWidth: 1.6,
          strokeLinejoin: "round",
        }),
      );
    }

    function badge(text, tone) {
      if (!text) return null;
      return h(
        "span",
        { className: "cm-library__badge", "data-tone": tone || "", title: String(text) },
        String(text),
      );
    }

    function DetailSection({ title, value }) {
      if (value === null || value === undefined || value === "") return null;
      let body;
      if (Array.isArray(value)) {
        body = h(
          "ul",
          null,
          ...value.map((item, index) =>
            h(
              "li",
              { key: index },
              typeof item === "string" ? item : JSON.stringify(item, null, 2),
            ),
          ),
        );
      } else if (typeof value === "object") {
        body = h("pre", { className: "cm-library__pre" }, JSON.stringify(value, null, 2));
      } else {
        body = h("p", null, String(value));
      }
      return h(
        "div",
        { className: "cm-library__section" },
        h("h4", { className: "cm-library__section-title" }, title),
        body,
      );
    }

    function ComponentDetail({ selection, onClose }) {
      const [detail, setDetail] = React.useState(null);
      const [error, setError] = React.useState("");
      React.useEffect(() => {
        if (!selection) return undefined;
        let cancelled = false;
        setDetail(null);
        setError("");
        api(
          `/components/${encodeURIComponent(selection.taskId)}/${encodeURIComponent(selection.bundleId)}`,
        )
          .then((payload) => {
            if (!cancelled) setDetail(payload);
          })
          .catch((exc) => {
            if (!cancelled) setError(String(exc.message || exc));
          });
        return () => {
          cancelled = true;
        };
      }, [selection]);

      if (!selection) return null;
      const metadata = detail?.metadata || {};
      return h(
        "aside",
        { className: "cm-library__detail" },
        h(
          "div",
          { className: "cm-library__detail-head" },
          h(
            "h3",
            { className: "cm-library__detail-title" },
            detail?.title || selection.bundleId,
          ),
          h(
            "button",
            { type: "button", className: "cm-library__close", onClick: onClose, title: "关闭" },
            "×",
          ),
        ),
        h(
          "div",
          { className: "cm-library__badges", style: { marginTop: "6px" } },
          badge(detail?.kind || metadata.kind, "kind"),
          badge(detail?.capability || metadata.capability),
          badge(detail?.language || metadata.language),
          detail?.selected ? badge("已选用于任务", "selected") : null,
          detail?.published === false ? badge("未发布", "unpublished") : null,
        ),
        h(
          "div",
          { className: "cm-library__meta", style: { marginTop: "6px" } },
          `任务：${selection.taskId}`,
        ),
        error ? h("div", { className: "cm-library__error" }, error) : null,
        !detail && !error ? h("div", { className: "cm-library__loading" }, "正在读取组件详情…") : null,
        detail
          ? h(
              React.Fragment,
              null,
              h(DetailSection, { title: "适用场景", value: metadata.when_to_use }),
              h(DetailSection, { title: "能力边界", value: metadata.boundary }),
              h(DetailSection, { title: "验证方式", value: metadata.verification }),
              h(DetailSection, { title: "映射规则", value: metadata.mapping_rules }),
              h(DetailSection, { title: "语义变化", value: metadata.semantic_deltas }),
              h(DetailSection, { title: "注意事项", value: metadata.pitfalls }),
              h(DetailSection, { title: "使用步骤", value: metadata.procedure }),
              h(DetailSection, { title: "适用范围", value: metadata.applicability }),
              h(DetailSection, { title: "来源", value: metadata.provenance }),
              h(DetailSection, { title: "审核", value: metadata.review }),
              h(DetailSection, { title: "证据", value: metadata.evidence }),
              detail.readme?.content
                ? h(
                    "div",
                    { className: "cm-library__section" },
                    h("h4", { className: "cm-library__section-title" }, "README"),
                    h("pre", { className: "cm-library__pre" }, detail.readme.content),
                  )
                : null,
            )
          : null,
      );
    }

    function ComponentLibraryPage() {
      const [data, setData] = React.useState(null);
      const [error, setError] = React.useState("");
      const [loading, setLoading] = React.useState(true);
      const [query, setQuery] = React.useState("");
      const [capability, setCapability] = React.useState("");
      const [selection, setSelection] = React.useState(null);

      const refresh = React.useCallback(async () => {
        setLoading(true);
        setError("");
        try {
          const payload = await api("/components");
          setData(payload);
        } catch (exc) {
          setError(String(exc.message || exc));
        } finally {
          setLoading(false);
        }
      }, []);

      React.useEffect(() => {
        refresh();
      }, [refresh]);

      const components = data?.components || [];
      const capabilities = React.useMemo(() => {
        const values = new Set();
        for (const row of components) {
          if (row.capability) values.add(String(row.capability));
        }
        return [...values].sort((left, right) => left.localeCompare(right));
      }, [components]);

      const filtered = React.useMemo(() => {
        const needle = query.trim().toLowerCase();
        return components.filter((row) => {
          if (capability && String(row.capability || "") !== capability) return false;
          if (!needle) return true;
          const provenance = row.provenance || {};
          const haystack = [
            row.title,
            row.summary,
            row.whenToUse,
            row.taskId,
            row.bundleId,
            row.kind,
            row.capability,
            row.language,
            ...(Array.isArray(provenance.projects) ? provenance.projects : []),
            ...(Array.isArray(provenance.task_ids) ? provenance.task_ids : []),
          ]
            .filter(Boolean)
            .join("\n")
            .toLowerCase();
          return haystack.includes(needle);
        });
      }, [components, query, capability]);

      const grouped = React.useMemo(() => {
        const order = new Map((data?.tasks || []).map((task, index) => [task.taskId, index]));
        const groups = new Map();
        for (const row of filtered) {
          if (!groups.has(row.taskId)) groups.set(row.taskId, []);
          groups.get(row.taskId).push(row);
        }
        return [...groups.entries()].sort(
          (left, right) => (order.get(left[0]) ?? 9999) - (order.get(right[0]) ?? 9999),
        );
      }, [filtered, data]);

      const taskMeta = React.useMemo(() => {
        const map = new Map();
        for (const task of data?.tasks || []) map.set(task.taskId, task);
        return map;
      }, [data]);

      const withComponents = (data?.tasks || []).filter((task) => task.count > 0).length;

      return h(
        "div",
        { className: "cm-library" },
        h(
          "div",
          { className: "cm-library__header" },
          h(
            "div",
            null,
            h("h1", { className: "cm-library__title" }, "共性组件"),
            h(
              "p",
              { className: "cm-library__subtitle" },
              `从 ${withComponents} 个任务提取，共 ${data?.total ?? 0} 个组件`,
            ),
          ),
          h(
            "div",
            { className: "cm-library__actions" },
            h(
              "button",
              {
                type: "button",
                className: "cm-library__button",
                "data-primary": "true",
                onClick: refresh,
              },
              loading ? "读取中…" : "刷新",
            ),
          ),
        ),
        h(
          "div",
          { className: "cm-library__stats" },
          h(
            "div",
            { className: "cm-library__stat" },
            h("div", { className: "cm-library__stat-value" }, String(data?.total ?? 0)),
            h("div", { className: "cm-library__stat-label" }, "组件总数"),
          ),
          h(
            "div",
            { className: "cm-library__stat" },
            h("div", { className: "cm-library__stat-value" }, String(withComponents)),
            h("div", { className: "cm-library__stat-label" }, "来源任务"),
          ),
          h(
            "div",
            { className: "cm-library__stat" },
            h("div", { className: "cm-library__stat-value" }, String(capabilities.length)),
            h("div", { className: "cm-library__stat-label" }, "能力类型"),
          ),
        ),
        h(
          "div",
          { className: "cm-library__toolbar" },
          h("input", {
            className: "cm-library__search",
            type: "search",
            value: query,
            placeholder: "搜索组件名称、适用场景、任务或能力…",
            onChange: (event) => setQuery(event.target.value),
          }),
          h(
            "select",
            {
              className: "cm-library__select",
              value: capability,
              onChange: (event) => setCapability(event.target.value),
            },
            h("option", { value: "" }, "全部能力"),
            ...capabilities.map((value) => h("option", { key: value, value }, value)),
          ),
          h(
            "span",
            { className: "cm-library__group-meta" },
            `显示 ${filtered.length} / ${components.length}`,
          ),
        ),
        error ? h("div", { className: "cm-library__error" }, `读取失败：${error}`) : null,
        loading && !data ? h("div", { className: "cm-library__loading" }, "正在读取组件库…") : null,
        data && components.length === 0
          ? h(
              "div",
              { className: "cm-library__empty" },
              h("h3", null, "还没有可展示的共性组件"),
              h(
                "p",
                null,
                "组件页读取每个任务 outputs/full_library/ 下的 manifest.json；没有 manifest 时也会扫描子目录里的 component.json。当前运行根目录下还没有找到组件。",
              ),
              h(
                "pre",
                null,
                `运行根目录：${data.runRoot || "未配置"}\n任务目录：tasks/<taskId>/outputs/full_library/manifest.json\n或：tasks/<taskId>/outputs/full_library/<bundleId>/component.json`,
              ),
              h(
                "p",
                null,
                "在终端完成 prepare、build、audit、publish 后，点上方“刷新”。",
              ),
            )
          : null,
        data && components.length > 0 && filtered.length === 0
          ? h("div", { className: "cm-library__empty" }, h("p", null, "没有匹配的组件。"))
          : null,
        h(
          "div",
          { className: "cm-library__body", "data-detail": selection ? "true" : "false" },
          h(
            "div",
            { className: "cm-library__list" },
            ...grouped.map(([taskId, rows]) => {
              const meta = taskMeta.get(taskId) || {};
              return h(
                "section",
                { className: "cm-library__group", key: taskId },
                h(
                  "div",
                  { className: "cm-library__group-head" },
                  h("span", { className: "cm-library__group-title" }, taskId),
                  h(
                    "span",
                    { className: "cm-library__group-meta" },
                    `${rows.length} 个组件` +
                      (meta.published === false ? " · 未发布" : "") +
                      (meta.status ? ` · ${meta.status}` : "") +
                      (meta.generatedAt ? ` · ${shortDate(meta.generatedAt)}` : ""),
                  ),
                ),
                h(
                  "div",
                  { className: "cm-library__grid" },
                  ...rows.map((row) =>
                    h(
                      "button",
                      {
                        key: `${row.taskId}/${row.bundleId}`,
                        type: "button",
                        className: "cm-library__card",
                        "data-active":
                          selection &&
                          selection.taskId === row.taskId &&
                          selection.bundleId === row.bundleId,
                        onClick: () =>
                          setSelection({ taskId: row.taskId, bundleId: row.bundleId }),
                      },
                      h("div", { className: "cm-library__card-title" }, row.title),
                      h(
                        "div",
                        { className: "cm-library__badges" },
                        badge(row.kind, "kind"),
                        badge(row.capability),
                        badge(row.language),
                        row.selected ? badge("已选", "selected") : null,
                        row.published === false ? badge("未发布", "unpublished") : null,
                      ),
                      h(
                        "p",
                        { className: "cm-library__card-excerpt" },
                        row.summary || row.whenToUse || "暂无摘要",
                      ),
                      h(
                        "div",
                        { className: "cm-library__meta" },
                        row.taskId,
                      ),
                    ),
                  ),
                ),
              );
            }),
          ),
          h(ComponentDetail, {
            selection,
            onClose: () => setSelection(null),
          }),
        ),
      );
    }

    class LibraryErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }

      static getDerivedStateFromError(error) {
        return { error };
      }

      componentDidCatch(error, info) {
        console.error("component-method-console: 共性组件页面渲染失败", error, info);
      }

      render() {
        if (this.state.error) {
          return h(
            "div",
            { className: "cm-library" },
            h("div", { className: "cm-library__title" }, "共性组件页面渲染失败"),
            h(
              "pre",
              { className: "cm-library__pre" },
              String((this.state.error && this.state.error.stack) || this.state.error),
            ),
          );
        }
        return this.props.children;
      }
    }

    function LibraryPageSafe() {
      return h(LibraryErrorBoundary, null, h(ComponentLibraryPage));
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
        { className: "cm-tool" },
        h(
          "div",
          { className: "cm-tool__title" },
          `共性组件阶段 · ${String(stage ?? "?")} · ${String(status ?? "?")}`,
        ),
        h("pre", { className: "cm-tool__pre" }, JSON.stringify(value, null, 2)),
      );
    }

    function SubmissionToolView(props) {
      const value = resultValue(props) || {};
      const ok = value.ok === true;
      return h(
        "div",
        { className: "cm-tool" },
        h(
          "div",
          { className: "cm-tool__title" },
          ok ? "提交已通过校验" : `提交被拒绝${value.error ? `：${value.error}` : ""}`,
        ),
        h("pre", { className: "cm-tool__pre" }, JSON.stringify(value, null, 2)),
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
        { className: "cm-tool" },
        h(
          "div",
          { className: "cm-library__badges" },
          h("span", { className: "cm-tool__title" }, "共性组件结果"),
          h(
            "span",
            { className: "cm-library__badge", "data-tone": statusClass(value.status) },
            value.status || "未知",
          ),
        ),
        value.patch ? h("div", { className: "cm-library__meta" }, String(value.patch)) : null,
        usage
          ? h(
              "div",
              { className: "cm-library__meta" },
              `使用组件：${Array.isArray(usage) ? usage.length : "已记录"}`,
            )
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
        h("h3", null, "共性组件运行时"),
        error ? h("div", { className: "cm-tool__error" }, error) : null,
        h("pre", { className: "cm-tool__pre" }, JSON.stringify(runtime, null, 2)),
      );
    }

    function apply(ctx) {
      ensureStyles();

      ctx.effect(
        () =>
          ctx.slots.inject("main", () =>
            ctx.slots.register(
              {
                name: "main",
                key: PANEL_ID,
                locale: NS,
              },
              LibraryPageSafe,
            ),
          ),
        "component-method-console: 共性组件主页面",
      );

      ctx.effect(
        () =>
          ctx.slots.inject("sidebar.panellist", () =>
            ctx.slots.register(
              {
                name: "sidebar.panellist",
                id: PANEL_ID,
                order: 20,
                label: () => "共性组件",
                locale: NS,
              },
              LibraryIcon,
            ),
          ),
        "component-method-console: 共性组件左侧入口",
      );

      ctx.effect(
        () =>
          ctx.slots.inject("tool.call.toolview", () =>
            ctx.slots.register(
              {
                name: "tool.call.toolview",
                key: "component_run_stage",
                locale: NS,
              },
              StageToolView,
            ),
          ),
        "component-method-console: 阶段工具卡片",
      );

      ctx.effect(
        () =>
          ctx.slots.inject("tool.call.toolview", () =>
            ctx.slots.register(
              {
                name: "tool.call.toolview",
                key: "component_check_submission",
                locale: NS,
              },
              SubmissionToolView,
            ),
          ),
        "component-method-console: 提交工具卡片",
      );

      ctx.effect(
        () =>
          ctx.slots.inject("conversation.chat.turnTail", () =>
            ctx.slots.register(
              {
                name: "conversation.chat.turnTail",
                id: "component-method-result",
                locale: NS,
                inject: (sessionId) => ({ sessionId }),
              },
              TurnTail,
            ),
          ),
        "component-method-console: 回合结果卡片",
      );

      ctx.effect(
        () =>
          ctx.slots.inject("settings.section", () =>
            ctx.slots.register(
              {
                name: "settings.section",
                id: "component-method-runtime",
                order: 90,
                label: () => "共性组件",
                locale: NS,
              },
              RuntimeSettings,
            ),
          ),
        "component-method-console: 运行时设置",
      );
    }

    const inject = ["slots", "locale"];

    exports.apply = apply;
    exports.inject = inject;
    exports.PANEL_ID = PANEL_ID;
    return module.exports;
  },
});
