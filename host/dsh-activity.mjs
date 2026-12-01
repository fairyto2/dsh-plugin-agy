export const activityType = 'plugin:agy/activity'

function activityKey(turn, update) {
  if (update?.sessionUpdate === 'plan') return `${turn}/plan`
  if (['tool_call', 'tool_call_update'].includes(update?.sessionUpdate) && typeof update.toolCallId === 'string') {
    return `${turn}/tool/${update.toolCallId}`
  }
}

export function historicalActivities(history, events) {
  const recorded = new Set()
  const turns = new Map()
  for (const { type, data, seq } of events) {
    if (type === activityType) recorded.add(activityKey(data.turn, data.update))
    if (type === 'turn/start') turns.set(data.turn, { seq, steps: [] })
    if (type === 'step/start') turns.get(data.turn)?.steps.push({ step: data.step, seq })
  }
  const missing = []
  for (const { turn, update } of history) {
    const key = activityKey(turn, update)
    const location = turns.get(turn)
    if (!key || !location?.steps.length || recorded.has(key)) continue
    recorded.add(key)
    const step = location.steps.length === 1 ? location.steps[0] : null
    const snapshot = update.sessionUpdate === 'tool_call_update' ? { ...update, sessionUpdate: 'tool_call' } : update
    missing.push({ turn, step: step?.step ?? null, anchorSeq: step?.seq ?? location.seq, update: snapshot, historical: true, time: null })
  }
  return missing
}
