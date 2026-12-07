import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'status-bar', component: 'AbovePrompt', props: { hasSurvey: false } } as const

const USAGE = {
  startedAt: 0,
  context: { window: 200000, tokens: 90000, percent: 45 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 72 },
    { kind: 'seven_day', percentUsed: 10 },
  ],
  promptCache: { isWarm: true, ttl: '1h', expiresAt: 1_000_000 + 42 * 60000 },
}

test('bar shows rings and warm cache minutes on every surface', async ($, on) => {
  on('session.usage', () => ({ value: USAGE }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('clock.every', () => ({ value: { cancel() {} } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /ctx 45%/ }))?.text).toContain('◑')
    expect(await ui.find({ type: 'Text', text: /5h 72%/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /warm 42m/ })).toBeTruthy()
    expect(await ui.find({ type: 'Button', text: /Master prompt/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('Master prompt rewrites the draft into the box', async ($, on) => {
  let filled = ''
  let calls = 0
  on('session.usage', () => ({ value: USAGE }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('prompt.read', () => ({ value: { text: 'fix the bug', cursor: 0 } }))
  on('model.complete', () => {
    calls++
    return { value: { isAnswered: true, text: 'Ambitious rewrite', model: 'x', usage: {} } }
  })
  on('prompt.fill', (_, e) => {
    filled = e.text
    return { isFilled: true }
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const before = calls
  expect(before).toBe(0)
  const btn = await ui.find({ type: 'Button', text: /Master prompt/ })
  await ui.press({ key: 'master' })
  expect(calls).toBe(1)
  expect(filled).toBe('Ambitious rewrite')
  await ui.unmount()
})
