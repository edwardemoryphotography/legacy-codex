'use client'

/**
 * Concise Legacy Codex operational readout for Foundry-derived state.
 *
 * Contract: consumers must pass output from Foundry's deriveFoundryState().
 * This component does not re-derive status, does not store a summary, and
 * does not duplicate the routing inbox or Foundry database.
 */

export interface FoundryReadoutState {
  whatMattersNow: string | null
  why: string | null
  currentBlocker: string | null
  nextAction: string | null
  nextActionProvenance: string
  evidenceState: 'none' | 'pending' | 'verified' | 'conflict' | 'stale' | 'unverified'
  lastTrustworthyUpdate: string | null
  provenance: string
}

type Props = {
  state?: FoundryReadoutState | null
  unavailableReason?: string | null
}

export default function FoundryOperationalReadout({
  state = null,
  unavailableReason = null,
}: Props) {
  return (
    <section
      aria-label="Foundry operational readout"
      data-testid="foundry-operational-readout"
      data-derived-source="deriveFoundryState"
      style={{
        border: '1px solid var(--line)',
        background: 'var(--surface)',
        borderRadius: 'var(--radius-lg)',
        padding: 18,
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3
            className="text-base font-black tracking-tight"
            style={{ letterSpacing: '-0.03em' }}
          >
            Foundry operational readout
          </h3>
          {state && (
            <p className="mt-1 text-sm" style={{ color: 'var(--text-soft)' }}>
              Status read from Foundry Console. Nothing here is stored.
            </p>
          )}
        </div>
      </div>

      {!state ? (
        <p
          className="text-sm"
          style={{ color: 'var(--text-soft)', lineHeight: 1.65 }}
          data-testid="foundry-readout-unavailable"
        >
          {unavailableReason ??
            'No Foundry status is available here. Open Foundry Console → Routing to see it; you need to be signed in there as the owner. No demonstration records are shown.'}
        </p>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-2 text-sm">
          {[
            ['What matters now', state.whatMattersNow ?? 'Nothing routed yet'],
            ['Why', state.why ?? '—'],
            ['Blocker', state.currentBlocker ?? 'None'],
            [
              'Next action',
              state.nextAction
                ? `${state.nextAction} (${state.nextActionProvenance})`
                : 'None',
            ],
            ['Evidence state', state.evidenceState],
            [
              'Last trustworthy update',
              state.lastTrustworthyUpdate ?? 'None',
            ],
            ['Provenance', state.provenance],
          ].map(([label, value]) => (
            <div key={label}>
              <dt style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>
                {label}
              </dt>
              <dd className="mt-1" style={{ color: 'var(--text)', wordBreak: 'break-word' }}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
