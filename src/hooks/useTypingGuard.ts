import { useEffect } from 'react'

const TYPING = 'textarea:not([readonly]), [contenteditable="true"], input:not([readonly], [type="button"], [type="checkbox"], [type="color"], [type="file"], [type="image"], [type="radio"], [type="range"], [type="reset"], [type="submit"])'
const SETTLE_LIMIT_MS = 1000

/** Sets `data-typing` on <html> while an on-screen keyboard is, or may still
 *  be, up. iOS leaves `position: fixed; bottom: 0` a keyboard's height too high
 *  while typing, and sometimes after the keyboard has closed. The bottom bar
 *  steps aside and is laid out again once the visible area has settled. */
export function useTypingGuard() {
  useEffect(() => {
    const root = document.documentElement
    const viewport = window.visualViewport
    if (!viewport || !window.matchMedia?.('(pointer: coarse)').matches) return
    let restingHeight = viewport.height
    let restingWidth = viewport.width
    let limit: number | undefined

    const typing = () => Boolean(document.activeElement?.matches(TYPING))
    const show = () => {
      window.clearTimeout(limit)
      limit = undefined
      delete root.dataset.typing
      restingHeight = viewport.height
      restingWidth = viewport.width
    }
    const settled = () => viewport.scale > 1 || Math.abs(viewport.width - restingWidth) > 1
      || (restingHeight - viewport.height < 80 && viewport.offsetTop < 1)
    const update = () => {
      if (typing()) {
        window.clearTimeout(limit)
        limit = undefined
        root.dataset.typing = 'true'
      } else if (!root.dataset.typing || settled()) show()
      // Never keep navigation away for good if the browser misreports.
      else limit ??= window.setTimeout(show, SETTLE_LIMIT_MS)
    }
    // focusout fires before the next field takes focus, and before iOS has
    // started moving the keyboard; decide on the following frame.
    let frame = 0
    const afterBlur = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update) }

    document.addEventListener('focusin', update)
    document.addEventListener('focusout', afterBlur)
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', afterBlur)
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      cancelAnimationFrame(frame)
      window.clearTimeout(limit)
      delete root.dataset.typing
    }
  }, [])
}
