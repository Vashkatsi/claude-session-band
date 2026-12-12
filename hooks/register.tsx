import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SessionFacts } from '../types'

type Option = { key: string; label: string; value: string }

export const MODELS: readonly Option[] = [
  { key: 'opus', label: 'Opus', value: 'claude-opus-5-5' },
  { key: 'fable', label: 'Fable', value: 'claude-fable-5-2' },
]

export const EFFORTS: readonly Option[] = [
  { key: 'medium', label: 'Medium', value: 'medium' },
  { key: 'high', label: 'High', value: 'high' },
  { key: 'extra', label: 'Extra', value: 'xhigh' },
  { key: 'max', label: 'Max', value: 'max' },
]

const ULTRACODE_OPTIONS: readonly Option[] = [{ key: 'on', label: 'Ultracode', value: 'on' }]

const factsAtom = atom({ plugin: 'session-band', key: 'facts' } as const, null as SessionFacts | null, {
  shape: 'facts-2',
})

const UNKNOWN_FACTS: SessionFacts = { pinned: false, unread: false, model: '', effort: '', ultracode: false }

const ICON_STROKE = '#8E8E93'
const UNREAD_DOT = '#3B82F6'

const lineIcon = (paths: string, fill = 'none'): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="${fill}" stroke="${ICON_STROKE}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`

const PIN_PATHS =
  '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'

export const ICONS = {
  unpinned: lineIcon(PIN_PATHS),
  pinned: lineIcon(PIN_PATHS, ICON_STROKE),
  read: lineIcon(
    '<path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z"/><path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10"/>',
  ),
  unread: lineIcon(
    `<path d="M22 13V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/><circle cx="19" cy="5" r="3" fill="${UNREAD_DOT}" stroke="none"/>`,
  ),
} as const

const callAppTool = async ($: EngineInterface, tool: `mcp__${string}__${string}`, input: Record<string, unknown>): Promise<void> => {
  await callAppToolText($, tool, input)
}

const callAppToolText = async ($: EngineInterface, tool: `mcp__${string}__${string}`, input: Record<string, unknown>): Promise<string> => {
  const result = await $.tool.call({ tool, ...input })
  if ('deny' in result && result.deny !== undefined) throw new Error(result.deny)
  if (result.isError) throw new Error(result.text)
  return result.text ?? ''
}

const readUltracode = ($: EngineInterface): Promise<boolean> =>
  $.settings
    .read({ key: 'ultracode' } as Parameters<EngineInterface['settings']['read']>[0] & { key: string })
    .then(value => value === true)
    .catch(() => false)

export type LoadedFacts = Omit<SessionFacts, 'unread'> & { unread: boolean | undefined }

const SETTLED_READ_STATES: readonly unknown[] = ['idle', 'failed']

const unreadFromState = (state: unknown): boolean | undefined => {
  if (state === 'unread') return true
  if (SETTLED_READ_STATES.includes(state)) return false
  return undefined
}

export const parseFacts = (sessionJson: string, ultracode = false): LoadedFacts => {
  const session = JSON.parse(sessionJson) as Partial<Record<string, unknown>>
  return {
    pinned: session.pinned === true,
    unread: unreadFromState(session.state),
    model: typeof session.model === 'string' ? session.model : '',
    effort: typeof session.effort === 'string' ? session.effort : '',
    ultracode,
  }
}

const loadFacts = async ($: EngineInterface): Promise<LoadedFacts> => {
  const [sessionJson, ultracode] = await Promise.all([
    callAppToolText($, 'mcp__ccd_session_mgmt__get_session', { session_id: 'self' }),
    readUltracode($),
  ])
  return parseFacts(sessionJson, ultracode)
}

type Field = keyof SessionFacts

const FIELDS: readonly Field[] = ['pinned', 'unread', 'model', 'effort', 'ultracode']

const generations = new Map<Field, number>()
const pendingWrites = new Map<Field, number>()
const writeChains = new Map<Field, Promise<void>>()
let isUltracodeKnown = false

const generationOf = (field: Field): number => generations.get(field) ?? 0

export const mergeFacts = (
  current: SessionFacts | null,
  loaded: LoadedFacts,
  isUserOwned: (field: Field) => boolean,
): SessionFacts => {
  const base = current ?? { ...loaded, unread: loaded.unread ?? false }
  const pick = (field: Field) => (current !== null && isUserOwned(field)) || loaded[field] === undefined ? base[field] : loaded[field]
  return Object.fromEntries(FIELDS.map(field => [field, pick(field)])) as SessionFacts
}

const UNREAD_POLL_MS = 3000

const followUnread = async ($: EngineInterface): Promise<void> => {
  if ((await read($, factsAtom))?.unread !== true) return
  await refreshFacts($)
}

const refreshFacts = async ($: EngineInterface): Promise<void> => {
  const generationsBefore = new Map(FIELDS.map(field => [field, generationOf(field)]))
  const loaded = await loadFacts($)
  const isUserOwned = (field: Field): boolean =>
    generationOf(field) !== generationsBefore.get(field) ||
    (pendingWrites.get(field) ?? 0) > 0 ||
    (field === 'ultracode' && isUltracodeKnown)
  const current = await read($, factsAtom)
  const merged = mergeFacts(current, loaded, isUserOwned)
  if (current !== null && FIELDS.every(field => current[field] === merged[field])) return
  await update($, factsAtom, latest => mergeFacts(latest, loaded, isUserOwned))
}

const latestFacts = async ($: EngineInterface): Promise<SessionFacts> => (await read($, factsAtom)) ?? UNKNOWN_FACTS

const writeField = async <F extends Field>(
  $: EngineInterface,
  field: F,
  value: SessionFacts[F],
  send: () => Promise<void>,
): Promise<void> => {
  const generation = generationOf(field) + 1
  generations.set(field, generation)
  pendingWrites.set(field, (pendingWrites.get(field) ?? 0) + 1)
  let previous: SessionFacts[F] = UNKNOWN_FACTS[field]
  await update($, factsAtom, current => {
    const base = current ?? UNKNOWN_FACTS
    previous = base[field]
    return { ...base, [field]: value }
  })
  const chain = (writeChains.get(field) ?? Promise.resolve())
    .then(send)
    .catch(async (error: unknown) => {
      if (generationOf(field) === generation) {
        await update($, factsAtom, current => (current && current[field] === value ? { ...current, [field]: previous } : current))
      }
      $.ui.toast(`session-band: ${error instanceof Error ? error.message : String(error)}`)
    })
    .finally(() => pendingWrites.set(field, (pendingWrites.get(field) ?? 1) - 1))
  writeChains.set(field, chain)
  await chain
}

const togglePinned = async ($: EngineInterface): Promise<void> => {
  const pinned = !(await latestFacts($)).pinned
  await writeField($, 'pinned', pinned, () => callAppTool($, 'mcp__ccd_sidebar__set_pinned', { session_id: 'self', pinned }))
}

const toggleUnread = async ($: EngineInterface): Promise<void> => {
  const unread = !(await latestFacts($)).unread
  await writeField($, 'unread', unread, () => callAppTool($, 'mcp__ccd_sidebar__set_unread', { session_id: 'self', unread }))
}

const selectModel = async ($: EngineInterface, model: string): Promise<void> => {
  if ((await latestFacts($)).model === model) return
  await writeField($, 'model', model, () => callAppTool($, 'mcp__ccd_session_mgmt__set_session_model', { session_id: 'self', model }))
}

const selectEffort = async ($: EngineInterface, effort: string): Promise<void> => {
  if ((await latestFacts($)).effort === effort) return
  await writeField($, 'effort', effort, () => callAppTool($, 'mcp__ccd_session_mgmt__set_session_effort', { session_id: 'self', effort }))
}

export const ultracodeFromEffortOutput = (text: string | undefined): boolean | undefined => {
  if (text === undefined) return undefined
  if (/ultracode off/i.test(text)) return false
  if (/ultracode on/i.test(text)) return true
  return undefined
}

const toggleUltracode = async ($: EngineInterface): Promise<void> => {
  const ultracode = !(await latestFacts($)).ultracode
  await writeField($, 'ultracode', ultracode, async () => {
    const result = await $.command.run({ command: 'effort', args: ultracode ? 'ultracode' : 'ultracode off' })
    if (ultracodeFromEffortOutput(result.text) !== ultracode) throw new Error(result.text ?? 'ultracode did not change')
    isUltracodeKnown = true
  })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    void refreshFacts($).catch(() => undefined)
    $.clock.every(UNREAD_POLL_MS, () => void followUnread($).catch(() => undefined))
    return result
  })

  on('command.run', { command: 'effort' }, async ($, e, next) => {
    const result = await next(e)
    const ultracode = ultracodeFromEffortOutput(result.text)
    if (ultracode !== undefined) {
      isUltracodeKnown = true
      await update($, factsAtom, current => ({ ...(current ?? UNKNOWN_FACTS), ultracode }))
    }
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    void refreshFacts($).catch(() => undefined)
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const facts = (await read($, factsAtom)) ?? UNKNOWN_FACTS
    const elements = $.ui.resolve(e)
    const { Box, Button, Text } = elements
    const isLabelOnly = e.surface === 'vscode' || e.surface === 'mobile'
    const marked = (isOn: boolean, label: string): string => (isLabelOnly ? `${isOn ? '●' : '○'} ${label}` : label)

    const iconButton = (key: string, label: string, source: string, fallback: string, onPress: () => Promise<unknown>) => (
      <Button key={key} plain label={label} onPress={onPress}>
        <Box paddingX={1} alignItems="center" justifyContent="center">
          {'Svg' in elements ? <elements.Svg source={source} alt={label} width={16} height={16} /> : <Text color="subtle">{fallback}</Text>}
        </Box>
      </Button>
    )

    const segment = (group: string, option: Option, isSelected: boolean, onPress: () => Promise<unknown>) => (
      <Button key={`${group}:${option.key}`} plain label={marked(isSelected, option.label)} onPress={onPress}>
        <Box paddingX={1} backgroundColor={isSelected ? 'claude' : undefined}>
          <Text color={isSelected ? 'inverseText' : 'subtle'}>{option.label}</Text>
        </Box>
      </Button>
    )

    const radioGroup = (group: string, options: readonly Option[], selected: string, onSelect: (value: string) => Promise<unknown>) => (
      <Box key={`group:${group}`} flexDirection="row" alignItems="center">
        {options.map(option => segment(group, option, option.value === selected, () => onSelect(option.value)))}
      </Box>
    )

    return (
      <Box flexDirection="row" alignItems="center" columnGap={2} flexWrap="wrap">
        <Box flexDirection="row" alignItems="center">
          {iconButton('pin', marked(facts.pinned, 'Pinned'), facts.pinned ? ICONS.pinned : ICONS.unpinned, facts.pinned ? '◆' : '◇', () => togglePinned($))}
          {iconButton('unread', marked(facts.unread, 'Unread'), facts.unread ? ICONS.unread : ICONS.read, facts.unread ? '●' : '○', () => toggleUnread($))}
        </Box>
        {radioGroup('model', MODELS, facts.model, model => selectModel($, model))}
        {radioGroup('effort', EFFORTS, facts.effort, effort => selectEffort($, effort))}
        {radioGroup('ultracode', ULTRACODE_OPTIONS, facts.ultracode ? 'on' : 'off', () => toggleUltracode($))}
      </Box>
    )
  })
}
