import { atom, read, update } from 'claude-code'
import type { EngineInterface, McpToolResult, Register } from 'claude-code'

import type { SessionFacts } from '../types'

type Option = { key: string; label: string; short: string; value: string; icon: (color: string) => string }

const ICON_STROKE = '#8E8E93'
const SELECTED_STROKE = '#FFFFFF'
const UNREAD_DOT = '#3B82F6'

const lineIcon = (paths: string, stroke = ICON_STROKE, fill = 'none'): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`

const CROWN_PATHS =
  '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>'
const FEATHER_PATHS =
  '<path d="M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z"/><path d="M16 8 2 22"/><path d="M17.5 15H9"/>'
const MUSIC_PATHS = '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'
const ZAP_PATHS =
  '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>'
const GAUGE_PATHS = '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>'
const PIN_PATHS =
  '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'

const BAR_HEIGHTS = [4, 7, 10, 13, 16] as const

const effortBars = (level: number) => (color: string) =>
  lineIcon(
    BAR_HEIGHTS.map(
      (height, index) =>
        `<rect x="${2 + index * 4.25}" y="${20 - height}" width="2.5" height="${height}" rx="1" fill="${index < level ? color : 'none'}"/>`,
    ).join(''),
    color,
  )

export const MODELS: readonly Option[] = [
  { key: 'opus', label: 'Opus', short: 'O', value: 'claude-opus-5-5', icon: color => lineIcon(CROWN_PATHS, color) },
  { key: 'fable', label: 'Fable', short: 'F', value: 'claude-fable-5-2', icon: color => lineIcon(FEATHER_PATHS, color) },
  { key: 'sonnet', label: 'Sonnet', short: 'S', value: 'claude-sonnet-5-5', icon: color => lineIcon(MUSIC_PATHS, color) },
]

export const EFFORTS: readonly Option[] = [
  { key: 'low', label: 'Low', short: 'L', value: 'low', icon: effortBars(1) },
  { key: 'medium', label: 'Medium', short: 'M', value: 'medium', icon: effortBars(2) },
  { key: 'high', label: 'High', short: 'H', value: 'high', icon: effortBars(3) },
  { key: 'extra', label: 'Extra', short: 'X', value: 'xhigh', icon: effortBars(4) },
  { key: 'max', label: 'Max', short: 'Mx', value: 'max', icon: effortBars(5) },
]

const ULTRACODE_OPTIONS: readonly Option[] = [
  { key: 'on', label: 'Ultracode', short: 'U', value: 'on', icon: color => lineIcon(ZAP_PATHS, color) },
]

const FAST_OPTIONS: readonly Option[] = [{ key: 'on', label: 'Fast', short: 'Fs', value: 'on', icon: color => lineIcon(GAUGE_PATHS, color) }]

export const ICONS = {
  unpinned: lineIcon(PIN_PATHS),
  pinned: lineIcon(PIN_PATHS, ICON_STROKE, ICON_STROKE),
  read: lineIcon(
    '<path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z"/><path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10"/>',
  ),
  unread: lineIcon(
    `<path d="M22 13V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/><circle cx="19" cy="5" r="3" fill="${UNREAD_DOT}" stroke="none"/>`,
  ),
} as const

const ICON_BUTTON_COLUMNS = 4
const GROUP_GAP_COLUMNS = 2
const segmentColumns = (option: Option): number => option.label.length + 2

export const FULL_BAND_COLUMNS =
  2 * ICON_BUTTON_COLUMNS +
  [MODELS, EFFORTS, ULTRACODE_OPTIONS, FAST_OPTIONS].reduce((sum, options) => sum + options.reduce((width, option) => width + segmentColumns(option), 0), 0) +
  4 * GROUP_GAP_COLUMNS

export const isCompactWidth = (bodyColumns: number): boolean => bodyColumns < FULL_BAND_COLUMNS

const factsAtom = atom({ plugin: 'session-band', key: 'facts' } as const, null as SessionFacts | null, {
  shape: 'facts-3',
})

const UNKNOWN_FACTS: SessionFacts = { pinned: false, unread: false, model: '', effort: '', ultracode: false, fast: false, isFastAvailable: false }

type Field = keyof SessionFacts

const FIELDS: readonly Field[] = ['pinned', 'unread', 'model', 'effort', 'ultracode', 'fast', 'isFastAvailable']

export type LoadedFacts = { [F in Field]: SessionFacts[F] | undefined }

const NOTHING_LOADED: LoadedFacts = Object.fromEntries(FIELDS.map(field => [field, undefined])) as LoadedFacts

export const modelOptionOf = (model: string): Option | undefined =>
  MODELS.find(option => model === option.value || model.toLowerCase().includes(option.key))

export const newestOfFamily = (model: string, appText: string): string | undefined => {
  const family = modelOptionOf(model)?.key
  return (appText.match(/claude-[a-z]+-[0-9][\w-]*/g) ?? [])
    .filter(id => modelOptionOf(id)?.key === family)
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
    .at(-1)
}

const callAppTool = async ($: EngineInterface, tool: `mcp__${string}__${string}`, input: Record<string, unknown>): Promise<void> => {
  await callAppToolText($, tool, input)
}

const callAppToolText = async ($: EngineInterface, tool: `mcp__${string}__${string}`, input: Record<string, unknown>): Promise<string> => {
  const result = await $.tool.call({ tool, ...input })
  if ('deny' in result && result.deny !== undefined) throw new Error(result.deny)
  if (result.isError) throw new Error(result.text)
  return result.text ?? ''
}

const readUltracode = ($: EngineInterface): Promise<boolean | undefined> =>
  $.settings
    .read({ key: 'ultracode' } as Parameters<EngineInterface['settings']['read']>[0] & { key: string })
    .then(value => value === true)
    .catch(() => undefined)

const SETTLED_READ_STATES: readonly unknown[] = ['idle', 'failed']

const unreadFromState = (state: unknown): boolean | undefined => {
  if (state === 'unread') return true
  if (SETTLED_READ_STATES.includes(state)) return false
  return undefined
}

const nonEmptyString = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined)

type FastMode = { state?: unknown; disabledReason?: unknown }

const fastModeOf = (value: unknown): FastMode | undefined => (typeof value === 'object' && value !== null ? (value as FastMode) : undefined)

export const parseFacts = (sessionJson: string): LoadedFacts => {
  const session = JSON.parse(sessionJson) as Partial<Record<string, unknown>>
  const fastMode = fastModeOf(session.fastMode)
  return {
    pinned: typeof session.pinned === 'boolean' ? session.pinned : undefined,
    unread: unreadFromState(session.state),
    model: nonEmptyString(session.model),
    effort: nonEmptyString(session.effort),
    ultracode: undefined,
    fast: fastMode === undefined ? undefined : fastMode.state === 'on' || fastMode.state === 'cooldown',
    isFastAvailable: fastMode === undefined ? undefined : fastMode.disabledReason === undefined,
  }
}

const APP_SESSION_SERVER = 'ccd_session_mgmt'
const GET_SESSION_INPUT = { session_id: 'self' } as const

const textOf = (result: McpToolResult): string =>
  result.content.flatMap(block => (block.type === 'text' && typeof block.text === 'string' ? [block.text] : [])).join('')

const readAppSessionOverMcp = async ($: EngineInterface): Promise<string> => {
  const result = await $.mcp.call(APP_SESSION_SERVER, 'get_session', GET_SESSION_INPUT)
  if (result.isError) throw new Error(textOf(result))
  return textOf(result)
}

const readAppSessionOverTool = async ($: EngineInterface): Promise<string | undefined> => {
  const result = await $.tool.call({ tool: `mcp__${APP_SESSION_SERVER}__get_session`, ...GET_SESSION_INPUT }).catch(() => undefined)
  if (result === undefined || ('deny' in result && result.deny !== undefined) || result.isError) return undefined
  return result.text
}

const readAppSession = async ($: EngineInterface): Promise<string | undefined> =>
  (await readAppSessionOverMcp($).catch(() => undefined)) ?? readAppSessionOverTool($)

const loadFacts = async ($: EngineInterface): Promise<LoadedFacts> => {
  const sessionJson = await readAppSession($)
  const fromApp = sessionJson === undefined ? NOTHING_LOADED : parseFacts(sessionJson)
  const model = fromApp.model ?? nonEmptyString(await $.session.model().catch(() => undefined))
  return { ...fromApp, model, ultracode: await readUltracode($) }
}

const generations = new Map<Field, number>()
const pendingWrites = new Map<Field, number>()
const writeChains = new Map<Field, Promise<void>>()
type Hold = { value: unknown; expiresAt: number }
const holds = new Map<Field, Hold>()
let refreshInFlight: Promise<void> | undefined
let isUltracodeKnown = false
let syncTimer: { cancel: () => void } | undefined

const generationOf = (field: Field): number => generations.get(field) ?? 0

export const mergeFacts = (
  current: SessionFacts | null,
  loaded: LoadedFacts,
  isUserOwned: (field: Field) => boolean,
): SessionFacts => {
  const base = current ?? UNKNOWN_FACTS
  const pick = <F extends Field>(field: F): SessionFacts[F] => {
    const loadedValue = loaded[field]
    if (loadedValue === undefined || (current !== null && isUserOwned(field))) return base[field]
    return loadedValue as SessionFacts[F]
  }
  return Object.fromEntries(FIELDS.map(field => [field, pick(field)])) as SessionFacts
}

const SYNC_INTERVAL_MS = 3000

export const isSameValue = (field: Field, left: unknown, right: unknown): boolean =>
  field === 'model' && typeof left === 'string' && typeof right === 'string'
    ? modelOptionOf(left)?.value === modelOptionOf(right)?.value
    : left === right

const HOLD_MS = 60_000

const releaseHolds = (loaded: LoadedFacts, now: number): void =>
  [...holds].forEach(([field, hold]) => {
    if (now >= hold.expiresAt || isSameValue(field, loaded[field], hold.value)) holds.delete(field)
  })

const isUserOwnedSince =
  (generationsBefore: ReadonlyMap<Field, number>) =>
  (field: Field): boolean =>
    generationOf(field) !== generationsBefore.get(field) ||
    (pendingWrites.get(field) ?? 0) > 0 ||
    holds.has(field) ||
    (field === 'ultracode' && isUltracodeKnown)

const syncOnce = async ($: EngineInterface): Promise<void> => {
  const generationsBefore = new Map(FIELDS.map(field => [field, generationOf(field)]))
  const loaded = await loadFacts($)
  releaseHolds(loaded, await $.clock.now())
  const isUserOwned = isUserOwnedSince(generationsBefore)
  const current = await read($, factsAtom)
  const merged = mergeFacts(current, loaded, isUserOwned)
  if (current !== null && FIELDS.every(field => current[field] === merged[field])) return
  await update($, factsAtom, latest => mergeFacts(latest, loaded, isUserOwned))
}

const refreshFacts = ($: EngineInterface): Promise<void> =>
  (refreshInFlight ??= syncOnce($).finally(() => {
    refreshInFlight = undefined
  }))

const stopSync = (): void => {
  syncTimer?.cancel()
  syncTimer = undefined
}

const ensureSync = ($: EngineInterface): void => {
  if (syncTimer !== undefined) return
  void refreshFacts($).catch(() => undefined)
  syncTimer = $.clock.every(SYNC_INTERVAL_MS, () => void refreshFacts($).catch(() => undefined))
}

const latestFacts = async ($: EngineInterface): Promise<SessionFacts> => (await read($, factsAtom)) ?? UNKNOWN_FACTS

const writeField = async <F extends Field>(
  $: EngineInterface,
  field: F,
  value: SessionFacts[F],
  send: () => Promise<void>,
): Promise<void> => {
  const holdUntil = (await $.clock.now()) + HOLD_MS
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
    .then(
      () => {
        holds.set(field, { value, expiresAt: holdUntil })
      },
      async (error: unknown) => {
        if (generationOf(field) === generation) {
          await update($, factsAtom, current => (current && current[field] === value ? { ...current, [field]: previous } : current))
        }
        $.ui.toast(`session-band: ${error instanceof Error ? error.message : String(error)}`)
      },
    )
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

const setSessionModel = ($: EngineInterface, model: string): Promise<void> =>
  callAppTool($, 'mcp__ccd_session_mgmt__set_session_model', { session_id: 'self', model })

const selectModel = async ($: EngineInterface, model: string): Promise<void> => {
  if (modelOptionOf((await latestFacts($)).model)?.value === model) return
  await writeField($, 'model', model, () =>
    setSessionModel($, model).catch((error: unknown) => {
      const offered = newestOfFamily(model, error instanceof Error ? error.message : String(error))
      if (offered === undefined || offered === model) throw error
      return setSessionModel($, offered)
    }),
  )
}

const selectEffort = async ($: EngineInterface, effort: string): Promise<void> => {
  if ((await latestFacts($)).effort === effort) return
  await writeField($, 'effort', effort, () => callAppTool($, 'mcp__ccd_session_mgmt__set_session_effort', { session_id: 'self', effort }))
}

const toggleFast = async ($: EngineInterface): Promise<void> => {
  const fast = !(await latestFacts($)).fast
  await writeField($, 'fast', fast, () => callAppTool($, 'mcp__ccd_session_mgmt__set_session_fast_mode', { session_id: 'self', enabled: fast }))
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
    stopSync()
    return next(e)
  })

  on('session.detach', async ($, e, next) => {
    const result = await next(e)
    if ((await $.session.surfaces()).length === 0) stopSync()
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
    if (e.agentId !== undefined) return result
    void refreshFacts($).catch(() => undefined)
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    ensureSync($)
    const facts = (await read($, factsAtom)) ?? UNKNOWN_FACTS
    const elements = $.ui.resolve(e)
    const { Box, Button, Text } = elements
    const isLabelOnly = e.surface === 'vscode' || e.surface === 'mobile'
    const isCompact = isCompactWidth(e.props.bodyColumns)
    const marked = (isOn: boolean, label: string): string => (isLabelOnly ? `${isOn ? '●' : '○'} ${label}` : label)

    const svg = (source: string, alt: string) =>
      e.surface !== 'terminal' && 'Svg' in elements ? <elements.Svg source={source} alt={alt} width={16} height={16} /> : undefined

    const iconButton = (key: string, label: string, source: string, fallback: string, onPress: () => Promise<unknown>) => (
      <Button key={key} plain label={label} onPress={onPress}>
        <Box paddingX={1} alignItems="center" justifyContent="center">
          {svg(source, label) ?? <Text color="subtle">{fallback}</Text>}
        </Box>
      </Button>
    )

    const segment = (group: string, option: Option, isSelected: boolean, onPress: () => Promise<unknown>) => {
      const textColor = isSelected ? 'inverseText' : 'subtle'
      const content = isCompact ? (svg(option.icon(isSelected ? SELECTED_STROKE : ICON_STROKE), option.label) ?? <Text color={textColor}>{option.short}</Text>) : <Text color={textColor}>{option.label}</Text>
      return (
        <Button key={`${group}:${option.key}`} plain label={marked(isSelected, option.label)} onPress={onPress}>
          <Box paddingX={1} alignItems="center" justifyContent="center" backgroundColor={isSelected ? 'claude' : undefined}>
            {content}
          </Box>
        </Button>
      )
    }

    const radioGroup = (group: string, options: readonly Option[], isSelected: (option: Option) => boolean, onSelect: (option: Option) => Promise<unknown>) => (
      <Box key={`group:${group}`} flexDirection="row" alignItems="center">
        {options.map(option => segment(group, option, isSelected(option), () => onSelect(option)))}
      </Box>
    )

    const currentModel = modelOptionOf(facts.model)

    return (
      <Box flexDirection="row" alignItems="center" columnGap={isCompact ? 1 : GROUP_GAP_COLUMNS} flexWrap="wrap">
        <Box flexDirection="row" alignItems="center">
          {iconButton('pin', marked(facts.pinned, 'Pinned'), facts.pinned ? ICONS.pinned : ICONS.unpinned, facts.pinned ? '◆' : '◇', () => togglePinned($))}
          {iconButton('unread', marked(facts.unread, 'Unread'), facts.unread ? ICONS.unread : ICONS.read, facts.unread ? '●' : '○', () => toggleUnread($))}
        </Box>
        {radioGroup('model', MODELS, option => option === currentModel, option => selectModel($, option.value))}
        {radioGroup('effort', EFFORTS, option => option.value === facts.effort, option => selectEffort($, option.value))}
        {radioGroup('ultracode', ULTRACODE_OPTIONS, () => facts.ultracode, () => toggleUltracode($))}
        {facts.isFastAvailable ? radioGroup('fast', FAST_OPTIONS, () => facts.fast, () => toggleFast($)) : undefined}
      </Box>
    )
  })
}
