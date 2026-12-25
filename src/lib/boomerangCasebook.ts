import { INCIDENT_CANDIDATES, casebookEvidenceLayers, renderEvidenceLayers, renderIncidentCandidate } from './incidentCandidates'

// Public-safe historical evidence index. Not a persisted, human-confirmed
// lesson store, and not a model instruction stream. Private origin content is
// deliberately NOT copied into this public repository.
export type BoomerangRecordStatus = 'origin-documented' | 'engineering-documented' | 'candidate' | 'user-verified-fix'
export type BoomerangEvidence = { label: string; access: 'public' | 'restricted'; url?: string }
export type BoomerangCase = {
  id: string
  era: string
  title: string
  sourceDomain: string
  targetDomain: string
  sharedStructure: string
  reasoningBridge: string
  practicalConsequence: string
  evidenceRequired: string
  recordStatus: BoomerangRecordStatus
  inheritance: 'not-demonstrated'
  sources: readonly BoomerangEvidence[]
}

export const BOOMERANG_CASES: readonly BoomerangCase[] = [
  {
    "id": "BR-001",
    "era": "2025-11",
    "title": "Challenge agreeable answers",
    "sourceDomain": "Original November session: a model's agreeable interpretation was challenged",
    "targetDomain": "Later agent recommendations and product claims",
    "sharedStructure": "Confidence and agreement cannot substitute for an accurate conclusion",
    "reasoningBridge": "Both the first answer and future recommendations can sound persuasive while hiding an untested premise",
    "practicalConsequence": "Require alternatives, limitations, and evidence checks before adopting consequential claims",
    "evidenceRequired": "Observe a later relevant answer correct an unsupported assumption without the owner challenging it again",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Nov 2–3, 2025 owner session archive (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "Builder continuity correction",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md"
      }
    ]
  },
  {
    "id": "BR-002",
    "era": "2025-11",
    "title": "Chronology changes meaning",
    "sourceDomain": "An early correction distinguished an event from the later analysis of that event",
    "targetDomain": "Project histories, provenance, retrospectives",
    "sharedStructure": "Sequence and causal interpretation depend on exact event time and interpretation time",
    "reasoningBridge": "When the timeline changed, the explanation of how an idea emerged changed too",
    "practicalConsequence": "Keep event, discovery, documentation, and deployment dates separate",
    "evidenceRequired": "Reconstruct a later event with correctly distinguished times from its sources",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Nov 2–3, 2025 owner session archive (restricted Notion source)",
        "access": "restricted"
      }
    ]
  },
  {
    "id": "BR-003",
    "era": "2025-11",
    "title": "Drift detection is part of reasoning",
    "sourceDomain": "An apparent content strategy drifted away from its original question",
    "targetDomain": "Long-running human-AI projects and autonomous agents",
    "sharedStructure": "A locally productive thread can violate the governing goal",
    "reasoningBridge": "The user noticed objective drift before a polished but irrelevant answer became the deliverable",
    "practicalConsequence": "Recheck the original outcome whenever suggestions multiply or context shifts",
    "evidenceRequired": "Later agent identifies and corrects drift before being reminded",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Nov 2–3, 2025 owner session archive (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md"
      }
    ]
  },
  {
    "id": "BR-004",
    "era": "2025-11",
    "title": "The end state precedes the medium",
    "sourceDomain": "A requested post exposed a deeper need to translate ideas into usable infrastructure",
    "targetDomain": "Website, app, newsletter and agent design choices",
    "sharedStructure": "The surface artifact is not necessarily the real outcome",
    "reasoningBridge": "A post was one possible vehicle; the governing goal was a reusable way to preserve and execute thinking",
    "practicalConsequence": "Infer the durable outcome before choosing its container",
    "evidenceRequired": "A fresh brief receives a fitting product form without assuming the original medium",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Nov 2–3, 2025 owner session archive (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-005",
    "era": "2025-11",
    "title": "Distribution is not preservation",
    "sourceDomain": "An assumed publishing platform was irrelevant to the purpose of the original document",
    "targetDomain": "Long-term reference, learning and cross-agent continuity",
    "sharedStructure": "Reach and durable retrievability optimize for different things",
    "reasoningBridge": "A shareable channel might circulate a lesson yet fail to keep it findable and reconstructable later",
    "practicalConsequence": "Give canonical references stable ownership; treat platforms as distribution surfaces",
    "evidenceRequired": "A future handoff finds the governing source after the original channel disappears",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Nov 2–3, 2025 owner session archive (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-006",
    "era": "2025-11",
    "title": "The conversation is part of the artifact",
    "sourceDomain": "The original session's challenge–reflection–correction cycle was reconstructed into seven phases",
    "targetDomain": "Agent onboarding, teaching and future collaboration",
    "sharedStructure": "The process that generates a sound result can itself be transferred",
    "reasoningBridge": "Extracting critical turns made the collaboration reproducible beyond the specific output",
    "practicalConsequence": "Preserve the decision/correction mechanism, not just the final answer",
    "evidenceRequired": "A fresh agent follows the phases on unrelated real work without a complete replay",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Nov 2–3, 2025 owner session archive (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-007",
    "era": "2025-11",
    "title": "Work backward from prerequisites",
    "sourceDomain": "An unrealized creative workshop ambition revealed the gap between a clear destination and the infrastructure needed to reach it",
    "targetDomain": "Mission planning and feasible next actions",
    "sharedStructure": "Seeing the end state does not mean execution prerequisites already exist",
    "reasoningBridge": "Both creative production and software delivery require concrete dependencies before the finish line can be claimed",
    "practicalConsequence": "Derive the next feasible move backward from explicit acceptance criteria and real constraints",
    "evidenceRequired": "A later project surfaces a missing prerequisite before committing an infeasible plan",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Nov 2–3, 2025 owner session archive (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/nextaction-contract-2026-11-03.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/nextaction-contract-2026-11-03.md"
      }
    ]
  },
  {
    "id": "BR-008",
    "era": "2025-11",
    "title": "Teach the method, not only the result",
    "sourceDomain": "The original archive identified stories, people, artifacts and structures as different means of transmission",
    "targetDomain": "Knowledge handoffs, mentoring and Legacy Relay",
    "sharedStructure": "A valuable outcome becomes more reusable when its generating method can be inherited",
    "reasoningBridge": "The same human insight can travel through distinct representations if its conditions and reasoning survive",
    "practicalConsequence": "Preserve a clear operating rule and its boundaries rather than only an example",
    "evidenceRequired": "An independent recipient makes a better decision without reenacting the original difficulty",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Nov 2–3, 2025 owner session archive (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-009",
    "era": "2026-08",
    "title": "The build became the explanation",
    "sourceDomain": "Implementation accumulated routing, evidence, corrections, persistence and product boundaries",
    "targetDomain": "Reconstructing the creator's higher-order intent from code and artifacts",
    "sharedStructure": "Many independent consequences can reveal the latent architecture that produced them",
    "reasoningBridge": "Read the same artifact graph forward from intent and backward from implementation; compare reconstructed invariants",
    "practicalConsequence": "Run bidirectional reconstruction before declaring a major vision change",
    "evidenceRequired": "A fresh agent reconstructs the established North Star solely from supported artifacts",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Aug 9, 2026 origin conversation (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-010",
    "era": "2026-08",
    "title": "Clearer evidence is not a changed vision",
    "sourceDomain": "The receiving model interpreted old intent differently once the implementation became legible",
    "targetDomain": "Historical product narratives and later model sessions",
    "sharedStructure": "Observability of intent is distinct from evolution of intent",
    "reasoningBridge": "A clearer explanation can be mistaken for a newly expanded objective",
    "practicalConsequence": "Separate genuine owner decisions from later improved reconstruction",
    "evidenceRequired": "A cold-start agent identifies the same governing outcome without inventing a pivot",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Aug 9, 2026 origin conversation (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-011",
    "era": "2026-08",
    "title": "Preserve learned capability, not all history",
    "sourceDomain": "The live goose analogy compressed a recursion and inheritance pattern",
    "targetDomain": "Cross-session agent knowledge and durable rules",
    "sharedStructure": "Useful legacy is what future decisions can inherit, not maximum transcript storage",
    "reasoningBridge": "The metaphor and software both carry information forward only if the lesson survives in operative structure",
    "practicalConsequence": "Propose rule → confirm provenance/conditions → change a relevant future decision",
    "evidenceRequired": "An unrelated real task improves without re-supplying the original correction",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Aug 9, 2026 origin conversation (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-012",
    "era": "2026-08",
    "title": "A distant analogy can be a compressed theorem",
    "sourceDomain": "A sudden comparison to migrating geese expressed the same feedback structure being discussed",
    "targetDomain": "Reasoning over unrelated business, code and human experiences",
    "sharedStructure": "Different domains may instantiate the same higher-order relation",
    "reasoningBridge": "The missing bridge must be decompressed from source → target → invariant, not guessed from shared keywords",
    "practicalConsequence": "Treat surprising analogies as hypotheses; test them against evidence and rival explanations",
    "evidenceRequired": "A novel source/target pair yields a justified and actionable bridge, or a defensible rejection",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Aug 9, 2026 origin conversation (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-013",
    "era": "2026-08",
    "title": "MasterChef means applying, not repeating",
    "sourceDomain": "The Goose Cookbook was declared standing doctrine across builders",
    "targetDomain": "Future agents presented with new and different conditions",
    "sharedStructure": "Reading instructions is not demonstrated competent execution",
    "reasoningBridge": "A model can quote a recipe without performing the cross-domain reconstruction it demands",
    "practicalConsequence": "Require the next agent to demonstrate the cognitive move on fresh real material",
    "evidenceRequired": "Fresh-instance test shows the actual bridge and its practical consequence",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-014",
    "era": "2026-08",
    "title": "Misunderstanding becomes requirements",
    "sourceDomain": "Repeated local misreadings forced additional interfaces, rules and proofs",
    "targetDomain": "Requirements discovery and human–AI product design",
    "sharedStructure": "A correction can expose a missing structural support rather than just a bad answer",
    "reasoningBridge": "Each failure to reconstruct intent showed which representation or constraint had not survived",
    "practicalConsequence": "Turn corrected misreadings into tests, interfaces or durable constraints",
    "evidenceRequired": "A different agent no longer repeats the same misinterpretation",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Aug 9, 2026 origin conversation (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md"
      }
    ]
  },
  {
    "id": "BR-015",
    "era": "2026-08",
    "title": "Follow invariants across containers",
    "sourceDomain": "An initial documentation search missed the Goose origin by following product-title files but not repository cross-references",
    "targetDomain": "Research, archaeology and agent memory retrieval",
    "sharedStructure": "High-value causal evidence can live outside the obvious named corpus",
    "reasoningBridge": "The repeated outcome was visible in documents, but its origin lived in linked doctrine",
    "practicalConsequence": "Search by behavior, cross-reference and invariant before declaring a corpus complete",
    "evidenceRequired": "A later cross-repository synthesis locates the governing source without the owner naming its file",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md"
      }
    ]
  },
  {
    "id": "BR-016",
    "era": "2026-08",
    "title": "Preserve meaning across representations",
    "sourceDomain": "The same intent appeared as language, schema, routing, UI and deployment rules",
    "targetDomain": "Human-to-agent and agent-to-agent transfers",
    "sharedStructure": "The representation can change while the underlying constraint stays invariant",
    "reasoningBridge": "A route, persisted action and visible interface serve different substrates of one human outcome",
    "practicalConsequence": "Verify intent/constraints survive each handoff, not merely that data arrived",
    "evidenceRequired": "An interrupted different-model agent resumes with the correct outcome and restrictions",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-017",
    "era": "2026-07–08",
    "title": "Separate the human product from builder operations",
    "sourceDomain": "Legacy Codex and Foundry repeatedly crossed navigation and responsibility boundaries",
    "targetDomain": "Single-front-door architecture and internal execution tooling",
    "sharedStructure": "Human goals and technical execution status must be linked but not conflated",
    "reasoningBridge": "Foundry's deployment/agent mechanics are evidence for Codex, not a replacement human-facing product",
    "practicalConsequence": "Keep Codex as the front door and Foundry as internal support",
    "evidenceRequired": "An owner can complete a human mission without needing to navigate builder internals",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/architecture/data-ownership.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/architecture/data-ownership.md"
      }
    ]
  },
  {
    "id": "BR-018",
    "era": "2026-08",
    "title": "Mission, Action and Evidence own different truths",
    "sourceDomain": "A live Mission migration disagreed with an earlier canonical data decision",
    "targetDomain": "Database ownership and decision provenance",
    "sharedStructure": "Implemented tables are not automatically canonical meaning",
    "reasoningBridge": "The shipped schema did not alone authorize redefinition of outcomes, executable work or evidence",
    "practicalConsequence": "Preserve Mission=outcome, Action=work, evidence_items=atomic evidence, events=audit",
    "evidenceRequired": "New flows use one canonical owner for each concept without parallel truth",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/architecture/data-ownership.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/architecture/data-ownership.md"
      }
    ]
  },
  {
    "id": "BR-019",
    "era": "2026-08",
    "title": "Merged is not Live",
    "sourceDomain": "A successful deploy notification arrived amid recurring Vercel/Supabase incidents",
    "targetDomain": "Shipping claims, CI and runtime trust",
    "sharedStructure": "Each rung of completion needs independent evidence",
    "reasoningBridge": "Code merge, hosted build, runtime request and actual human acceptance test different things",
    "practicalConsequence": "Report Merged → Deployed → Runtime Verified → Live separately",
    "evidenceRequired": "A future release cannot be called live from a green build alone",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/58",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/58"
      }
    ]
  },
  {
    "id": "BR-020",
    "era": "2026-08",
    "title": "Verification discovers hidden defects",
    "sourceDomain": "A live RLS correction revealed a second grants problem during verification",
    "targetDomain": "Security repair and deployment gating",
    "sharedStructure": "Checking the fix can expose adjacent invariant violations that the original patch missed",
    "reasoningBridge": "The verification step changed the actual hardening outcome rather than merely approving it",
    "practicalConsequence": "Test permissions and neighboring boundaries after the first repair",
    "evidenceRequired": "Production read/write permissions satisfy the exact owner and role contract",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/58",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/58"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/architecture/data-ownership.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/architecture/data-ownership.md"
      }
    ]
  },
  {
    "id": "BR-021",
    "era": "2026-08",
    "title": "Current truth needs a dated lineage",
    "sourceDomain": "Historical plans were stale while operational state had changed",
    "targetDomain": "Canonical docs and long-running agent plans",
    "sharedStructure": "Preserving history and reflecting current reality are compatible",
    "reasoningBridge": "Overwriting the old plan hides provenance; blindly following it creates regressions",
    "practicalConsequence": "Append reconciliation with verified date/source instead of silently rewriting history",
    "evidenceRequired": "A later agent honors current state and can still reconstruct prior decisions",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md"
      }
    ]
  },
  {
    "id": "BR-022",
    "era": "2026-08",
    "title": "One canonical doctrine, many agents",
    "sourceDomain": "The Goose principle needed distribution to different coding agents",
    "targetDomain": "Model routing and cross-tool work",
    "sharedStructure": "Duplicated paraphrases drift; one reviewable authority can travel across tools",
    "reasoningBridge": "Shared source and reviewed projections preserve the same instruction across different model contexts",
    "practicalConsequence": "Keep Goose Cookbook canonical; test its projections and handoff inheritance",
    "evidenceRequired": "A fresh builder receives and applies the same owner intent without a custom retelling",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md"
      }
    ]
  },
  {
    "id": "BR-023",
    "era": "2026-09–10",
    "title": "Resume the commitment, not the chat",
    "sourceDomain": "Persistent actions, correction chains and unfinished mission recovery were developed separately",
    "targetDomain": "Interrupted work across browser and agent sessions",
    "sharedStructure": "Continuity requires executable state plus why and what remains",
    "reasoningBridge": "A stored transcript alone cannot reveal the exact unfinished action or its constraints",
    "practicalConsequence": "Resume from canonical action identity, notes, constraints and evidence",
    "evidenceRequired": "Real save → interrupt → reload → resume repeats the chosen work without losing the owner outcome",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/nextaction-contract-2026-11-03.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/nextaction-contract-2026-11-03.md"
      }
    ]
  },
  {
    "id": "BR-024",
    "era": "2026-10",
    "title": "Acknowledgment is not downstream repair",
    "sourceDomain": "An assistant could acknowledge a correction while leaving dependent conclusions unchanged",
    "targetDomain": "Claim integrity and learning from failed conversations",
    "sharedStructure": "A revision only matters when it updates affected decisions",
    "reasoningBridge": "A plausible explanation or apology can coexist with the original harmful recommendation",
    "practicalConsequence": "Trace original claim → correction → dependent outputs → next relevant behavior",
    "evidenceRequired": "On a new real case the dependent action changes without repeated owner intervention",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Oct 7, 2026 MasterChef account (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md"
      }
    ]
  },
  {
    "id": "BR-025",
    "era": "2026-10",
    "title": "Carry discernment with care",
    "sourceDomain": "Teaching from mistakes aimed to spare a future person the avoidable struggle",
    "targetDomain": "Legacy Relay and owner-to-recipient learning",
    "sharedStructure": "Transfer useful judgment without copying authority or replaying hardship",
    "reasoningBridge": "A valuable lesson must include why/when it applies and preserve the recipient's agency",
    "practicalConsequence": "Transmit provenance, boundaries and the right to challenge rather than demand trust",
    "evidenceRequired": "A consenting recipient reconstructs and uses the lesson independently on a relevant real problem",
    "recordStatus": "origin-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Oct 7, 2026 MasterChef account (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md"
      }
    ]
  },
  {
    "id": "BR-026",
    "era": "2026-10",
    "title": "Do not confuse claims with their verification",
    "sourceDomain": "A reported model explanation, a visible artifact, a deployed component and a self-check had been conflated",
    "targetDomain": "AI accountability and engineering review",
    "sharedStructure": "Reported, observed, inferred, implemented and independently verified are different states",
    "reasoningBridge": "An explanation of a failure is another evidence-requiring claim; a retraction needs justification",
    "practicalConsequence": "Keep contestable claim/evidence chains, repair impacted decisions, and never penalize justified correction",
    "evidenceRequired": "An independent review identifies unsupported premises before acting",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Oct 7, 2026 MasterChef account (restricted Notion source)",
        "access": "restricted"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/claim-integrity-2026-11-02.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/claim-integrity-2026-11-02.md"
      }
    ]
  },
  {
    "id": "BR-027",
    "era": "2026-10",
    "title": "Three pages must not become five",
    "sourceDomain": "A real external user's three-page assignment received a five-page writing budget",
    "targetDomain": "Any generated quantity plan: pages, slides, words, minutes or hours",
    "sharedStructure": "Declared numeric constraints must be enforced on the resulting output",
    "reasoningBridge": "Saving a requirement is not sufficient when the recommendation stage silently violates it",
    "practicalConsequence": "Validate output quantities and unit types against the real finish line",
    "evidenceRequired": "A later unrelated real quantity-constrained task produces compliant output without repeating the correction",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/122",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/122"
      }
    ]
  },
  {
    "id": "BR-028",
    "era": "2026-10",
    "title": "Every output path must respect known truth",
    "sourceDomain": "First external-use defects included stale resume state, screen overflow and non-atomic Primary transitions",
    "targetDomain": "User-interface, database and generative output validators",
    "sharedStructure": "Different layers can silently or loudly violate already-declared facts",
    "reasoningBridge": "The Primary switch, stored place, screen bounds and page budget all needed end-to-end invariants",
    "practicalConsequence": "Make current constraints observable and check outputs before presentation or writes",
    "evidenceRequired": "Fresh cases respect saved position, one Primary, viewport and declared deliverable bounds",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/118",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/118"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/119",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/119"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/120",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/120"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/121",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/121"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/122",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/122"
      }
    ]
  },
  {
    "id": "BR-029",
    "era": "2026-10",
    "title": "Evidence-based structural similarity is not lexical overlap",
    "sourceDomain": "Earlier related-project retrieval preferred shared words while Goose required hidden structural matches",
    "targetDomain": "Cross-project review and later decisions",
    "sharedStructure": "Similarity of causal relationships matters more than matching vocabulary",
    "reasoningBridge": "A well-grounded connection needs source IDs, quotes, bridge, counterexample and a test",
    "practicalConsequence": "Retrieve independent candidates and label proposed bridges separately from validated lesson inheritance",
    "evidenceRequired": "A genuinely different project receives a relevant source-grounded recommendation without fresh owner cue",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/116",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/116"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/structural-transfer-2026-10-16.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/structural-transfer-2026-10-16.md"
      }
    ]
  },
  {
    "id": "BR-030",
    "era": "2026-10–11",
    "title": "A review is not a learned rule",
    "sourceDomain": "Project Review could draft lessons but production had no confirmed lesson records",
    "targetDomain": "The Codex learning ledger and future model requests",
    "sharedStructure": "A proposal, confirmed rule, retrieved context and changed behavior are separate stages",
    "reasoningBridge": "Writing a lesson into a prompt cannot establish transfer of intelligence",
    "practicalConsequence": "Require confirmation, scope, provenance, retirement and a later behavior comparison",
    "evidenceRequired": "A human-confirmed rule influences a later real decision and the difference is independently inspected",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/structural-transfer-2026-10-16.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/structural-transfer-2026-10-16.md"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/src/app/api/delta-lessons/route.ts",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/src/app/api/delta-lessons/route.ts"
      }
    ]
  },
  {
    "id": "BR-031",
    "era": "2026-10–11",
    "title": "The interface must tell the truth about cognition",
    "sourceDomain": "A visual orb and product status risked suggesting progress from decoration alone",
    "targetDomain": "Ambient UI, learning indicators and deploy status",
    "sharedStructure": "Visual representations must be consequences of observable state",
    "reasoningBridge": "A beautiful animation is not evidence of reasoning, transfer or completion",
    "practicalConsequence": "Bind cognitive visuals and status to real events; reserve boomerang signals for evidenced application",
    "evidenceRequired": "A user sees only state backed by a traceable runtime event",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/src/components/CodexOrb.tsx",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/src/components/CodexOrb.tsx"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/structural-transfer-2026-10-16.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/structural-transfer-2026-10-16.md"
      }
    ]
  },
  {
    "id": "BR-032",
    "era": "2026-10",
    "title": "A known doctrine must govern the next build",
    "sourceDomain": "A builder rediscovered the August Goose insight and required the owner to re-explain it",
    "targetDomain": "Future agent onboarding and product evolution",
    "sharedStructure": "Stored instructions do not help if the agent fails to orient from the authoritative sources",
    "reasoningBridge": "The lapse repeated the same missing-reconstruction error the Cookbook was written to prevent",
    "practicalConsequence": "Retrieve governing source graph before interpretation and encode the failure as a check",
    "evidenceRequired": "A fresh agent applies existing doctrine without reframing it as a new user vision",
    "recordStatus": "engineering-documented",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/builder-continuity-2026-10-31.md"
      }
    ]
  },
  {
    "id": "BR-033",
    "era": "2026-11",
    "title": "Outside users test assumptions that builders cannot",
    "sourceDomain": "First outside-user testing produced real interaction evidence distinct from internal green builds",
    "targetDomain": "Self-improving Codex's Primary mission and product acceptance",
    "sharedStructure": "A product's utility depends on independent humans successfully using it",
    "reasoningBridge": "The abandoned tester effort and the improvement mission share a need for external disconfirming evidence",
    "practicalConsequence": "Route genuine outside-user observations into prioritization and acceptance",
    "evidenceRequired": "A new person completes a real task and the result changes a later product decision",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/118",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/118"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/nextaction-contract-2026-11-03.md",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/nextaction-contract-2026-11-03.md"
      }
    ]
  },
  {
    "id": "BR-034",
    "era": "2026-11",
    "title": "Replace an invalid structure, do not endlessly offset it",
    "sourceDomain": "Three attempts to patch a clipped iPhone tool flyout failed in different browser contexts",
    "targetDomain": "Other UI, workflow and agent-system failures that recur after local workarounds",
    "sharedStructure": "Repeated symptom fixes can be evidence that the containing relationship is wrong",
    "reasoningBridge": "An absolutely positioned menu inside a clipped dock remained fragile; the browser-native top-layer dialog escaped that constraint",
    "practicalConsequence": "Investigate the containing architecture after repeated regressions and prefer the smallest structural replacement",
    "evidenceRequired": "Owner confirms a real new-device case; separate transfer to unrelated domains remains untested",
    "recordStatus": "user-verified-fix",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/185",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/185"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/186",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/186"
      },
      {
        "label": "https://github.com/edwardemoryphotography/legacy-codex/pull/187",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/187"
      }
    ]
  },
  {
    "id": "BR-035",
    "era": "2026-11-24",
    "title": "An interface boundary should not become a cognitive boundary",
    "sourceDomain": "During a real iPhone voice conversation, navigating to Territory ended the session; the restarted conversation could not recover the preceding discussion and distinguished a new hypothesis from memory.",
    "targetDomain": "Session, model, device and agent handoffs during interrupted work",
    "sharedStructure": "A change in presentation or transport can sever access to the intent and reasoning needed to continue, even when durable project records still exist.",
    "reasoningBridge": "The voice interruption exposes the same continuity problem as resuming work across agent boundaries (BR-023) and preserving the reasoning process (BR-006). A live connection and recoverable conversational context are different responsibilities; preserving one does not establish the other.",
    "practicalConsequence": "Separate authorized session/context ownership from individual views; preserve relevant completed turns, intent, constraints and pending work under consent and retention rules. Reconnect honestly, distinguish recovered history from inference, and require explicit termination without hidden recording or duplicate paid sessions.",
    "evidenceRequired": "On a real authorized voice session, navigate across screens and return without losing conversation; after a genuine reconnect recover the preceding topic without restatement. Verify mic termination and no duplicate sessions. Then show a distinct later handoff applying the same rule without owner restatement; neither repair nor inheritance is established yet.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "November 24, 2026 owner iPhone screenshots and incident report (restricted conversation; navigation interruption and failed recall)",
        "access": "restricted"
      },
      {
        "label": "Existing continuity contract (related target, not proof of voice repair)",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/main/docs/verification/nextaction-contract-2026-11-03.md"
      }
    ]
  },
  {
    "id": "BR-036",
    "era": "2026-11-24",
    "title": "Redundancy fails when no participant has a viable budget",
    "sourceDomain": "Production Project Review failures documented in PRs #205 and #206: a shared draft deadline produced roughly 15-second provider attempts; later fixed caps still left a fallback about two seconds.",
    "targetDomain": "Future model routing, staged agent work and other deadline-constrained fallback plans",
    "sharedStructure": "Adding alternatives cannot improve completion if scheduling and workload leave each alternative below its viable execution budget.",
    "reasoningBridge": "Equal division and later fixed caps both preserved an oversized review workload. PR #206 changed Economy to one compact pass rather than merely adjusting constants. This suggests checking operation size, contract and measured completion together before adding fallbacks. Unlike BR-034's containing-structure repair, this candidate concerns resource admission across competing execution attempts. Application to other workflows is a hypothesis, not an observed transfer.",
    "practicalConsequence": "When coordinating work under a shared deadline, measure the actual operation and model configuration, reserve a viable primary attempt, skip infeasible fallbacks and reduce workload explicitly when needed. Preserve user tier, evidence limits and consent. Conditions: deadline-bound sequential attempts with measured workload-dependent latency. Exceptions: independent parallel capacity or genuinely fast alternatives may benefit from redundancy. Do not generalize one provider measurement into a universal ranking.",
    "evidenceRequired": "The source PRs document timed-out production attempts and later live-provider probes; probes used development credentials and a minimal non-personal packet, so they do not establish production entitlement or real-mission usefulness. Provider availability, output-contract defects and request overhead are competing causes to check. On a genuinely different later task, compare grounded usefulness, completion, latency and total cost under actual constraints, without the owner repeating this correction. Keep quality and independent critique requirements explicit; a shorter pass is not automatically equivalent to Deep review.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Production timeout diagnosis and first budget repair",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/205"
      },
      {
        "label": "Repeated timeout and compact single-pass structural repair",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/206"
      },
      {
        "label": "Live provider probe report and production-verification limits",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/207"
      },
      {
        "label": "November 24 owner-authorized adaptive intelligence selection doctrine (restricted Notion source)",
        "access": "restricted"
      }
    ]
  },
  {
    "id": "BR-037",
    "era": "2026-11-24",
    "title": "A global control is only truthful when every relevant execution pathway honors it",
    "sourceDomain": "On the owner's real iPhone preview, a photograph was successfully selected and analyzed with Economy selected. The attachment route at a958872 hardcodes Claude Opus 5.5 and Home's multipart request does not transmit the selected tier.",
    "targetDomain": "Cross-feature intelligence selection, permission enforcement, spending limits, privacy and accessibility controls",
    "sharedStructure": "A shared control can advertise a system-wide constraint while an independent execution path bypasses its effective contract.",
    "reasoningBridge": "BR-028 establishes that outputs must respect declared truths; this is a distinct concrete application to propagation and enforcement of shared policy across independently implemented endpoints. A working picker and grounded analysis do not establish that the chosen execution policy was honored. This is not BR-036's budget-starvation mechanism.",
    "practicalConsequence": "Enumerate applicable execution paths; propagate and validate the selected policy at the execution boundary, use modality-capable measured routes, and expose actual selection and justified exceptions. If a path cannot honor a preference, disclose the limitation or seek authorization before an incompatible operation. Do not silently route around mandatory constraints.",
    "evidenceRequired": "Verify the actual authorized attachment request, selected tier, provider/model and outcome on the same preview; measure usefulness, latency and cost only when observed. Inspect all relevant paths and demonstrate a later distinct control is enforced without owner restatement. Exact provider usage/cost, policy repair and future inheritance are unverified. A legitimate disclosed task-specific override is not necessarily a violation.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "November 24 owner iPhone photo upload and returned analysis (restricted conversation; no photo or transcript republished)",
        "access": "restricted"
      },
      {
        "label": "Attachment endpoint at inspected commit a958872",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/a958872965b3cc0a403877fbbc2ec84b0f87e62d/src/app/api/analyze/route.ts"
      },
      {
        "label": "Home multipart submission and selected intelligence tier at inspected commit a958872",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/a958872965b3cc0a403877fbbc2ec84b0f87e62d/src/components/tabs/HomeTab.tsx"
      }
    ]
  },
  {
    "id": "BR-038",
    "era": "2026-11-28",
    "title": "A matching record ID does not acknowledge the latest revision",
    "sourceDomain": "The November 28 Living Voice review identified a Quick Capture failure path: a cloud update fails after a local edit, then a successful read replaces the pending text with the older cloud version of the same record. The shipped source confirms the path; no actual lost edit was observed.",
    "targetDomain": "Reconciling offline drafts and retried edits in other workflows, including a saved Action's resume note if that workflow supports pending local edits.",
    "sharedStructure": "Two copies can identify the same record while disagreeing about which revision reached the authoritative store. Reading the record does not acknowledge a failed write.",
    "reasoningBridge": "Quick Capture discards a pending edit because its ID matches a cloud row. A resumable workflow would repeat this error if a matching Action ID were taken as evidence that its latest note arrived. This is acknowledgment of a specific pending revision, distinct from BR-021's historical lineage and BR-035's session continuity.",
    "practicalConsequence": "Preserve the pending revision under its existing account and record identity. Clear it only after that revision is acknowledged or explicitly discarded. Keep independent edits visible as a conflict instead of blindly preferring local text. The canonical store remains authoritative for committed data; a pending edit is neither committed nor a second record.",
    "evidenceRequired": "With an authorized real edit, verify that a failed cloud update followed by a successful read of the older row leaves the edit intact and retryable, and that retry updates the same record once. Rule out local storage failure, explicit discard, deletion and concurrent edits. Show the same principle changing a separate later workflow without owner restatement to establish inheritance.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Post-merge review of Quick Capture reconciliation",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/210#discussion_r4728785178"
      },
      {
        "label": "Shipped Quick Capture source at the Living Voice merge",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/1d5790896b89b1615698246042954243b7f14e32/src/hooks/useCapture.ts"
      }
    ]
  },
  {
    "id": "BR-039",
    "era": "2026-11-29",
    "title": "Withholding a rule does not isolate its effect",
    "sourceDomain": "The November 29 cognitive architecture audit inspected Deep Project Review: the first call excludes records labeled as lessons, while the later critique sees the first draft, a different instruction and time window, and the full packet. Other artifacts can still convey the withheld rule. The measurement explicitly leaves inheritance Unknown.",
    "targetDomain": "Attributing a changed provider selection or next move to a saved lesson on a later real task.",
    "sharedStructure": "A comparison cannot isolate an intervention when its influence may reach the control through another input, or when the two runs also differ for other reasons.",
    "reasoningBridge": "The changed proposal identifies something worth inspecting. It could instead come from the critique instruction, the first draft, the actual participant, provider variability, or earlier notes carrying the same idea. BR-030 distinguishes stages of learning; this candidate specifies how a comparison can fail to identify the cause even when all stages are visible.",
    "practicalConsequence": "For a causal claim, use independent evaluations of the same frozen real task with the same starting policy, constraints and scoring. Keep the selected lesson and its derivatives out of the control without stripping legitimate facts needed by both arms. Isolate request and cache state. For routing, log the lesson match and its effect before dispatch. If shared indispensable evidence teaches the same rule, label that comparison inconclusive for attribution. Sequential critique is still useful to improve a proposal.",
    "evidenceRequired": "On a later authorized real task, document uncontaminated inputs, scoped lesson and exclusions, the decision in each arm and an independently judged outcome under the same constraints. Account for model sampling, provider availability and owner intervention. The code inspection establishes limitations of the existing measurement; no valid paired outcome or independent inheritance was observed.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Production review sequence inspected in November 29 audit",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/9e2f8620e46604543e0f3e75cc55ed9022d91a65/src/app/api/delta-review/route.ts#L103-L179"
      },
      {
        "label": "Existing transfer measurement and attribution limits",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/9e2f8620e46604543e0f3e75cc55ed9022d91a65/src/lib/structuralTransfer.ts#L72-L108"
      },
      {
        "label": "November 29 cognitive architecture audit and proof plan (restricted owner report)",
        "access": "restricted"
      }
    ]
  },
  {
    "id": "BR-040",
    "era": "2026-11-30",
    "title": "Use canonical identity to resume work, not a display label",
    "sourceDomain": "The November 30 verification found an actual unfinished action with a 302-character title. Project Review required copying the exact title into a field limited to 240 characters and withheld the title under that limit. The action was therefore ineligible through the review path. Production also recorded a refusal, but its original diagnostics could not attribute that refusal to this specific defect.",
    "targetDomain": "Resuming an existing conversation or other saved work from a shortened, renamed or regenerated label.",
    "sharedStructure": "An eligible record becomes unreachable when a consumer treats a bounded or mutable display string as its identity.",
    "reasoningBridge": "The saved action already had a stable ID, but a second identity test still depended on text that the consumer could not represent. Conversation recovery has the same dependency if it keys continuity to a generated label rather than a conversation ID. BR-038 is about acknowledgment of a revision after identity is known; this candidate is about reaching the correct record in the first place.",
    "practicalConsequence": "Resolve an authorized stable reference to the canonical record, validate its ownership, current status and linkage, then derive the display label from that record. Keep presentation limits on generated output; do not let a valid ID silently relabel different work. Where a stable reference is absent or ambiguous, clarify rather than inventing a match.",
    "evidenceRequired": "Verify on real saved work that a title beyond display bounds resolves to the original record, carries its return note through reload and never offers to save a duplicate as part of Resume. Test separately for an archived record or a stale reference. Record an independent later application to a distinct workflow before claiming inheritance. The shipped repair and a separate production refusal are documented; end-to-end acceptance of the repaired path has not been observed.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "November 30 verification report, section 4 and candidate principle 3",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/4ebb31ff052c5bc8f42885cb9cf630ad4bef7f61/docs/verification/gate2-and-continuity-2026-11-30.md"
      },
      {
        "label": "Canonical Resume repair and documented verification limits",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/229"
      }
    ]
  },
  {
    "id": "BR-041",
    "era": "2026-12-01",
    "title": "A safeguard must tell the harm it prohibits from the cognition it protects",
    "sourceDomain": "On November 30 a production Project Review passed the parser and was then refused because its first unknown tripped the claim-integrity gate. Run over the repository's own prose, the gate also held indirect questions, conditions, correlative negation and quoted mentions: the uncertainty the review prompt asks the model to disclose. The engineering digest the review now reads itself wrote 'checks passed', the phrase the gate holds as an assertion. Separately, a completed suggested step was re-offered from its unchanged note until it had been saved three times.",
    "targetDomain": "Any integrity or continuity safeguard: packet compaction that must not delete deciding context, conversation persistence that must not force resumption, evidence gates that must not punish attribution.",
    "sharedStructure": "A safeguard keyed to the surface form of a harm also fires on legitimate behavior that shares that form, and the system's own outputs can be written in the vocabulary its gate forbids.",
    "reasoningBridge": "The gate matched the words of a completion claim without the clause that governed them, so 'whether X was verified' read as 'X was verified'. The digest and the gate were written separately and never checked against each other. The repeated step followed the same pattern on the continuity side: a store kept the suggestion forever and nothing read the owner's completion that should have retired it.",
    "practicalConsequence": "Define the prohibited behavior and the protected behavior together, and test both with real material. Scope exemptions to the structure that carries the meaning, such as the clause, so they cannot launder the harm. Run the system's own outputs through its own gates. Keep the safeguard fail-closed wherever removing the flagged content could change the decision.",
    "evidenceRequired": "Repository prose shows eight false positives released with no new blocks against the original gate (PR #231). The specific production unknown was never logged, so whether it now passes is unknown until an owner review runs on the repaired gate. Consumption of a completed step (PR #232) needs an owner check on production. Record an independent later application to a distinct safeguard before claiming inheritance.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Claim gate: uncertainty versus outcome assertion",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/231"
      },
      {
        "label": "A completed suggested step is not re-offered from the same note",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/232"
      }
    ]
  },
  {
    "id": "BR-042",
    "era": "2026-12-01",
    "title": "A fresh polling attempt does not make its evidence fresh",
    "sourceDomain": "The December 1 review of the shipped overlap check found that a failed repository poll can retain stale pull request records and still advance the snapshot's generation time. A reader that ignores the failure and stale flags can classify the retained records as current. Source code and the review establish the path; no wrong production handoff was witnessed.",
    "targetDomain": "Decision-making from cached provider availability, engineering state or other external observations when a refresh fails.",
    "sharedStructure": "A clock for process activity can advance even when no new observation occurred. If consumers use that clock as the age of a fact, failure renews apparent confidence instead of reducing it.",
    "reasoningBridge": "The snapshot generation time says when the job wrote a document. It cannot establish when GitHub last supported a specific claim. A later intelligence selector would make the same error if an unsuccessful capability probe extended the lifetime of a prior result. BR-021 governs dated lineage; this candidate isolates the different clocks for observation and unsuccessful retrieval.",
    "practicalConsequence": "Preserve the record's source, last successful observation and scope; disclose retrieval failure separately from document generation. Keep an older record usable as dated history, and express uncertainty when a current decision depends on a failed read. A successful source revalidation may legitimately renew confidence even if its value did not change. A transient failure does not prove that the underlying fact reversed.",
    "evidenceRequired": "Use an authorized real failed refresh with a retained record and verify the handoff reports last-known state and uncertainty without treating the attempt as confirmation; observe a later successful revalidation restoring eligibility. Distinguish network or permission failure from a confirmed absence. Apply the rule on a genuinely different later decision without owner restatement before claiming independent inheritance.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Overlap check review: preserved stale repository records",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/234#discussion_r4759365872"
      },
      {
        "label": "Snapshot producer on production source",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/ce1c9b0e44d5805db69b788a0ca483d73d015c73/scripts/evidence-snapshot.mjs"
      },
      {
        "label": "Proposed fresh-read and uncertainty handling",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/235"
      }
    ]
  },
  {
    "id": "BR-043",
    "era": "2026-12-03",
    "title": "Matching work does not prove where it came from",
    "sourceDomain": "A Dec 3 review of the Legacy Codex Home recurrence fix found that a same-mission, same-title history match can produce a claim that an open action was saved again from the same note. The deployed reader has no note or suggestion identifier in that comparison. The original repeated suggestion was documented in the pull request; the false attribution is a code-confirmed possibility, not an observed owner incident.",
    "targetDomain": "Resuming saved work and reconciling handoffs that mention similar deliverables, where deciding whether something is a duplicate can change what remains visible or actionable.",
    "sharedStructure": "Similarity identifies a possible connection between two records. It does not establish that one record came from the other or that completing one exhausts the other.",
    "reasoningBridge": "Both an intentional recurrence and a repeated save can have the same wording and mission. Even a later completion can match an earlier suggestion without being the action created from it. A handoff with matching names and plausible timing has the same ambiguity. BR-029 uses similarity to find possible connections; this case concerns what evidence licenses a claim of origin or consumption.",
    "practicalConsequence": "Record the source note or suggestion reference on the authoritative save path and follow that link when claiming shared origin or consuming a suggestion. Scope consumption to that source and action instance. For older records without a link, similar history can be shown as a clue; keep its origin unknown and intentional recurrence actionable. Explicitly linked repeated saves can still be recognized.",
    "evidenceRequired": "On authorized real work, compare an intentional same-title recurrence with a documented repeat from one saved suggestion. Verify that the recurrence stays actionable with no same-note claim, while completion retires only the linked suggestion. Follow the recorded relation through refresh or resume. Demonstrate the same distinction on a later, independent handoff without a fresh owner cue before calling it inherited.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Review finding: the same-note claim does not check provenance",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/232#discussion_r4791662331"
      },
      {
        "label": "Production source for Home action comparison and notice",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/6721bec61310fa927e806b67d129d107805ce34d/src/lib/suppliedStepConsumption.ts"
      }
    ]
  },
  {
    "id": "BR-044",
    "era": "2026-12-07",
    "title": "A rolling view cannot guarantee historical replay",
    "sourceDomain": "On Dec 7, Legacy Codex main CI failed after a documentation-only merge. The retrospective coordination test expected the actual merged PR #229 in a rolling evidence snapshot. An earlier snapshot contained it; the snapshot used by the failed run did not. The assessor returned insufficient evidence, even though the original merged PR remained available.",
    "targetDomain": "Reconstructing old Mission decisions and checking whether a confirmed lesson changed later work when current evidence summaries have moved on.",
    "sharedStructure": "A bounded current view may refresh successfully while dropping the exact source a historical check needs. A successful refresh and a reproducible replay have different retention requirements.",
    "reasoningBridge": "An old record can fall out of today's coordination view without changing the original GitHub result. A later intelligence can lose the basis of a Mission decision in the same way if it receives only the current summary. BR-021 preserves dated lineage and BR-042 distinguishes a refresh from a fresh observation; this case isolates the contract between a rolling view and an exact historical replay.",
    "practicalConsequence": "Pin the dated real source used for historical replay or resolve the original by stable reference. Use the rolling view for current coordination and report an unresolved reference when it omits a named record. Preserve the scope and access limits of the original source; do not treat missing or revoked evidence as proof of the opposite claim. Keep format checks on live snapshots separate from assertions about specific historical outcomes.",
    "evidenceRequired": "Run the retrospective check with the real archived observation of PR #229 and the current Dec 7 snapshot that omits it. Verify that replay recovers the documented merged state and the rolling-only check honestly reports the unresolved reference. A later independent Mission reconstruction must recover and correctly use an actual prior decision source without an owner restatement before inheritance can be claimed.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "Dec 7 failed main verification job",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/actions/runs/47907545728/job/146935981148"
      },
      {
        "label": "Retrospective coordination test at the failing commit",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/9e929cbfe8d79b29c30af7d76f2cff3042be649a/src/lib/coordination.test.ts"
      },
      {
        "label": "Rolling snapshot at the failing commit",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/blob/9e929cbfe8d79b29c30af7d76f2cff3042be649a/public/notes/evidence-snapshot.json"
      },
      {
        "label": "Original merged PR #229",
        "access": "public",
        "url": "https://github.com/edwardemoryphotography/legacy-codex/pull/229"
      }
    ]
  },
  {
    "id": "BR-046",
    "era": "2026-12-17",
    "title": "A second environment can return evidence to the first",
    "sourceDomain": "In a December 17 owner-reported case, operating principles developed for one system were explicitly given to a separate assistant. The owner shared an excerpt from that assistant's operating record showing a single next action and a reason to defer execution until the facts could be reconciled. This establishes a reported output after explicit instruction, not an independently learned rule or an observed downstream outcome.",
    "targetDomain": "Evaluating the Legacy Codex decision loop across a different real environment and bringing a specific observed failure or success back into the original design.",
    "sharedStructure": "An explicit design can be instantiated in two environments that expose it to different inputs, tools and permissions. Evidence from the second can challenge a design assumption in the first if the decision rule and environment-specific constraints are kept separate.",
    "reasoningBridge": "The reported operating record puts one Codex principle into a second decision surface. That creates a way to find where the principle continues to work or fails under different constraints, then bring an evidenced correction back into Codex. This is reciprocal testing of a shared design, distinct from BR-033's independent users testing one product or BR-030's distinction between stored rules and changed behavior.",
    "practicalConsequence": "Choose a specific observed behavior in the second environment and trace it to one invariant that could change a Legacy Codex decision. Keep supporting records access-scoped and private. Distinguish initial explicit prompting, later unprompted reuse and genuine effects; generic caution, recent instructions or tool limits can produce the same visible output.",
    "evidenceRequired": "Preserve a real, later comparable decision with the lesson omitted from the task wording. Record which retained rule was available, the viable alternatives, constraints, a defensible baseline and the observed outcome. Show the second environment's evidence changed a later Legacy Codex decision under comparable conditions before claiming return transfer. No independent return was observed in the source episode.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "December 17 owner feedback-loop conversation (restricted)",
        "access": "restricted"
      },
      {
        "label": "December 17 owner-shared operating record excerpt (restricted)",
        "access": "restricted"
      }
    ]
  },
  {
    "id": "BR-047",
    "era": "2026-12-23",
    "title": "The finish line determines what counts as evidence",
    "sourceDomain": "During an owner-reported iPhone walkthrough, the owner used Legacy Codex to plan its own beta test. One workflow classified a concrete tester-invitation task as orphaned and asked for engineering artifacts. A separate tool-routing surface prepared a writing handoff for the same user intent. The owner carried it into another assistant; delivery and tester participation were not observed.",
    "targetDomain": "Evidence gates for human-facing work such as recruitment, field testing, and handoffs, where success happens outside the tool that proposes the work.",
    "sharedStructure": "A valid action can look ungrounded when evaluated against evidence for a different kind of outcome. A concrete handoff and proof of completing that handoff are separate stages.",
    "reasoningBridge": "Running the real beta-test plan through the product exposed the mismatch: a repository or build could prove an engineering change, but would not establish an invitation, voluntary participation, or useful feedback. The two surfaces may intentionally have different scopes; the issue is whether the owning workflow explains that boundary and routes the action to an applicable check. This differs from losing context at a boundary (BR-035) and from returning evidence across separate experimental environments (BR-046).",
    "practicalConsequence": "Set the evidence contract from the mission finish line and action type before classifying the work. For a recruiting action distinguish a reviewable handoff from verified delivery, and for beta testing distinguish delivery from an observed session. If an engineering change is itself the goal, keep the engineering artifact requirement. Do not infer completion from the wording of a draft or from routing success.",
    "evidenceRequired": "On a later genuine outreach or field-testing task, record the first uncued action, why the evidence gate chose its criteria, and which receipt actually closes the action. Compare with the prior artifact-based disposition under matched scope. To claim inheritance, show that the retained rule changed the later decision without restatement; an explicit workflow switch or a generic writing heuristic could otherwise explain the result.",
    "recordStatus": "candidate",
    "inheritance": "not-demonstrated",
    "sources": [
      {
        "label": "December 23 owner iPhone beta walkthrough and handoff (restricted)",
        "access": "restricted"
      },
      {
        "label": "December 23 owner walkthrough evidence and review report (restricted)",
        "access": "restricted"
      }
    ]
  }
] as const

function linkSource(source: BoomerangEvidence): string {
  return source.url ? `[${source.label}](${source.url})` : `${source.label} (not republished)`
}

// A single case becomes one navigable, searchable existing Codex child entry.
export function renderBoomerangRecord(record: BoomerangCase): string {
  return [
    `# ${record.id} — ${record.title}`,
    '',
    `**Era:** ${record.era}`,
    `**Documentary status:** ${record.recordStatus}`,
    '**Independent future lesson transfer:** not demonstrated',
    '',
    `**Source:** ${record.sourceDomain}`,
    '',
    `**Target:** ${record.targetDomain}`,
    '',
    `**Shared structure:** ${record.sharedStructure}`,
    '',
    `**Reasoning bridge:** ${record.reasoningBridge}`,
    '',
    `**Practical consequence:** ${record.practicalConsequence}`,
    '',
    `**Evidence still required:** ${record.evidenceRequired}`,
    '',
    `**Sources:** ${record.sources.map(linkSource).join(' · ')}`,
    '',
    '**Evidence, layer by layer (never one confidence score):**',
    renderEvidenceLayers(casebookEvidenceLayers(record)),
    '',
    ...INCIDENT_CANDIDATES.filter(candidate => candidate.casebookId === record.id).flatMap(candidate => [renderIncidentCandidate(candidate), '']),
    'A historical record is not a human-confirmed account lesson. Apply the existing Project Review workflow before treating this as transferable operating guidance.',
  ].join('\n')
}

// Searchable existing Codex → Root entry, never an invented learning-record write.
export function renderBoomerangCasebook(): string {
  return [
    '# Boomerang Casebook — historical catches and candidate bridges',
    '',
    'This public-safe casebook reconstructs documented discoveries from the recoverable November 2025–November 2026 corpus. It does not assert that every original handwritten note or conversation has been recovered.',
    '',
    '**Important:** Each record is historical source analysis, not a confirmed lesson in your account and not evidence of autonomous cross-project transfer. The human-confirmed learning ledger is separate. Candidate connections are hypotheses, not promises.',
    '',
    'The [canonical Goose Cookbook](https://github.com/edwardemoryphotography/codex-system-architecture/blob/main/notion-wiki/docs/GOOSE-COOKBOOK.md) remains the doctrine owner.',
    '',
    ...BOOMERANG_CASES.flatMap(record => [
      `## ${record.id} — ${record.title}`,
      `**Era:** ${record.era} · **Record status:** ${record.recordStatus} · **Future inheritance:** not demonstrated`,
      `- **Source:** ${record.sourceDomain}`,
      `- **Target:** ${record.targetDomain}`,
      `- **Shared structure:** ${record.sharedStructure}`,
      `- **Reasoning bridge:** ${record.reasoningBridge}`,
      `- **Practical consequence:** ${record.practicalConsequence}`,
      `- **Evidence required:** ${record.evidenceRequired}`,
      `- **Traceable sources:** ${record.sources.map(linkSource).join(' · ')}`,
      '',
    ]),
    '## Missing primary sources and promotion boundary',
    '- The owner reports earlier handwritten notes from 2015–2017 and earlier personal legacy material. Those originals were not in this examined corpus; do not invent them or treat a retrospective as direct proof of a specific original note.',
    '- A catch is not a confirmed `delta_lesson_confirmed` event. To promote a candidate, use an actual source-grounded Project Review, human confirmation with conditions and scope, and later independent outcome checks.',
    '- Do not silently inject this entire casebook into model prompts as if every entry were an owner-confirmed command. Investigate relevance and contradictions first.',
  ].join('\n')
}
