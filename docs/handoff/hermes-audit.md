# Legacy Codex · UX test notes
27 Dec 2026 UTC · legacy_codex_orb_prototype.html · Chromium · independent AI inspection, not a human study

**Finding:** Now tells you what the system is doing before it tells you what you were doing. Test the existing docked version first. The results below concern this prototype only. Severities describe impact if shipped. One critical, two high, two medium.

| # | Impact | Area | Reproduction → observed | Acceptance test |
|---|---|---|---|---|
|1|Critical|Now / draft loss|Type an unsaved note, open Capture, attach one to Primary. The previously stored note replaces the draft.|Keep the draft across unrelated updates. Save per mission.|
|2|High|Day 1 / interaction|Enter setup and tap the sphere. Day 1 hides and the returning screen appears.|Keep the person on the current question; offer help specific to that field.|
|3|High|Now / hierarchy|Open returning view at 1440×900. Next-step text starts at y=903, Mark done at 1092. Dock Orb brings these to 589 and 778. At 390×844 undocked: 1033 and 1285.|Show next step and its action without scrolling at both sizes.|
|4|Medium|Day 1 / mobile|At 390×844 first input starts at y=931.|Show first prompt and input at entry.|
|5|Medium|Continuity / demo data|Use example, set finish line, add Select three photos. Note already says Saved 4m ago · Rev 4. Territory still maps the old sample, not the website.|Derive metadata and map from the same mission, or label the sample separately.|

## Evidence
Default: desktop.png and mobile.png. Built-in alternative: dock.png. Day 1: first.png. Mission management: missions.png. Coordinates are CSS pixels from the top, rounded, with demo controls included.

## Limits
Desktop and phone-sized browser frames, not physical devices. Tested setup, capture attachment, marking a step done, docking, navigation and draft handling. No live AI, microphone, account or cross-device test. No timed user study or accessibility certification. Source uses in-memory state, scripted proposals and simulated voice. Do not use the prototype for real notes.