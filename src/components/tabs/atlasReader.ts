// Presentation only. The standalone exports and their evidence remain intact.
const captions: Record<string, string> = {
  'A neurocreative precursor': 'Before Legacy Codex, NeuroCreative explored how a person could see their own brain activity. An early viewer turned EEG signals into something visible.',
  'A method for preserving intent': 'How could someone else pick up an idea and still understand why it mattered? The first Codex framework described how to pass that intent on.',
  'Creative analysis takes executable form': 'Artful Intelligence brought a creative question into software. A photographer could supply an image for a pose analysis engine to examine.',
  'The framework becomes a durable artifact': 'Writing the framework down gave collaborators and future agents a shared reference they could return to.',
  'Foundry gives work an operating surface': 'Foundry gave work in progress and the lessons it produced a place to live.',
  'A mobile companion explores the same problem': 'A separate mobile project explored how to find the next step when you return to a task.',
  'Capacity signals must come from reality': 'Codex set a boundary for personal signals. When there is no observation, capacity stays unknown.',
  'Control Panel names the routing question': 'Once you know the task, which tool should carry it out? Control Panel put that choice in front of the user.',
  'A component-based front door': 'The ideas in the framework began to take shape as parts of an interface people could use.',
  'Routes and relationships become inspectable': 'The map brought tasks, their progress and the connections between parts of the system into view.',
  'Intent gains a mission and evidence loop': 'A next step could now point back to a mission, its current state and the evidence behind it.',
  'The build becomes an explanation': 'Following the work through the product made it easier to see the original idea in action.',
  'One hub, with an explicit truth ladder': 'A shared view brought the projects together while keeping a documented connection distinct from a working integration.',
  'One next move, with honest uncertainty': 'Strategic Delta asks which single move is most likely to advance the mission. Its recommendation is a prediction you can challenge.',
  'Reasoning reads its sources': 'A recommendation could draw on the material behind the project, giving the reasoning more context.',
  'Lessons become scoped, reversible rules': 'You could decide where a lesson applies and withdraw it later. Whether it improves a new decision still needs testing.',
  'Brief is in the checkout—and on main by squash': 'Daily Brief brought mission information together so you could ask what matters next.',
  'Main brings routing into Mission': 'Mission brought two decisions together. What should I do next, and how should I carry it out?',
}

export function formatAtlas(frame: HTMLIFrameElement, history: boolean) {
  const doc = frame.contentDocument
  if (!doc) return
  const style = doc.createElement('style')
  style.textContent = history ? `
    .chapter-detail { display:block; padding:32px 0; }
    .chapter-detail .proof, .chapter-meta .evidence-badge, #chapter-summary, #chapter-meaning { display:none; }
    .chapter-rail { gap:12px; padding:8px 3px 16px; }
    .chapter-rail .chapter-button { flex:0 0 min(76vw,245px); max-width:none; font-size:16px; line-height:1.4; padding:16px; border-radius:12px; background:#ffffff08; }
    .chapter-rail .chapter-button[aria-current=true] { background:color-mix(in srgb, var(--teal) 14%, transparent); box-shadow:inset 0 0 0 1px var(--teal); }
    .chapter-rail .chapter-button span,.timeline-dates,.scene-bottom { font-size:12px; }
    .story-caption { font-size:clamp(18px,1.5vw,24px); line-height:1.55; max-width:60ch; }
  ` : `
    html:not([data-present=true]) .container { max-width:none; }
    html:not([data-present=true]) .diagram-container > svg { max-width:none; }
    #focus-chip { background:var(--panel); font-size:1rem; overflow:auto; }
    #focus-chip :is(button,span,p,code,strong) { font-size:max(14px, .9rem); }
    #focus-chip button { min-height:36px; }
    @media(min-width:960px) {
      html:not([data-present=true]) .diagram-container:has(#focus-chip:not([hidden])) { padding-right:22rem; }
      html:not([data-present=true]) #focus-chip { inset:12px 12px auto auto !important; transform:none !important; width:20rem; max-height:min(75dvh,calc(100% - 80px)) !important; }
      html:not([data-present=true]) #btn-focus-move { display:none; }
    }
  `
  doc.head.append(style)
  const light = document.documentElement.dataset.theme === 'light'
  const app = getComputedStyle(document.body)
  const [ink, mist, dim, teal] = ['--g-ink', '--g-mist', '--g-mist-dim', '--g-teal'].map(name => app.getPropertyValue(name).trim())
  // The build story is dark artwork with no light version, so it takes the
  // app's colours in dark and keeps its own in light.
  if (history && !light && ink && mist && dim && teal) style.textContent += `
    :root { --abyss:${ink}; --panel:color-mix(in srgb, ${mist} 6%, ${ink}); --frost:${mist}; --muted:${dim}; --teal:${teal}; --line:color-mix(in srgb, ${mist} 18%, transparent); }`
  if (!history) {
    // Open in the app's own light or dark; the atlas toggle still works after.
    doc.documentElement.dataset.theme = light ? 'light' : 'dark'
    const own = doc.documentElement.dataset.theme
    if (ink && mist && dim) style.textContent += `
      html[data-theme=${own}] { --bg:${ink}; --mask:${ink}; --text:${mist}; --text-muted:${dim}; --text-faint:${dim};
        --panel:color-mix(in srgb, ${mist} 6%, ${ink}); --panel-border:color-mix(in srgb, ${mist} 18%, ${ink}); --grid:var(--panel-border);
        --toolbar-bg:var(--panel); --toolbar-hover:var(--panel-border); --toolbar-menu-bg:var(--panel); --toolbar-border:var(--panel-border); --toolbar-text:${mist}; }`
    return
  }
  const title = doc.getElementById('chapter-title')
  if (!title) return
  const caption = doc.createElement('p')
  caption.className = 'story-caption'
  title.after(caption)
  const update = () => {
    const key = title.textContent || ''
    caption.textContent = captions[key] ?? doc.getElementById('chapter-summary')?.textContent ?? ''
  }
  update()
  new MutationObserver(update).observe(title, { childList: true, characterData: true, subtree: true })
}
