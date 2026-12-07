import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Gauges } from '../types'

const gauges = atom({ plugin: 'status-bar', key: 'gauges' } as const, { isWarm: false, now: 0 } as Gauges)
const busy = atom({ plugin: 'status-bar', key: 'busy' } as const, false)
const note = atom({ plugin: 'status-bar', key: 'note' } as const, '')
const original = atom({ plugin: 'status-bar', key: 'original' } as const, null as string | null)

const MODEL = 'sonnet'

const SYSTEM = `You rewrite a draft prompt that a person is about to send to a coding assistant (Claude Code).
Make it a stronger, more ambitious prompt: state the goal and the outcome that counts as done, aim higher than the draft does while keeping its intent, name constraints and quality bars, ask for verification (tests, running the result), and say what to report back. Keep the person's voice, language and any file names, code or facts they gave; invent no facts about their project. Keep it concise and well structured.
Reply with ONLY the rewritten prompt text: no preamble, no quotes, no commentary.`

export function ring(p: number | undefined): string {
  if (p === undefined) return '◌'
  if (p < 6) return '○'
  if (p < 31) return '◔'
  if (p < 56) return '◑'
  if (p < 81) return '◕'
  return '●'
}

export function tone(p: number | undefined): 'green' | 'yellow' | 'red' | undefined {
  if (p === undefined) return undefined
  return p >= 90 ? 'red' : p >= 70 ? 'yellow' : 'green'
}

export function cacheLabel(g: Gauges): { text: string; warm: boolean } {
  if (!g.isWarm || g.cacheExpiresAt == null) return { text: 'cold', warm: false }
  const left = g.cacheExpiresAt - g.now
  if (left <= 0) return { text: 'cold', warm: false }
  return { text: `warm ${Math.ceil(left / 60000)}m`, warm: true }
}

async function refresh($: any) {
  const u = await $.session.usage()
  const pick = (k: string) => u.rateLimits.find((r: any) => r.kind === k)?.percentUsed
  const now = await $.clock.now()
  const pc = u.promptCache
  await update($, gauges, () => ({
    ctx: u.context.percent,
    five: pick('five_hour'),
    seven: pick('seven_day'),
    cacheExpiresAt: pc?.expiresAt ?? null,
    isWarm: !!pc?.isWarm,
    now,
  }))
}

async function master($: any) {
  if (await read($, busy)) return
  const box = await $.prompt.read()
  const draft = (box.text ?? '').trim()
  if (!draft) {
    await update($, note, () => 'Type a draft first')
    return
  }
  await update($, busy, () => true)
  await update($, note, () => 'Rewriting…')
  try {
    const r = await $.model.complete({
      model: MODEL,
      system: SYSTEM,
      prompt: `Draft prompt:\n\n${draft}`,
      maxTokens: 4000,
      timeoutMs: 90000,
    })
    if (r.isAnswered && r.text.trim()) {
      await update($, original, () => box.text)
      await $.prompt.fill({ text: r.text.trim(), mode: 'replace' })
      await update($, note, () => 'Rewritten, review it, then send (Undo restores)')
    } else {
      await update($, note, () => 'No rewrite (' + (r.isAnswered ? 'empty reply' : r.reason) + ')')
    }
  } catch (err) {
    await update($, note, () => 'Failed: ' + String((err as Error)?.message ?? err))
  } finally {
    await update($, busy, () => false)
  }
}

export const register: Register = on => {
  let timer: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    timer?.cancel()
    timer = $.clock.every(30000, () => refresh($))
    await refresh($)
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const g = await read($, gauges)
    const isBusy = await read($, busy)
    const msg = await read($, note)
    const orig = await read($, original)
    const { Box, Text, Button } = $.ui.resolve(e)
    const c = cacheLabel(g)
    const pct = (p?: number) => (p === undefined ? '–' : `${Math.round(p)}%`)
    const gauge = (label: string, p?: number) => (
      <Text color={tone(p)}>
        {ring(p)} {label} {pct(p)}{'  '}
      </Text>
    )

    return (
      <Box>
        {gauge('ctx', g.ctx)}
        {gauge('5h', g.five)}
        {gauge('7d', g.seven)}
        <Text color={c.warm ? 'green' : undefined} dimColor={!c.warm}>
          cache {c.text}{'  '}
        </Text>
        <Button key="master" label={isBusy ? 'Mastering…' : 'Master prompt'} onPress={() => master($)} />
        {orig !== null ? (
          <Button
            key="undo"
            label=" Undo"
            onPress={async () => {
              await $.prompt.fill({ text: orig, mode: 'replace' })
              await update($, original, () => null)
              await update($, note, () => '')
            }}
          />
        ) : null}
        {msg ? <Text dimColor>{'  ' + msg}</Text> : null}
      </Box>
    )
  })
}
