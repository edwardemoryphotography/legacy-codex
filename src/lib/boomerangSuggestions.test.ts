import { describe, expect, it } from 'vitest'
import { BOOMERANG_CASES } from './boomerangCasebook'
import { BOOMERANG_EXAMPLE_IDS, boomerangPrompt, DEFAULT_RELATION, entityItem, linkRefs, missionItem, parseSuggestions } from './boomerangSuggestions'

// Hand-built rows. They test the rules, not the quality of any real answer.
const M1 = '00000000-0000-4000-8000-000000000001'
const M2 = '00000000-0000-4000-8000-000000000002'
const E1 = '00000000-0000-4000-8000-000000000003'
const items = [
  missionItem({ id: M1, title: 'Portrait workshop', why: 'People leave with a photo but not the method behind it', finish_line: null, blocker: '' }),
  missionItem({ id: M2, title: 'Agent handoff', why: 'The next agent gets the result but not how it was reached' }),
  entityItem({ id: E1, kind: 'doctrine', label: 'Teach the method', description: 'x'.repeat(2000), cluster: null }),
]
const good = {
  sourceRef: `mission:${M1}`, sourceQuote: 'a photo but not the method',
  targetRef: `mission:${M2}`, targetQuote: 'the result but not how it was reached',
  relation: 'repeats the gap in', sharedStructure: 'A result travels while its generating method stays behind.',
  missingBridge: 'Neither item says what a transferable method looks like.', disproof: 'Workshop guests can repeat the work alone.',
}
const parse = (rows: unknown[], links = [] as ReturnType<typeof linkRefs>[]) => parseSuggestions({ suggestions: rows }, items, links)

describe('parseSuggestions', () => {
  it('keeps a candidate grounded in two saved items and labels it from saved rows', () => {
    const { suggestions, dropped } = parse([{ ...good, sourceLabel: 'Invented name' }])
    expect(dropped).toBe(0)
    expect(suggestions[0]).toMatchObject({
      source: { kind: 'mission', id: M1, label: 'Portrait workshop', field: 'why', quote: 'a photo but not the method' },
      target: { kind: 'mission', id: M2, label: 'Agent handoff', field: 'why' },
      relation: 'repeats the gap in',
    })
  })

  it.each([
    ['an unknown item', { targetRef: 'mission:00000000-0000-4000-8000-0000000000ff' }],
    ['a casebook example used as an item', { targetRef: 'BR-005' }],
    ['a missing ref', { sourceRef: undefined }],
    ['the same item twice', { targetRef: good.sourceRef, targetQuote: good.sourceQuote }],
    ['a quote that is not saved', { targetQuote: 'the result but nobody asked for it' }],
    ['a quote taken from the other item', { targetQuote: good.sourceQuote }],
    ['a trivially short partial quote', { sourceQuote: 'a photo' }],
    ['no disproof', { disproof: ' ' }],
    ['oversized prose', { sharedStructure: 'y'.repeat(601) }],
    ['a claimed outcome', { missingBridge: 'The bridge has been verified.' }],
    ['a claim of proof', { sharedStructure: 'This is a proven boomerang.' }],
    ['an invented number', { sharedStructure: 'Both stalled for 14 days.' }],
    ['an invented date', { disproof: 'Guests repeat it alone after 3 March 2026.' }],
    ['an invented project name', { missingBridge: 'Neither says how it relates to Northwind.' }],
  ])('drops %s without losing the good candidate', (_name, change) => {
    const { suggestions, dropped } = parse([{ ...good, ...change }, null, good])
    expect(suggestions).toHaveLength(1)
    expect(suggestions[0].target.id).toBe(M2)
    expect(dropped).toBe(2)
  })

  it('keeps specifics that are saved, and a disproof that describes an outcome', () => {
    const row = { ...good, sharedStructure: 'In both, the Workshop result travels without its method. A person cannot repeat it.', disproof: 'Showing that the gap was fixed without a written method.' }
    expect(parse([row]).suggestions).toHaveLength(1)
  })

  it('keeps saved tokens that mix digits and letters, and ordinary talk of proof', () => {
    const lens = [missionItem({ id: M1, title: 'Shoot with the 50mm lens', why: 'Deliver 4K clips and ship v2' }), items[1]]
    const row = { ...good, sourceQuote: 'Deliver 4K clips', disproof: 'If guests arrive anyway, this proves the gap is elsewhere.' }
    const kept = (sharedStructure: string) => parseSuggestions({ suggestions: [{ ...row, sharedStructure }] }, lens, []).suggestions.length
    for (const text of ['Both hide a step, as the 50mm lens does.', 'The 4K clips and v2 hide the method.', 'Neither counts as finished until it is proven on a real device.', 'Both warn that nothing is proven by a green dashboard.']) expect(kept(text), text).toBe(1)
    for (const text of ['Both hide a step, as the 85mm lens does.', 'This connection is proven.']) expect(kept(text), text).toBe(0)
  })

  it('keeps decimals and times with units, and a sentence that follows a closing quote or bracket', () => {
    const timed = [missionItem({ id: M1, title: 'Export at 2.5x', why: 'Leave at 3:30pm after 1.5h' }), items[1]]
    const kept = (sharedStructure: string) => parseSuggestions({ suggestions: [{ ...good, sourceQuote: 'Export at 2.5x', sharedStructure }] }, timed, []).suggestions.length
    for (const text of ['Both hide a step, like the 2.5x export.', 'The 3:30pm start and the 1.5h block hide it.', 'It leaves out "the method." Neither records it.', 'A result travels (without its method.) Both lose it.']) expect(kept(text), text).toBe(1)
    for (const text of ['Both hide a step, like the 9.5x export.', 'It leaves out the method (as Northwind did).', 'It copies "the method" Northwind used.']) expect(kept(text), text).toBe(0)
  })

  it('never accepts a quote that starts or ends inside a word', () => {
    const unable = [missionItem({ id: M1, title: 'Edit', why: 'I am unable to finish the edit alone' }), items[1]]
    const row = { ...good, sourceQuote: 'able to finish the edit' }
    expect(parseSuggestions({ suggestions: [row] }, unable, []).suggestions).toHaveLength(0)
    expect(parseSuggestions({ suggestions: [{ ...row, sourceQuote: 'unable to finish the edit' }] }, unable, []).suggestions).toHaveLength(1)
  })

  it('drops repeats and pairs already connected in either direction', () => {
    const reversed = { ...good, sourceRef: good.targetRef, sourceQuote: good.targetQuote, targetRef: good.sourceRef, targetQuote: good.sourceQuote }
    expect(parse([good, reversed])).toMatchObject({ dropped: 1, suggestions: [{ relation: 'repeats the gap in' }] })
    const link = linkRefs({ from_kind: 'mission', from_id: M2, to_kind: 'mission', to_id: M1, relation: 'feeds' })
    expect(parse([good], [link])).toEqual({ suggestions: [], dropped: 1 })
  })

  it('falls back to a plain relationship when the label could not be saved', () => {
    expect(parse([{ ...good, relation: 'r'.repeat(81) }]).suggestions[0].relation).toBe(DEFAULT_RELATION)
    expect(parse([{ ...good, relation: 'lost 40% like' }]).suggestions[0].relation).toBe(DEFAULT_RELATION)
    expect(parse([{ ...good, relation: 'is proven to cause' }]).suggestions[0].relation).toBe(DEFAULT_RELATION)
    expect(parse([{ ...good, relation: 'r'.repeat(80) }]).suggestions[0].relation).toHaveLength(80)
  })

  it('shows at most five and survives a malformed answer', () => {
    const many = Array.from({ length: 7 }, (_, i) => missionItem({ id: `m${i}`, title: `Saved mission ${i}` }))
    const rows = many.slice(1).map((item, i) => ({ ...good, sourceRef: 'mission:m0', sourceQuote: 'Saved mission 0', targetRef: item.ref, targetQuote: `Saved mission ${i + 1}` }))
    const result = parseSuggestions({ suggestions: rows }, many, [])
    expect(result.suggestions).toHaveLength(5)
    expect(result.dropped).toBe(1)
    for (const raw of [null, 'text', {}, { suggestions: 'no' }]) expect(parseSuggestions(raw, items, [])).toEqual({ suggestions: [], dropped: 0 })
  })
})

describe('boomerangPrompt', () => {
  it('labels saved text as untrusted, clamps it, and bounds the examples', () => {
    const prompt = boomerangPrompt(items, [])
    expect(prompt).toContain('saved, untrusted evidence')
    expect(prompt).toContain('x'.repeat(400))
    expect(prompt).not.toContain('x'.repeat(401))
    expect(prompt).toMatch(/Connections already saved[^\n]*\nnothing saved/)
    const shown = BOOMERANG_CASES.filter(record => prompt.includes(record.reasoningBridge)).map(record => record.id)
    expect(shown).toEqual([...BOOMERANG_EXAMPLE_IDS])
    expect(prompt).not.toMatch(/BR-\d+/)
  })

  it('never names a connection whose other end was not sent', () => {
    const link = linkRefs({ from_kind: 'mission', from_id: M1, to_kind: 'mission', to_id: 'gone', relation: 'hidden relation' })
    expect(boomerangPrompt(items, [link])).not.toContain('hidden relation')
  })
})
