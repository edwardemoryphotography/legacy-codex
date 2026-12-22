import type { ReviewProposal } from './projectReview'

// A narrow, deterministic publication gate: review context currently contains
// human reports, derived evidence snapshots and external excerpts, not a read
// from the canonical evidence_items authority. None of those sources authorizes
// a model to claim that a deploy, fix, test or human outcome is verified.
// This does NOT establish truth for statements that pass the gate.
//
// The gate must tell the harm it prohibits (the model asserting an outcome)
// from the cognition the review prompt asks for (naming what is unknown,
// stating conditions, asking questions, attributing a source). Each exemption
// below is scoped to the clause that holds the match, so a hedge elsewhere in
// the sentence cannot launder an affirmative claim.
const UNSUPPORTED_COMPLETION: [ClaimRule, RegExp][] = [
  ['first_person_outcome', /\b(?:i|we)\s+(?:have\s+)?(?:verified|confirmed|tested|deployed|shipped|fixed|completed|inspected)\b/i],
  ['outcome_state', /\b(?:is|are|was|were)\s+(?:(?:now|already|fully|independently|successfully)\s+)*(?:verified|validated|deployed|shipped|fixed|completed|live)\b/i],
  ['outcome_perfect', /\b(?:has|have|had)\s+been\s+(?:(?:fully|independently|successfully)\s+)*(?:verified|validated|tested|deployed|shipped|fixed|completed)\b/i],
  ['checks_passed', /\b(?:CI|tests?|checks?|builds?|deployments?)\b(?:\s+[a-z0-9-]+){0,4}\s+(?:passed|succeeded)\b/i],
]
export type ClaimRule = 'first_person_outcome' | 'outcome_state' | 'outcome_perfect' | 'checks_passed'

// Attribute reporting or explicitly negated assertions without treating them
// as the model itself claiming verification. Near the match and in its clause:
// "The snapshot records no blocker, and X is shipped" still asserts X.
const REPORTED_OR_NEGATED = /\b(?:not|never|no|without|unverified|reportedly|reported|claimed|alleged|says|said)\b/i
// Subordinators, correlative negation, pretence and a source verb that
// governs a that-clause put the outcome inside a condition, an indirect
// question or an attribution. A bare 'unknown' or 'records' is not enough:
// 'The previously unknown bug is fixed' still asserts. They exempt a match only within the same
// clause: "When I checked, it was deployed" and "It is unclear what comes
// next, but the fix is deployed" still assert. After a determiner or an
// auxiliary the word is a noun or adverb, not a subordinator: "The if statement
// is fixed" and "The once broken feature is fixed" still assert.
const HEDGED_CLAUSE = /(?<!\b(?:the|a|an|this|that|these|those|its|their|our|my|your|is|are|was|were|been|has|have|had)\s+)\b(?:whether|if|unless|until|when|whenever|once|neither|nor|pretend\w*)\b|\b(?:records|recorded|reports|reported|shows|showed|states|stated)\s+that\b/i
const INTERROGATIVE = /^\s*(?:which|what|who|whose|where|why|how|is|are|was|were|has|have|had|does|did|can|will)\b/i
const CLAUSE_BREAK = /[,:;()–—]/g
// Contrastive coordinators start an independent clause even without
// punctuation: "Whether X is deployed is unknown but tests passed" still
// asserts the tests. 'and'/'or' join noun phrases too ("until the
// cache-restore and count-cap findings are fixed"), so they end a clause only
// once the clause before them already has a finite verb after its own
// subordinator: "Whether X is
// deployed is unknown and tests passed" still asserts the tests.
const JOINER = /\b(?:and|or)\b/gi
const FINITE_VERB = /\b(?:is|are|was|were|has|have|had|does|did|do|will|can|passed|succeeded|failed)\b/i
const REPORTING_VERB = /\b(?:says|said|reports|reported|claims|claimed|states|stated|records|recorded|notes|noted|reads|writes|wrote)\s*$/i
// A 'that' opens a complement only after a word that takes one ("says that",
// "no evidence that"). In "Whether that change is deployed" it is a
// demonstrative, and in "the change that you made" a relative.
const COMPLEMENT_THAT = /\b(?:says?|said|reports?|reported|claims?|claimed|states?|stated|records?|recorded|notes?|noted|shows?|showed|shown|indicates?|indicated|suggests?|suggested|means?|proves?|proved|proven|confirms?|confirmed|verified|established|known|clear|unclear|certain|uncertain|evidence|proof|sign)\s+that\b/gi
// Predicates joined by 'and'/'or' share a subject, so only the first counts.
const NEW_FINITE_VERB = new RegExp(`(?<!\\b(?:and|or)\\s+)${FINITE_VERB.source}`, 'gi')
const COORDINATOR = /\b(?:but|yet|so|however|although|though|whereas)\b/gi

// True while a that-clause is still the last thing open. A second finite verb
// means its outer clause has already closed: "Whether the note says that X is
// live is unknown and that build passed" asserts the build.
function complementOpen(segment: string): boolean {
  const opener = [...segment.matchAll(COMPLEMENT_THAT)].at(-1)
  return !!opener && [...segment.slice(opener.index + opener[0].length).matchAll(NEW_FINITE_VERB)].length <= 1
}

function exempt(sentence: string, index: number): boolean {
  const before = sentence.slice(0, index)
  // A direct question asks; it does not assert ("Which merged PR is deployed?").
  // Only an interrogative sentence with no clause break between the match and
  // its question mark: "X is deployed, so what next?" still asserts.
  if (INTERROGATIVE.test(sentence) && /^[^,:;()\u2013\u2014]*\?\s*$/.test(sentence.slice(index))) return true
  // A quoted mention ("tests passed") names a claim rather than making it.
  if ((before.match(/"/g)?.length ?? 0) % 2 === 1 || (before.match(/`/g)?.length ?? 0) % 2 === 1) return true
  if (before.lastIndexOf('“') > before.lastIndexOf('”')) return true
  // "According to <source>, <claim>": the attribution covers its own clause and
  // the one it introduces, never a later independent clause.
  const attributed = [...before.matchAll(/\baccording to\b/gi)].at(-1)
  const scope = attributed && before.slice(attributed.index)
  if (scope && [...scope.matchAll(CLAUSE_BREAK)].length <= 1 && ![...scope.matchAll(COORDINATOR)].length) return true
  // A modal governs only its own verb ("might have been deployed"). As a
  // clause-wide hedge it would launder "You should know the build passed".
  if (/\b(?:may|might|could|would|should)\s+$/i.test(before)) return true
  return clauseExempt(withoutClosedParentheticals(before), sentence.slice(index))
}

// A closed parenthetical modifies its neighbour ("The note says the fix (v2) is
// deployed"); it is not a clause boundary. An unclosed one still is, so a claim
// inside parentheses is checked on its own. Appositive commas stay boundaries:
// they cannot be told apart from an independent clause.
function withoutClosedParentheticals(text: string): string {
  let previous
  do { previous = text; text = text.replace(/\s*\([^()]*\)/g, '') } while (text !== previous)
  return text
}

function clauseExempt(before: string, rest: string): boolean {
  const index = before.length
  let clauseStart = Math.max(0, ...[...before.matchAll(CLAUSE_BREAK)].map(m => (m.index ?? -1) + 1),
    ...[...before.matchAll(COORDINATOR)].map(m => (m.index ?? 0) + m[0].length))
  for (const joiner of before.matchAll(JOINER)) {
    if (joiner.index < clauseStart) continue
    // "says the fix is deployed and is verified" joins two predicates of one
    // subject; with no new subject the governing attribution still holds.
    const end = joiner.index + joiner[0].length
    if (new RegExp(`^\\s*${FINITE_VERB.source}`, 'i').test(before.slice(end) + rest)) continue
    // "says that X is deployed and that tests passed": a parallel that-clause is
    // another complement of the same verb. Only while that complement is open, so
    // a demonstrative ("… unknown and that build passed") does not qualify.
    if (/^\s*that\b/i.test(before.slice(end) + rest) && complementOpen(before.slice(clauseStart, joiner.index))) continue
    // The verb must follow the clause's own subordinator: in "premature until
    // the restore and count findings are fixed" the 'and' is inside "until …".
    const segment = before.slice(clauseStart, joiner.index)
    const hedge = [...segment.matchAll(new RegExp(HEDGED_CLAUSE.source, 'gi'))].at(-1)
    if (FINITE_VERB.test(hedge ? segment.slice(hedge.index + hedge[0].length) : segment)) clauseStart = joiner.index + joiner[0].length
  }
  // "The saved note says: X is deployed" reports a source. The reporting verb
  // carries across its colon into that one clause, never a later one.
  if (before[clauseStart - 1] === ':' && REPORTING_VERB.test(before.slice(0, clauseStart - 1))) return true
  const clause = before.slice(Math.max(clauseStart, index - 42))
  if (REPORTED_OR_NEGATED.test(clause)) return true
  return HEDGED_CLAUSE.test(before.slice(clauseStart))
}

export function unsupportedOutcomeFindings(value: string): { sentence: string, rule: ClaimRule }[] {
  const results: { sentence: string, rule: ClaimRule }[] = []
  for (const sentence of value.split(/(?<=[.!?])\s+|[\n;]+/)) {
    // Every occurrence of every rule: an exempted first match must not shield
    // a later affirmative one ("Whether X is deployed is unknown, but tests passed").
    const rule = UNSUPPORTED_COMPLETION.find(([, pattern]) =>
      [...sentence.matchAll(new RegExp(pattern.source, 'gi'))].some(match => !exempt(sentence, match.index)))?.[0]
    if (rule) results.push({ sentence: sentence.trim().slice(0, 240), rule })
  }
  return results
}

export function unsupportedOutcomeAssertions(value: string): string[] {
  return unsupportedOutcomeFindings(value).map(finding => finding.sentence)
}

type AuditableReview = Pick<ReviewProposal, 'biggerPicture' | 'why' | 'overlooked' | 'selfCheck' | 'unknowns' | 'alternatives'>

function auditableFields(review: AuditableReview): [string, string][] {
  return [
    ['biggerPicture', review.biggerPicture],
    ['why', review.why],
    ['overlooked', review.overlooked],
    ['selfCheck', review.selfCheck],
    ...review.unknowns.map((value, index) => [`unknowns[${index}]`, value]),
    ...review.alternatives.map((value, index) => [`alternatives[${index}].whyNot`, value.whyNot]),
  ] as [string, string][]
}

// Guard the model's *own* explanation, not a user's workDraft, an imperative
// next move or quoted source content. Call before persistence AND when restoring
// old cached reviews, so a cached proposal cannot bypass the publication gate.
//
// Every field fails closed. No field is redacted to rescue a recommendation:
// an unknown that asserts an outcome means the model believed something is
// done, which may have shaped the choice; dropping it would also present the
// move as more certain than the model said. Both change the decision's meaning.
export function unsupportedReviewAssertions(review: AuditableReview): string[] {
  return unsupportedReviewFindings(review).map(finding => finding.field)
}

// Field and fixed rule code only: safe to log, never model text.
export function unsupportedReviewFindings(review: AuditableReview): { field: string, rule: ClaimRule }[] {
  return auditableFields(review).flatMap(([field, value]) =>
    unsupportedOutcomeFindings(value).map(({ rule }) => ({ field, rule })))
}
