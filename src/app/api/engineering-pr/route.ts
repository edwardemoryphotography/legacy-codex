import { NextRequest, NextResponse } from 'next/server'
import { deltaOwner } from '@/lib/supabase/deltaAuth'
import { allowedRepositories, readEngineeringPrs } from '@/lib/engineeringRead'

export const runtime = 'nodejs'

/** Scope and capability metadata only; no credentials or mission identifiers. */
export async function GET(req: NextRequest) {
  const owner = await deltaOwner(req)
  if ('response' in owner) return owner.response
  return NextResponse.json({
    readOnly: true,
    scope: allowedRepositories(),
    policy: { freshTtlMs: 60_000, maxCachedAgeMs: 300_000 },
    limitation: 'Public GitHub PR state only; not canonical evidence, not runtime verification.',
  })
}

export async function POST(req: NextRequest) {
  // Same owner boundary as the other model/GitHub-backed routes. This runs
  // before any outbound request.
  const owner = await deltaOwner(req)
  if ('response' in owner) return owner.response

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Send JSON: { repository, numbers }.' }, { status: 400 })
  }
  const row = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null
  const repository = typeof row?.repository === 'string' ? row.repository : ''
  const numbers = Array.isArray(row?.numbers)
    ? row.numbers.filter((value): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0)
    : []
  if (!repository || numbers.length === 0 || numbers.length > 10) {
    return NextResponse.json({ error: 'repository must be owner/name and 1–10 PR numbers are required.' }, { status: 400 })
  }

  const result = await readEngineeringPrs(repository, numbers)
  if (!result) {
    return NextResponse.json({ error: 'Repository is outside the configured engineering evidence scope.' }, { status: 400 })
  }
  console.info('/api/engineering-pr read', {
    repository: result.repository,
    requested: numbers.length,
    statuses: result.records.reduce<Record<string, number>>((count, record) => ({ ...count, [record.status]: (count[record.status] ?? 0) + 1 }), {}),
  })
  return NextResponse.json(result)
}
