# session-band

A Claude Code mod: one row of controls above the prompt in the Claude desktop app's Code tab.

![session-band above the prompt box: pinned session, Opus and High selected, Fable, Sonnet, other effort levels and Ultracode](docs/session-band.png)

| Control | What it does |
| --- | --- |
| Pin | Pins or unpins the session in the sidebar |
| Envelope | Marks the session unread (closed envelope with a blue dot) or read (open envelope); follows the sidebar once you open the session again |
| `Opus \| Fable \| Sonnet` | Switches the session's model from its next request |
| `Low \| Medium \| High \| Extra \| Max` | Sets the session's effort level |
| `Ultracode` | Turns ultracode on or off for the session (`/effort ultracode`, `/effort ultracode off`) |
| `Fast` | Turns fast mode on or off; shown only when the app reports that the session can serve it |

Each control updates at once and rolls back with a notice when the app refuses the change. The app may ask once before it changes a session's model, effort or fast mode. When the app no longer offers a model id the band knows, the band switches to the newest id of the same family that the app lists.

The row follows the session: it shows the session's pin, unread, model and effort as soon as it is drawn, and changes made anywhere else (the sidebar, the app's model picker) show within about 3 seconds. A value you press here holds until the app reports it, or for at most a minute. The row reads the app over MCP, so polling runs no tool-call or permission hooks, and a session polls only once its row is drawn and rests after its last window detaches.

When the prompt box is too narrow for the labels, the radios collapse to icons: crown, feather and note for the models, signal bars for effort, a bolt for ultracode, a gauge for fast mode. A plain terminal shows short letters instead.

Ultracode is per session and starts off; neither the app nor the mod API reports it, so the band follows what `/effort` prints.

## Requirements

- Claude Code 2.1.345 or later with mods on.
- The Claude desktop app: pin, unread, model and effort go through the app's session tools (`ccd_sidebar`, `ccd_session_mgmt`). In a plain terminal session those buttons answer with a notice.
- Model ids are `claude-opus-5-5`, `claude-fable-5-2` and `claude-sonnet-5-5`; edit `MODELS` in `hooks/register.tsx` for others.

## Install

From a shell:

```bash
claude plugin marketplace add Vashkatsi/claude-session-band
claude plugin install session-band@claude-session-band
```

At the prompt of a session, the same two steps are `/plugin marketplace add Vashkatsi/claude-session-band` and `/plugin install session-band@claude-session-band`. A session that is already open picks the mod up after `/reload-plugins`.

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `Vashkatsi/claude-session-band`, then Add plugin.

To update later: `claude plugin marketplace update claude-session-band`, then `claude plugin update session-band@claude-session-band`.

## Development

```bash
claude plugin test .
npm install && npm run typecheck
```

`claude plugin validate .` skips the type check: it needs about 4 GB, past the validator's limit. `npm run typecheck` reads the API declarations in `.claude-plugin/types/`, which Claude Code writes beside the mod when it loads it from this folder; they are not in git, so CI runs the tests and leaves the type check to a local run.

## Releasing

Installed copies update only when the version in `.claude-plugin/plugin.json` changes. Bump it with every change to `hooks/` or `types/`; CI fails a push or pull request that does not.
