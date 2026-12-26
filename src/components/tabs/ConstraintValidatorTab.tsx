'use client'

import { useEffect, useRef, useState } from 'react'
import ActivityOrb from '@/components/ActivityOrb'
import { CONSTRAINT_TERMS, CANONICAL_PRINCIPLES } from '@/data/principles'
import { supabase } from '@/lib/supabase/client'
import {
  SectionTitle,
  SectionSubtitle,
  FieldLabel,
  Textarea,
  ActionBtn,
  HelperLine,
} from '@/components/ui'

interface EvalResult {
  name: string
  pass: boolean
  reason: string
  fix: string
}

function containsAny(text: string, terms: string[]): boolean {
  return terms.some(t => text.includes(t))
}

function evaluate(task: string): EvalResult[] {
  const t = task.toLowerCase()
  const mentionsArtifact = containsAny(t, CONSTRAINT_TERMS.artifact)
  const mentionsResilience = containsAny(t, CONSTRAINT_TERMS.resilience)
  const mentionsGoverning = containsAny(t, CONSTRAINT_TERMS.governing)
  const mentionsExisting = containsAny(t, CONSTRAINT_TERMS.existingInfra)
  const proposesNewTool = containsAny(t, CONSTRAINT_TERMS.newTool)

  return [
    {
      name: CANONICAL_PRINCIPLES[0].name,
      pass: mentionsArtifact,
      reason: mentionsArtifact
        ? 'Concrete artifact/system language is present.'
        : 'No concrete artifact or system deliverable is named.',
      fix: mentionsArtifact
        ? 'Keep the artifact target explicit and add an acceptance check.'
        : 'Name a file, repo, commit, deploy target, dashboard, or export.',
    },
    {
      name: CANONICAL_PRINCIPLES[1].name,
      pass: mentionsResilience,
      reason: mentionsResilience
        ? 'Resumption continuity cues are present (log/checkpoint/blocker).'
        : 'No interruption-safe resumption cue is present.',
      fix: mentionsResilience
        ? 'Keep the next action visible for the next operator.'
        : 'Add a blocker, checkpoint, transcript, or next action so the work can resume cleanly.',
    },
    {
      name: CANONICAL_PRINCIPLES[2].name,
      pass: mentionsGoverning,
      reason: mentionsGoverning
        ? 'Task references system/protocol/constraint authority.'
        : 'Task does not reference system authority constraints.',
      fix: mentionsGoverning
        ? 'Keep the governing rule explicit and non-optional.'
        : 'Reference the system, protocol, policy, or constraint that governs the task.',
    },
    {
      name: CANONICAL_PRINCIPLES[3].name,
      pass: mentionsExisting && !proposesNewTool,
      reason: mentionsExisting && !proposesNewTool
        ? 'Task favors modifying existing infrastructure.'
        : 'Task does not clearly prefer existing infrastructure.',
      fix: mentionsExisting && !proposesNewTool
        ? 'Stay within the current stack and keep the change small.'
        : proposesNewTool
        ? 'Remove the new-tool proposal and restate the work in the current repo or stack.'
        : 'State what current file, flow, or repo path should be modified instead of inventing a new tool.',
    },
  ]
}

// Must stay in sync with MAX_TOTAL_BYTES in src/app/api/analyze/route.ts, which
// is bounded by Vercel's 4.5 MB serverless request body limit.
const MAX_TOTAL_BYTES = 4 * 1024 * 1024
const ACCEPTED_FILE_TYPES = '.pdf,.txt,.md,.csv,.json,image/*'
// /api/analyze is owner-only. A visitor's 403 is an expected boundary, not a
// failure: say so plainly, like Mission does for its owner-only review.
export const ANALYSIS_VISITOR_COPY = 'Artifact analysis is only enabled on the workspace owner account. Validation above still works here.'

export default function ConstraintValidatorTab() {
  const [input, setInput] = useState('')
  const [results, setResults] = useState<EvalResult[] | null>(null)

  // Artifact analyzer state
  const [instruction, setInstruction] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [analysisOutput, setAnalysisOutput] = useState('')
  const [analyzeStatus, setAnalyzeStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle')
  const [analysisEnabled, setAnalysisEnabled] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/analyze')
      .then(res => res.json())
      .then(data => setAnalysisEnabled(Boolean(data.configured)))
      .catch(() => setAnalysisEnabled(false))
  }, [])

  const validate = () => {
    const t = input.trim()
    if (!t) {
      setResults([])
      return
    }
    setResults(evaluate(t))
  }

  const passedCount = results?.filter(r => r.pass).length ?? 0
  const failedResults = results?.filter(r => !r.pass) ?? []
  const anyResult = results !== null
  const noTaskSubmitted = anyResult && results.length === 0
  const allPass = anyResult && results.length > 0 && failedResults.length === 0

  const addFiles = (newFiles: FileList | null) => {
    if (!newFiles) return
    setFiles(prev => [...prev, ...Array.from(newFiles)])
  }

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index))
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0)
  const analysisHelperText = !analysisEnabled
    ? 'Artifact analysis is disabled until ANTHROPIC_API_KEY is set on the server. Validation still works locally.'
    : files.length === 0
    ? 'No files selected yet. Upload one or more real artifacts to enable analysis.'
    : analyzeStatus === 'running'
    ? `Analyzing ${files.length} file(s)…`
    : `${files.length} file(s) selected · ${formatBytes(totalBytes)} total`

  const analyze = async () => {
    if (!files.length) {
      setAnalysisOutput('Attach at least one file before running artifact analysis.')
      setAnalyzeStatus('error')
      return
    }
    if (!analysisEnabled) {
      setAnalysisOutput('Set ANTHROPIC_API_KEY on the server to enable artifact analysis.')
      setAnalyzeStatus('error')
      return
    }
    const totalBytes = files.reduce((sum, f) => sum + f.size, 0)
    if (totalBytes > MAX_TOTAL_BYTES) {
      const asMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      setAnalysisOutput(`Attachments too large: ${asMb(totalBytes)} total. Max ${asMb(MAX_TOTAL_BYTES)} per request.`)
      setAnalyzeStatus('error')
      return
    }
    setAnalyzeStatus('running')
    setAnalysisOutput('Running analysis…')

    try {
      const formData = new FormData()
      formData.set('instruction', instruction.trim())
      for (const file of files) {
        formData.append('files', file)
      }
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/analyze', { method: 'POST', body: formData, headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {} })
      if (res.status === 403) {
        setAnalysisOutput(ANALYSIS_VISITOR_COPY)
        setAnalyzeStatus('idle')
        return
      }
      const data = await res.json()
      if (!res.ok || data.error) throw new Error(data?.error ?? `HTTP ${res.status}`)
      setAnalysisOutput(data.text || 'No analysis text returned.')
      setAnalyzeStatus('done')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setAnalysisOutput(`Analysis failed.\n\n${msg}`)
      setAnalyzeStatus('error')
    }
  }

  return (
    <section>
      <SectionTitle>Constraint Validator</SectionTitle>
      <SectionSubtitle>
        Run a task against all 4 Canonical Principles with pass/fail reasoning and operator fixes.
      </SectionSubtitle>

      <div className="mb-3">
        <FieldLabel htmlFor="constraintInput">
          Paste any task, idea, or prompt here
        </FieldLabel>
        <Textarea
          id="constraintInput"
          value={input}
          onChange={setInput}
          placeholder="Paste task text for validation."
        />
      </div>

      <div className="flex gap-2 mb-3">
        <ActionBtn onClick={validate}>Validate Against Codex</ActionBtn>
      </div>

      {results !== null && (
        <div className="grid gap-2 mb-3">
          {results.map(r => (
            <div
              key={r.name}
              className="px-3 py-2.5 rounded-[10px] text-sm grid gap-1"
              style={{
                border: `1px solid ${r.pass ? 'var(--success)' : 'var(--error)'}`,
                background: r.pass ? 'var(--success-soft)' : 'var(--error-soft)',
                color: 'var(--text)',
              }}
            >
              <strong>
                {r.name}: {r.pass ? 'PASS ✓' : 'FAIL ✗'}
              </strong>
              <span>{r.reason}</span>
              <span style={{ color: r.pass ? 'var(--success)' : 'var(--amber)' }}>
                Fix: {r.fix}
              </span>
            </div>
          ))}
        </div>
      )}

      <div
        className="px-3 py-2.5 rounded-[10px] text-xs font-black tracking-wide uppercase mb-2"
        style={{
          border: !anyResult
            ? '1px solid var(--line)'
            : noTaskSubmitted
            ? '1px solid var(--amber)'
            : allPass
            ? '1px solid var(--success)'
            : '1px solid var(--error)',
          color: !anyResult
            ? 'var(--text-dim)'
            : noTaskSubmitted
            ? 'var(--amber)'
            : allPass
            ? 'var(--success)'
            : 'var(--error)',
          background: !anyResult
            ? 'var(--surface)'
            : noTaskSubmitted
            ? 'var(--amber-soft)'
            : allPass
            ? 'var(--success-soft)'
            : 'var(--error-soft)',
        }}
      >
        {!anyResult && 'No validation run yet.'}
        {noTaskSubmitted && 'Task required — paste one sentence before validating.'}
        {allPass && 'CODEX-ALIGNED'}
        {anyResult && !noTaskSubmitted && !allPass && `CODEX-VIOLATION · ${passedCount}/4 pass`}
      </div>

      {anyResult && !allPass && !noTaskSubmitted && (
        <p className="mb-5 text-sm" style={{ color: 'var(--text-soft)', lineHeight: 1.55 }}>
          Next move: tighten {failedResults.map(r => r.name).join(', ')} before you hand this off.
        </p>
      )}

      {/* ─── Artifact Analyzer ────────────────────────────────── */}
      <div
        className="p-4 rounded-codex mt-4"
        style={{ border: '1px solid var(--line)', background: 'var(--surface)' }}
      >
        <h3 className="font-bold mb-1" style={{ fontSize: '1.05rem' }}>
          Artifact Analyzer
        </h3>
        <p className="text-sm mb-3" style={{ color: 'var(--text-soft)' }}>
          Bring real artifacts. Trace what they show, reconstruct the bigger picture, and find one grounded next move. Add a directive to focus the analysis.
        </p>

        <div
          className="mb-4 rounded-codex p-3"
          style={{ border: '1px solid var(--line)', background: 'var(--surface-soft)' }}
        >
          <div className="text-xs font-black uppercase tracking-[0.22em] mb-2" style={{ color: 'var(--text-dim)' }}>
            Analysis guidance
          </div>
          <ul className="grid gap-1.5 text-sm" style={{ color: 'var(--text-soft)', lineHeight: 1.55 }}>
            <li>{analysisEnabled ? 'Live Claude analysis is set up. It runs only on Eddie\u2019s account.' : 'Live analysis is not set up on this site yet.'}</li>
            <li>Accepted inputs: pdf, txt, md, csv, json, and images.</li>
            <li>Max attachment size: 4.0 MB total per request.</li>
            <li>Validation stays local; analysis only runs when files and an API key are present.</li>
          </ul>
        </div>

        <div className="mb-3">
          <FieldLabel htmlFor="artifactInstruction">Analysis directive (optional)</FieldLabel>
          <input
            id="artifactInstruction"
            type="text"
            value={instruction}
            onChange={e => setInstruction(e.target.value)}
            placeholder="Example: Summarize key actions, risks, and next steps."
            style={{
              width: '100%',
              border: '1px solid var(--line-strong)',
              borderRadius: 'var(--radius)',
              background: 'var(--field-bg)',
              color: 'var(--text)',
              font: 'inherit',
              padding: '11px 12px',
              minHeight: 44,
            }}
          />
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_FILE_TYPES}
          style={{ display: 'none' }}
          onChange={e => addFiles(e.target.files)}
        />

        <div className="flex flex-wrap gap-2 mb-3">
          <ActionBtn onClick={() => fileInputRef.current?.click()}>Select Files</ActionBtn>
          <ActionBtn onClick={analyze} disabled={analyzeStatus === 'running' || files.length === 0}>
            {analyzeStatus === 'running' ? (
              <span className="flex items-center gap-2">
                <ActivityOrb state="solving" size={20} active />
                Analyzing…
              </span>
            ) : (
              'Analyze Files'
            )}
          </ActionBtn>
          <ActionBtn variant="secondary" onClick={() => { setFiles([]); setAnalysisOutput(''); setAnalyzeStatus('idle') }}>
            Clear
          </ActionBtn>
        </div>

        {files.length > 0 && (
          <div className="grid gap-1.5 mb-2">
            {files.map((f, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-[10px] text-xs"
                style={{ border: '1px solid var(--line)', background: 'var(--surface-soft)', color: 'var(--text-soft)' }}
              >
                <span className="truncate flex-1">{f.name} ({formatBytes(f.size)})</span>
                <button
                  type="button"
                  onClick={() => removeFile(i)}
                  style={{
                    border: '1px solid var(--line-strong)',
                    background: 'transparent',
                    color: 'var(--text-dim)',
                    borderRadius: 8,
                    padding: '8px 12px',
                    minHeight: 44,
                    minWidth: 44,
                    cursor: 'pointer',
                    touchAction: 'manipulation',
                    fontSize: '0.78rem',
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        <HelperLine variant={analyzeStatus === 'error' ? 'error' : analyzeStatus === 'done' ? 'success' : undefined}>
          {analysisHelperText}
        </HelperLine>

        {analysisOutput && (
          <pre
            className="mt-3 p-3 rounded-codex text-sm whitespace-pre-wrap break-words"
            style={{
              border: '1px solid var(--line)',
              background: 'var(--field-bg)',
              color: 'var(--text)',
              minHeight: 140,
            }}
          >
            {analysisOutput}
          </pre>
        )}
      </div>
    </section>
  )
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
