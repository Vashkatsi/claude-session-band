import { expect, test } from 'claude-code/testing'

import { mergeFacts, parseFacts, ultracodeFromEffortOutput } from './register'

const BAND = { plugin: 'session-band', component: 'AbovePrompt', props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 4,
    bodyColumns: 120,
    scroll: { offset: 0, bodyRows: 4 },
    view: {},
  }, } as const

test('parses the app session facts', () => {
  expect(parseFacts('{"pinned":true,"state":"unread","model":"claude-opus-5-5","effort":"high"}')).toEqual({
    pinned: true,
    unread: true,
    model: 'claude-opus-5-5',
    effort: 'high',
    ultracode: false,
  })
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`band buttons call the app tools (${surface})`, async ($, on) => {
    const calls: { tool: string; input: Record<string, unknown> }[] = []
    const session = { pinned: false, state: 'idle', model: 'claude-opus-5-5', effort: 'medium' }
    const commands: string[] = []
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('ui.toast', () => ({ value: undefined }))
    on('settings.read', () => ({ value: { ultracode: false } }))
    on('command.run', (_, e) => {
      commands.push(`/${e.command} ${e.args}`)
      return { text: e.args.endsWith('off') ? 'Ultracode off. Effort stays high.' : 'Ultracode on (this session only)' }
    })
    on('tool.call', (_, e) => {
      const { tool, ...input } = e as unknown as { tool: string } & Record<string, unknown>
      calls.push({ tool, input })
      if (tool === 'mcp__ccd_sidebar__set_pinned') session.pinned = input.pinned === true
      if (tool === 'mcp__ccd_session_mgmt__set_session_model') session.model = String(input.model)
      if (tool === 'mcp__ccd_session_mgmt__set_session_effort') session.effort = String(input.effort)
      return { result: { text: tool.endsWith('get_session') ? JSON.stringify(session) : 'ok' } }
    })

    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...BAND, surface })

    await ui.press({ key: 'pin' })
    expect(session.pinned).toBe(true)

    await ui.press({ key: 'model:fable' })
    await ui.press({ key: 'effort:max' })
    expect(session.model).toBe('claude-fable-5-2')
    expect(session.effort).toBe('max')
    const modelCalls = calls.filter(call => call.tool.endsWith('set_session_model')).length
    await ui.press({ key: 'model:fable' })
    expect(calls.filter(call => call.tool.endsWith('set_session_model')).length).toBe(modelCalls)

    await ui.press({ key: 'ultracode:on' })
    expect(commands).toEqual(['/effort ultracode'])
    await ui.press({ key: 'ultracode:on' })
    expect(commands).toEqual(['/effort ultracode', '/effort ultracode off'])
    await ui.unmount()
  })
}

test('a refresh keeps only the fields the user owns', () => {
  const current = { pinned: false, unread: true, model: 'a', effort: 'high', ultracode: true }
  const loaded = { pinned: true, unread: false, model: 'b', effort: 'max', ultracode: false }
  const userOwned = new Set(['model', 'ultracode'])
  expect(mergeFacts(current, loaded, field => userOwned.has(field))).toEqual({
    pinned: true,
    unread: false,
    model: 'a',
    effort: 'max',
    ultracode: true,
  })
  expect(mergeFacts(null, loaded, () => true)).toEqual(loaded)
})

test('the envelope follows the app: read once the session is idle, unchanged while it works', () => {
  expect(parseFacts('{"state":"idle"}').unread).toBe(false)
  expect(parseFacts('{"state":"unread"}').unread).toBe(true)
  expect(parseFacts('{"state":"working"}').unread).toBeUndefined()
  const current = { pinned: false, unread: true, model: 'a', effort: 'high', ultracode: false }
  const working = { ...current, unread: undefined }
  expect(mergeFacts(current, working, () => false).unread).toBe(true)
  expect(mergeFacts(current, { ...current, unread: false }, () => false).unread).toBe(false)
  expect(mergeFacts(null, working, () => false).unread).toBe(false)
})

test('ultracode state comes from the /effort output, not its arguments', () => {
  expect(ultracodeFromEffortOutput('Ultracode on (this session only): dynamic workflows on every task.')).toBe(true)
  expect(ultracodeFromEffortOutput('Ultracode off. Effort stays high.')).toBe(false)
  expect(ultracodeFromEffortOutput("Ultracode isn't available on this model")).toBeUndefined()
})

test('a refused app call puts the button back and says why', async ($, on) => {
  const toasts: string[] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { ultracode: false } }))
  on('ui.toast', (_, e) => {
    toasts.push(String(e.text))
    return { value: undefined }
  })
  on('tool.call', (_, e) => {
    const { tool } = e as unknown as { tool: string }
    if (tool.endsWith('get_session')) return { result: { text: '{"pinned":false,"state":"idle","model":"claude-opus-5-5","effort":"high"}' } }
    return { deny: 'not allowed' }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'model:fable' })

  const fable = await ui.find({ type: 'Button', key: 'model:fable' })
  expect(JSON.stringify(fable)).not.toContain('claude')
  expect(toasts.some(text => text.includes('not allowed'))).toBe(true)
  await ui.unmount()
})
