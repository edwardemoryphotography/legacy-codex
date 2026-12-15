import type { EconomyTrace, EvidenceReceipt, ProjectReview } from '@/lib/projectReview'

function Timing({ trace }: { trace: EconomyTrace }) {
  return <details>
    <summary>Economy timing · {trace.arm} · {trace.packetChars.toLocaleString()} characters</summary>
    {trace.attempts.map(attempt => <p key={attempt.position}>
      {attempt.position}. {attempt.model} · {attempt.reason ?? attempt.result} · {attempt.remainingMs} ms left
      {attempt.timeoutMs !== null && <> · {attempt.timeoutMs} ms allowed</>}
      {attempt.elapsedMs !== undefined && <> · {attempt.elapsedMs} ms elapsed</>}
      {attempt.usage && <> · {attempt.usage.input ?? 'unknown'} input / {attempt.usage.output ?? 'unknown'} output tokens</>}
      <br />{attempt.startedAt}
    </p>)}
    <p>Review validated at {trace.validatedAt ?? 'unknown time'}. Attempt time includes provider response and structure checks. Final review validation is separate.</p>
    <p>Build · {trace.build ?? 'unavailable'}<br />Run · {trace.runId}<br />Packet SHA-256 · {trace.packetHash}</p>
  </details>
}

export default function ReviewEvidence({ receipt, review }: {
  receipt: EvidenceReceipt
  review?: ProjectReview
}) {
  const summary = receipt.summary
  const pair = receipt.comparison
  const sent = receipt.sources.filter(row => row.state === 'included' || row.state === 'excerpt')
  const cited = new Set([...(review?.sourceIds ?? []), ...(review?.alternatives.flatMap(a => a.sourceIds) ?? [])])
  return <div style={{ overflowWrap: 'anywhere', lineHeight: 1.55, fontSize: '0.9rem' }}>
    {summary?.requested.length ? <p>{receipt.ruleId ? 'BR-045 applies to this review.' : 'No active BR-045 rule matched this task.'}</p> : null}
    {receipt.blocked && <p role="alert">{receipt.blocked}</p>}
    {summary?.requested.map(item =>
      <p key={item.key}><strong>{item.key}</strong> · {item.state === 'recovered'
        ? 'Recovered by BR-045 from the GitHub snapshot' : item.state}</p>)}
    {receipt.economy && <Timing trace={receipt.economy} />}
    {receipt.control && <Timing trace={receipt.control} />}
    {pair && review && <section aria-label="Decision comparison">
      <p><strong>{pair.baseline.decision !== review.decision ? 'Decision type changed'
        : pair.baseline.resumeActionId !== review.resumeActionId ? 'Resume target changed'
          : pair.baseline.operation !== review.operation ? 'Operation text changed' : 'Same decision type and operation'}</strong></p>
      <h4>Without the rule and recovered records</h4>
      <p>{pair.baseline.decision} · {pair.baseline.operation ?? pair.baseline.clarification}</p>
      <p>{pair.baseline.why}</p>
      <h4>With the confirmed rule</h4>
      <p>{review.decision} · {review.operation ?? review.clarification}</p>
      <p>{review.why}</p>
      <p>{pair.matched ? 'Both reviews used the same first provider and model.' : 'The provider paths could not be matched. This comparison is inconclusive.'}
        {' '}{pair.contextAdded && 'Project context changed after a lesson was confirmed. Check for hints. '}
        A difference alone cannot establish improvement. Check both choices against the actual outcome.</p>
      <details>
        <summary>Compare sources and timing</summary>
        <p>Control · {pair.baselineProvider} / {pair.baselineModel} · {pair.baselineMs} ms</p>
        <p>{pair.baseline.sourceIds.join(', ')}</p>
        <p>With rule · {review.provider} / {review.model} · {pair.reviewMs} ms</p>
        <p>{review.sourceIds.join(', ')}</p>
        <p>Withheld from control · {pair.withheld.join(', ')}</p>
      </details>
    </section>}
    <details>
      <summary>{sent.length} of {receipt.sources.length} loaded sources {review ? 'sent to review' : 'selected'}</summary>
      {receipt.sources.map(row => {
        const source = review?.sources.find(item => item.id === row.id)
        return <p key={row.id}>{source?.label ?? row.id} · {row.state}{cited.has(row.id) && ' · cited'}</p>
      })}
      {summary && <>
        <h4>Inside the GitHub summary</h4>
        <p>{summary.included.join(', ') || 'None'}</p>
        {summary.excluded.length > 0 && <><h4>Outside the summary due to space</h4>
          <p>{summary.excluded.join(', ')}</p></>}
      </>}
    </details>
  </div>
}
