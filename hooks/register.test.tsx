import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { FULL_BAND_COLUMNS, ICONS, isCompactWidth, isSameValue, mergeFacts, modelOptionOf, parseFacts, ultracodeFromEffortOutput } from './register'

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
    ultracode: undefined,
  })
  expect(parseFacts('{}')).toEqual({ pinned: undefined, unread: undefined, model: undefined, effort: undefined, ultracode: undefined })
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`band buttons call the app tools (${surface})`, async ($, on) => {
    const calls: { tool: string; input: Record<string, unknown> }[] = []
    const session = { pinned: false, state: 'idle', model: 'claude-opus-5-5', effort: 'medium' }
    const commands: string[] = []
    mock.clock(on)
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
    if (surface === 'terminal') expect(await ui.find({ type: 'Text', text: /^◇$/ })).toBeDefined()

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
  mock.clock(on)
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

test('model ids match by family, so a suffixed id still selects its radio', () => {
  expect(modelOptionOf('claude-opus-5-5[1m]')?.key).toBe('opus')
  expect(modelOptionOf('claude-fable-5-2')?.key).toBe('fable')
  expect(modelOptionOf('claude-sonnet-5-5')?.key).toBe('sonnet')
  expect(modelOptionOf('claude-haiku-5-5')).toBeUndefined()
  expect(isSameValue('model', 'claude-opus-5-5[1m]', 'claude-opus-5-5')).toBe(true)
  expect(isSameValue('effort', 'high', 'max')).toBe(false)
})

test('the band goes compact below its full width', () => {
  expect(isCompactWidth(FULL_BAND_COLUMNS - 1)).toBe(true)
  expect(isCompactWidth(FULL_BAND_COLUMNS)).toBe(false)
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a narrow band draws icons instead of labels (${surface})`, async ($, on) => {
    mock.clock(on)
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('settings.read', () => ({ value: { ultracode: false } }))
    on('tool.call', () => ({ result: { text: '{"pinned":true,"state":"idle","model":"claude-opus-5-5","effort":"high"}' } }))

    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const narrow = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 30 }, surface })
    expect(await narrow.find({ type: 'Text', text: /^Medium$/ })).toBeUndefined()
    expect(await narrow.find({ type: 'Button', key: 'effort:medium' })).toBeDefined()
    if (surface === 'desktop') expect(await narrow.find({ type: 'Svg' })).toBeDefined()
    else expect(await narrow.find({ type: 'Text', text: /^M$/ })).toBeDefined()
    await narrow.unmount()

    const wide = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 160 }, surface })
    expect(await wide.find({ type: 'Text', text: /^Medium$/ })).toBeDefined()
    await wide.unmount()
  })
}

type AppSession = { pinned: boolean; state: string; model: string; effort: string }

const SELECTED = '"backgroundColor":"claude"'

const appOverMcp = (on: On, read: () => AppSession) =>
  on('mcp.call', () => ({ value: { content: [{ type: 'text', text: JSON.stringify(read()) }], isError: false } }))

test('the band follows the app: pin, model and effort changed elsewhere show within a tick, read over MCP', async ($, on) => {
  const clock = mock.clock(on)
  const toolCalls: string[] = []
  let session: AppSession = { pinned: false, state: 'idle', model: 'claude-opus-5-5', effort: 'high' }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { ultracode: false } }))
  appOverMcp(on, () => session)
  on('tool.call', (_, e) => {
    toolCalls.push((e as unknown as { tool: string }).tool)
    return { result: { text: 'ok' } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.settle()
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'model:opus' }))).toContain(SELECTED)

  session = { ...session, pinned: true, model: 'claude-fable-5-2', effort: 'max' }
  await clock.advance(3000)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'pin' }))).toContain(JSON.stringify(ICONS.pinned).slice(1, -1))
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'model:fable' }))).toContain(SELECTED)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'effort:max' }))).toContain(SELECTED)
  expect(toolCalls).toEqual([])
  await ui.unmount()
})

test('a pressed value holds against the app until it confirms, then the app leads again', async ($, on) => {
  const clock = mock.clock(on)
  let session: AppSession = { pinned: false, state: 'idle', model: 'claude-opus-5-5', effort: 'high' }
  let pendingModel: string | undefined
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { ultracode: false } }))
  appOverMcp(on, () => session)
  on('tool.call', (_, e) => {
    const { tool, ...input } = e as unknown as { tool: string } & Record<string, unknown>
    if (tool.endsWith('set_session_model')) pendingModel = String(input.model)
    return { result: { text: 'ok' } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.settle()
  await ui.press({ key: 'model:fable' })
  await clock.advance(3000)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'model:fable' }))).toContain(SELECTED)

  session = { ...session, model: pendingModel ?? session.model }
  await clock.advance(3000)
  session = { ...session, model: 'claude-opus-5-5' }
  await clock.advance(3000)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'model:opus' }))).toContain(SELECTED)
  await ui.unmount()
})

test('a hold the app never confirms gives way after a minute', async ($, on) => {
  const clock = mock.clock(on)
  const session: AppSession = { pinned: false, state: 'idle', model: 'claude-opus-5-5', effort: 'high' }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { ultracode: false } }))
  appOverMcp(on, () => session)
  on('tool.call', () => ({ result: { text: 'ok' } }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.settle()
  await ui.press({ key: 'effort:max' })
  await clock.advance(30_000)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'effort:max' }))).toContain(SELECTED)
  await clock.advance(33_000)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'effort:high' }))).toContain(SELECTED)
  await ui.unmount()
})

test('a refused second press keeps the first press held', async ($, on) => {
  const clock = mock.clock(on)
  const session: AppSession = { pinned: false, state: 'idle', model: 'claude-opus-5-5', effort: 'high' }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { ultracode: false } }))
  on('ui.toast', () => ({ value: undefined }))
  appOverMcp(on, () => session)
  on('tool.call', (_, e) => {
    const { model } = e as unknown as { model?: string }
    return model === 'claude-opus-5-5' ? { deny: 'not allowed' } : { result: { text: 'ok' } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.settle()
  await ui.press({ key: 'model:fable' })
  await ui.press({ key: 'model:opus' })
  await clock.advance(3000)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'model:fable' }))).toContain(SELECTED)
  await ui.unmount()
})

test('a desktop session started over the SDK shows the app model, effort and pin as soon as the band draws', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { ultracode: false } }))
  appOverMcp(on, () => ({ pinned: true, state: 'idle', model: 'claude-opus-5-5', effort: 'high' }))

  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.settle()
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'pin' }))).toContain(JSON.stringify(ICONS.pinned).slice(1, -1))
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'model:opus' }))).toContain(SELECTED)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'effort:high' }))).toContain(SELECTED)
  await ui.unmount()
})

test('an app that is not reachable at start is read again on the next tick', async ($, on) => {
  const clock = mock.clock(on)
  let isAppReady = false
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { ultracode: false } }))
  on('mcp.call', () =>
    isAppReady
      ? { value: { content: [{ type: 'text', text: '{"pinned":false,"state":"idle","model":"claude-sonnet-5-5","effort":"max"}' }], isError: false } }
      : { value: { content: [{ type: 'text', text: 'server not connected' }], isError: true } },
  )
  on('tool.call', () => ({ deny: 'not connected' }))

  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.settle()
  isAppReady = true
  await clock.advance(3000)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'model:sonnet' }))).toContain(SELECTED)
  expect(JSON.stringify(await ui.find({ type: 'Button', key: 'effort:max' }))).toContain(SELECTED)
  await ui.unmount()
})

test('a session nobody sees reads nothing', async ($, on) => {
  const clock = mock.clock(on)
  let reads = 0
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('settings.read', () => ({ value: { ultracode: false } }))
  on('mcp.call', () => {
    reads += 1
    return { value: { content: [{ type: 'text', text: '{}' }], isError: false } }
  })

  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  await clock.advance(10_000)
  expect(reads).toBe(0)
})
