# session-band

A Claude Code mod: one row of controls above the prompt in the Claude desktop app's Code tab.

![session-band above the prompt box: pinned session, Opus and High selected, Fable, Sonnet, other effort levels and Ultracode](docs/session-band.png)

| Control | What it does |
| --- | --- |
| Pin | Pins or unpins the session in the sidebar |
| Envelope | Marks the session unread (closed envelope with a blue dot) or read (open envelope); follows the sidebar once you open the session again |
| `Opus \| Fable \| Sonnet` | Switches the session's model from its next request |
| `Medium \| High \| Extra \| Max` | Sets the session's effort level |
| `Ultracode` | Turns ultracode on or off for the session (`/effort ultracode`, `/effort ultracode off`) |

Each control updates at once and rolls back with a notice when the app refuses the change. The app may ask once before it changes a session's model or effort.

The row follows the session: it shows the session's pin, unread, model and effort as soon as it is drawn, and changes made anywhere else (the sidebar, the app's model picker) show within about 3 seconds. A value you press here holds until the app reports it, or for at most a minute. The row reads the app over MCP, so polling runs no tool-call or permission hooks, and a session polls only once its row is drawn.

When the prompt box is too narrow for the labels, the radios collapse to icons: crown, feather and note for the models, signal bars for effort, a bolt for ultracode. A plain terminal shows short letters instead.

## Requirements

- Claude Code 2.1.345 or later with mods on.
- The Claude desktop app: pin, unread, model and effort go through the app's session tools (`ccd_sidebar`, `ccd_session_mgmt`). In a plain terminal session those buttons answer with a notice.
- Model ids are `claude-opus-5-5`, `claude-fable-5-2` and `claude-sonnet-5-5`; edit `MODELS` in `hooks/register.tsx` for others.

## Install

At the prompt of a terminal session:

```
/plugin install session-band --marketplace Vashkatsi/claude-session-band
```

Answer `y` to add the marketplace, then pick a scope. From a shell:

```bash
claude plugin install session-band --marketplace Vashkatsi/claude-session-band
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `Vashkatsi/claude-session-band`, then Add plugin.

## Tests

```bash
claude plugin test .
```
