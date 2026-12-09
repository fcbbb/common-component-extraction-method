# @component-method/dsh-console

DSH Web console for the Component Method pipeline.  The package has two halves:

| Half | Entry | Purpose |
| --- | --- | --- |
| Host | `src/index.js` | Registers `/component-method/api/*` on the DSH web server; reads run artifacts and can spawn `run_batch`. |
| Client | `src/client/index.js` | Registers the `Pipeline` right-sidebar tab, two business tool views, a turn-tail card, a settings section, and a footer shortcut. |

Both halves ship as plain ESM/classic JavaScript, so the package needs no
build step.  The client half is a normal DSH client bundle: it calls
`window.__ModuleLoader__.load({ id, factory })` and requires only the modules
the DSH shell already provides (`react`, the client UI packages).

## Host API

All routes are same-origin and pass through the DSH browser-trust fence
(`ctx.connection.requestRejection`).

```text
GET  /component-method/api/health
GET  /component-method/api/runtime
GET  /component-method/api/tasks
GET  /component-method/api/tasks/:taskId
GET  /component-method/api/runs
GET  /component-method/api/runs/:runId
GET  /component-method/api/library/:taskId
GET  /component-method/api/library/:taskId/components
POST /component-method/api/runs
GET  /component-method/api/sessions/:sessionId/result
GET  /component-method/api/jobs/:jobId
POST /component-method/api/jobs/:jobId/cancel
```

`POST /runs` accepts:

```json
{
  "taskId": "elastic__curator-1175",
  "blocks": ["prepare", "build"],
  "workers": 1,
  "resume": false
}
```

It spawns the existing `python -m component_method.workflow.run_batch`
entrypoint with an argument list (no shell).  The read routes never spawn
anything.

Environment read by the host half:

- `COMPONENT_METHOD_RUN_ROOT` — where `tasks/<taskId>/...` lives.
- `COMPONENT_DSH_METHOD_ROOT` — repository root used as the subprocess cwd.
- `COMPONENT_DSH_PYTHON_BIN` — Python executable for `POST /runs`.

## Client slots

| Slot | Registration |
| --- | --- |
| `sidebarRightTabs.register` | tab type `component-method` |
| `sidebar.right.pane.tab` | `PipelineBody` |
| `sidebar.right.pane.tab.title` | `PipelineTitle` |
| `sidebar.footer.action` | `CM` shortcut, opens the tab for the active session |
| `tool.call.toolview` | `component_run_stage`, `component_check_submission` |
| `conversation.chat.turnTail` | `component-method-result` |
| `settings.section` | Runtime information |

Open the tab with any of:

- the **`CM`** button in the left sidebar footer;
- the right sidebar **`+`** menu → **Pipeline** (the tab type carries a guide entry);
- the web shortcut **`Ctrl+Alt+M`** (``Cmd+Alt+M`` on macOS).

The tab is session-scoped.  On the welcome screen the `CM` button first tries to
create and open a session; if that fails, create one with the DSH **New session**
control and click `CM` again.

The native DSH session, chat, bash card, and tool tree are untouched.

## Profile

The Web profile is `dsh/profiles/component-method-web/`:

```yaml
bundles: ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app"]
insert:
  - id: component-method-console
    name: '@component-method/dsh-console'
```

Prepare a `DSH_HOME` profile and symlink the repository plugins:

```bash
PATH="$NODE24/bin:$PATH" PYTHONPATH=src \
python3 -m component_method.web_profile \
  --profile component-method-web \
  --dsh-home /tmp/cm-dsh-home
```

Boot the Web UI with the profile:

```bash
DSH_HOME=/tmp/cm-dsh-home \
PATH="$NODE24/bin:$PATH" \
COMPONENT_METHOD_RUN_ROOT=/path/to/work \
node dsh/node_modules/.bin/dsh \
  --profile component-method-web \
  --patch dsh/profiles/component-method-web/cordis.patch.yml \
  --host 127.0.0.1 --port 3080 --no-open
```

`dsh web` rejects wildcard binds; use a concrete local address.

## Verification

Unit tests (host routes and client slot registration):

```bash
cd dsh/plugins/component-method-console
node --test test/*.test.mjs
```

End-to-end, model-free check (boots `dsh web`, checks the shell, the client
bundle, and every read route):

```bash
PATH="$NODE24/bin:$PATH" PYTHONPATH=src \
python3 tools/verify_dsh_console.py
```

The end-to-end script creates a disposable `DSH_HOME` and a fixture run root;
it does not call a model or create a task container.

## Troubleshooting

- **New session fails with `Unknown agent preset: standard`** — the Web
  `standard` preset mounts `tool-ask-user`, which needs the `user-questions`
  service.  Keep `user-questions` enabled in the Web profile; the headless
  profiles disable it, but the Web surface has an interactive answerer.
- **New session fails with a credential error** — `llm-pi-ai` resolves
  `OPENAI_API_KEY` and `OPENAI_BASE_URL` from the process environment.  Start
  with `tools/start_dsh_console.sh`, or export both before `dsh web`.
- **`CM` opens a blank panel** — the tab is session-scoped.  Create or open a
  session first; the button also tries to create one on the welcome screen.
  The client bundle wraps the body in an error boundary, so a render failure
  now shows the stack instead of a blank panel.

## Notes

- DSH must be `0.2.2-rc.1` and Node must be `24.9.0`.
- The client bundle requires the DSH shell to provide `react`,
  `react/jsx-runtime`, and the client UI packages listed in `package.json`
  (`dsh.client.inject`).
- The package is intentionally Web-only; it is not in the headless
  `PLUGIN_PACKAGES` table because it has no `dist/index.js` bundle.
- Adding files to the repository changes the frozen `results/manifest.json`
  membership; refresh the manifest only when publishing a new release.