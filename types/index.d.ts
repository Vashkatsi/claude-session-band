export type SessionFacts = { pinned: boolean; unread: boolean; model: string; effort: string; ultracode: boolean }

declare module 'claude-code' {
  interface PluginState {
    'session-band': { facts: Shaped<SessionFacts | null> }
  }
}
