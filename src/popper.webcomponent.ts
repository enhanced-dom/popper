import { adoptStylesheet } from '@enhanced-dom/css'
import { EventListenerTracker, type IAbstractNode } from '@enhanced-dom/dom'
import { WebcomponentRenderer, type IRenderingEngine } from '@enhanced-dom/webcomponent'
import { debounce } from 'lodash-es'

import { TAG } from './constants'
import { Parts } from './popper.selectors'
import * as styles from './popper.webcomponent.pcss'

export enum PopperPlacement {
  BOTTOM = 'bottom',
  TOP = 'top',
  LEFT = 'left',
  RIGHT = 'right',
  // covers the anchor, like a macOS pop-up button's menu
  OVERLAP = 'overlap',
}

// a hidden popper: clipped down to the edge facing its anchor, so showing / hiding unrolls from / rolls up to it
const HIDDEN_CLIPS: Record<PopperPlacement, string> = {
  [PopperPlacement.BOTTOM]: 'inset(0 0 100% 0)',
  [PopperPlacement.TOP]: 'inset(100% 0 0 0)',
  [PopperPlacement.RIGHT]: 'inset(0 100% 0 0)',
  [PopperPlacement.LEFT]: 'inset(0 0 0 100%)',
  [PopperPlacement.OVERLAP]: 'inset(0 0 100% 0)',
}

export enum PopperAlignment {
  START = 'start',
  CENTER = 'center',
  END = 'end',
}

export enum PopperHideStrategy {
  // Escape, the trigger, a click outside, or focus moving elsewhere
  ALWAYS = 'always',
  // as ALWAYS, plus the pointer leaving both the trigger and the popper
  INTEREST = 'interest',
  // Escape or the trigger only
  TRIGGER = 'trigger',
}

export enum PopperShowStrategy {
  // the trigger toggles it
  CLICK = 'click',
  // hovering or focusing the trigger opens it; clicking the trigger then keeps it open instead of toggling it closed
  INTEREST = 'interest',
}

// lets the pointer cross the gap between the trigger and the popper
const LOSE_INTEREST_DELAY_MS = 300

export type PopperWebComponentAttributes = {
  arrow?: boolean
  placement?: PopperPlacement
  alignment?: PopperAlignment
  offset?: PopperAlignment
  hideStrategy?: PopperHideStrategy
  showStrategy?: PopperShowStrategy
}

/**
 * A native popover: shown / hidden by the browser, e.g. through `<button popovertarget="...">` (the trigger), which also
 * becomes the anchor the popper is positioned against. `hide-strategy` picks the popover mode (`auto` / `manual`), so it
 * overrides any `popover` attribute set on the element. A popper placed inside another one's content is its submenu:
 * the browser keeps the parent open while it is, and closes it with the parent.
 * `placement` (preferred side of the anchor) and `alignment` (along that side) are handled purely in css, hence no re-render.
 */
export class PopperWebComponent extends HTMLElement {
  static get observedAttributes() {
    return ['arrow', 'hide-strategy']
  }

  static tag = TAG
  static placements = PopperPlacement
  static alignments = PopperAlignment
  static hideStrategies = PopperHideStrategy
  static showStrategies = PopperShowStrategy
  static cssVariables = {
    backgroundColor: styles.variablesPopperBackgroundColor,
    textColor: styles.variablesPopperTextColor,
    spacing: styles.variablesPopperSpacing,
    borderRadius: styles.variablesPopperBorderRadius,
    arrowSize: styles.variablesPopperArrowSize,
    revealDuration: styles.variablesPopperRevealDuration,
  }
  static register = () => {
    if (!window.customElements.get(PopperWebComponent.tag)) {
      window.customElements.define(PopperWebComponent.tag, PopperWebComponent)
    }
  }

  static parts = Parts

  static template = ({ arrow }: PopperWebComponentAttributes = {}): IAbstractNode[] => {
    return [
      // empty where the stylesheet gets adopted; where it can't be, the css read from the document
      { tag: 'style', children: [{ content: styles.getCss() }] },
      {
        tag: 'div',
        attributes: { class: styles.wrapper, part: PopperWebComponent.parts.WRAPPER },
        children: [
          arrow
            ? {
                tag: 'div',
                // decorative
                attributes: { class: styles.arrow, part: PopperWebComponent.parts.ARROW, 'aria-hidden': 'true' },
              }
            : null,
          { tag: 'slot' },
        ],
      },
    ]
  }
  static renderer: IRenderingEngine = new WebcomponentRenderer('@enhanced-dom/PopperWebComponent', PopperWebComponent.template)
  private _attributes: PopperWebComponentAttributes = {}
  private _preRendered = false

  constructor() {
    super()
    // an open declarative shadow root (<template shadowrootmode="open">) is already attached when the constructor runs
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' })
    } else {
      this._preRendered = true
    }
  }

  render = debounce(
    () => {
      if (!this.shadowRoot) {
        return
      }
      PopperWebComponent.renderer.render(this.shadowRoot, this._attributes)
    },
    10,
    { leading: false, trailing: true },
  )

  private _positionFrame = 0
  private _lastPosition = ''
  private _anchor: Element | null = null

  private _readPosition() {
    const popper = this.getBoundingClientRect()
    const anchor = this._anchor?.getBoundingClientRect()
    const key = [popper, anchor].map((rect) => (rect ? `${rect.x},${rect.y},${rect.width},${rect.height}` : '')).join('|')
    return { popper, anchor, key }
  }

  // Where the popper ended up relative to its anchor (fallbacks included), and the anchor's center along the facing
  // edge: the stylesheet puts the arrow there. Covering the anchor (e.g. overlap), it has no edge to point from.
  // Returns the matching hidden clip, also set for the stylesheet (hiding).
  private _applyPlacement(popper: DOMRect, anchor?: DOMRect) {
    const placed = !anchor
      ? undefined
      : popper.top >= anchor.bottom - 1
        ? PopperPlacement.BOTTOM
        : popper.bottom <= anchor.top + 1
          ? PopperPlacement.TOP
          : popper.left >= anchor.right - 1
            ? PopperPlacement.RIGHT
            : popper.right <= anchor.left + 1
              ? PopperPlacement.LEFT
              : undefined
    const hiddenClip = HIDDEN_CLIPS[placed ?? PopperPlacement.BOTTOM]
    this.style.setProperty('--popper-hidden-clip-local', hiddenClip)
    if (!anchor || !placed) {
      this.removeAttribute('data-placed')
      return hiddenClip
    }
    const isVertical = placed === PopperPlacement.BOTTOM || placed === PopperPlacement.TOP
    const offset = isVertical ? anchor.left + anchor.width / 2 - popper.left : anchor.top + anchor.height / 2 - popper.top
    this.setAttribute('data-placed', placed)
    this.style.setProperty('--popper-arrow-offset-local', `${offset}px`)
    return hiddenClip
  }

  // While open, the browser keeps a fallback position that fits, even once the preferred one fits again (e.g. the
  // anchor moved back). So whenever the popper or its anchor moved, the popper's fallbacks get changed (see the
  // stylesheet): the browser then forgets the fallback and starts again from the preferred placement / alignment,
  // within that same frame, and the arrow follows. Opening counts as a move.
  // ponytail: a layout read per frame while open; event-driven (scroll / resize / IntersectionObserver, like
  // floating-ui's autoUpdate) if that ever shows up in profiles
  private _trackPosition = () => {
    if (this._readPosition().key !== this._lastPosition) {
      this.toggleAttribute('data-position-reset')
      // read again: that change re-positions the popper
      const { popper, anchor, key } = this._readPosition()
      this._lastPosition = key
      const hiddenClip = this._applyPlacement(popper, anchor)
      if (!this._revealed) {
        this._revealed = true
        this._reveal(hiddenClip)
      }
    }
    this._positionFrame = requestAnimationFrame(this._trackPosition)
  }

  private _revealed = false

  // Unrolls from the side it ended up on, which only its first frame knows (before that frame's paint). Not a css
  // transition: its starting style is taken before that, and Firefox doesn't restyle a popper on a fallback position
  // for an attribute change. The duration is the stylesheet's (0 for reduced motion); DOMs without animations skip it.
  private _reveal(hiddenClip: string) {
    const duration = parseFloat(getComputedStyle(this).transitionDuration) * 1000
    if (duration > 0 && 'animate' in this) {
      this.animate([{ clipPath: hiddenClip }, {}], { duration, easing: 'ease-out' })
    }
  }

  private _stopTrackingPosition = () => {
    cancelAnimationFrame(this._positionFrame)
    this._lastPosition = ''
  }

  private _open = false

  private _onBeforeToggle = (event: Event) => {
    this._stopTrackingPosition()
    clearTimeout(this._loseInterestTimeout)
    this._open = 'newState' in event && event.newState === 'open'
    if (this._open) {
      this._revealed = false
      // the invoker (e.g. the popovertarget button), which is also the implicit anchor
      this._anchor = 'source' in event && event.source instanceof Element ? event.source : null
      // runs once shown (the popper only has a box then), before that frame's layout
      this._positionFrame = requestAnimationFrame(this._trackPosition)
    }
  }

  // Light dismiss only covers a pointer pressed and released in the page outside the popper: interacting with e.g. a
  // <select> (its options list is outside the page) or tabbing away doesn't close it. Focus moving elsewhere does.
  private _closeOnFocusOutside = (event: Event) => {
    if (this._open && !this._isInside(event.target) && this.hideStrategy !== PopperHideStrategy.TRIGGER) {
      this.hidePopover()
    }
  }

  // the popper (its submenus included, being its descendants), the element it was opened from, or its trigger (which may
  // not be the same: e.g. opened at an anchor following the pointer)
  private _isInside(target: EventTarget | null) {
    return target instanceof Node && (this.contains(target) || !!this._anchor?.contains(target) || !!this._findTrigger(target))
  }

  private _findTrigger(target: EventTarget | null) {
    const button = target instanceof Element ? target.closest('button') : null
    return button?.popoverTargetElement === this ? button : null
  }

  private _loseInterestTimeout?: ReturnType<typeof setTimeout>

  private _onInterest = (event: Event) => {
    const trigger = this._findTrigger(event.target)
    // back before the lost interest closed it
    if (trigger || this._isInside(event.target)) {
      clearTimeout(this._loseInterestTimeout)
    }
    if (trigger && !this._open && this.showStrategy === PopperShowStrategy.INTEREST) {
      this.showPopover({ source: trigger })
    }
  }

  private _closeOnLostInterest = (event: Event) => {
    const leftInside = this._isInside(event.target) && !(event instanceof MouseEvent && this._isInside(event.relatedTarget))
    if (this.hideStrategy === PopperHideStrategy.INTEREST && this._open && leftInside) {
      clearTimeout(this._loseInterestTimeout)
      this._loseInterestTimeout = setTimeout(() => this._open && this.hidePopover(), LOSE_INTEREST_DELAY_MS)
    }
  }

  // already opened by hovering / focusing the trigger: a click on it would otherwise toggle it closed again
  private _keepOpenOnTriggerClick = (event: Event) => {
    if (this.showStrategy === PopperShowStrategy.INTEREST && this._open && this._findTrigger(event.target)) {
      event.preventDefault()
    }
  }

  // a manual popover (hide-strategy="trigger") gets no Escape handling from the browser
  private _closeOnEscape = (event: Event) => {
    if (this._open && this.hideStrategy === PopperHideStrategy.TRIGGER && event instanceof KeyboardEvent && event.key === 'Escape') {
      this.hidePopover()
    }
  }

  private _syncPopoverMode() {
    const mode = this.hideStrategy === PopperHideStrategy.TRIGGER ? 'manual' : 'auto'
    if (this.getAttribute('popover') !== mode) {
      this.setAttribute('popover', mode)
    }
  }

  private _eventListenerTracker = new EventListenerTracker()
  private _findHost = (): Element => this
  private _findDocument = (): Element => this.ownerDocument.documentElement

  private _removeEventListeners() {
    this._eventListenerTracker.unregister({ nodeLocator: this._findHost })
    this._eventListenerTracker.unregister({ nodeLocator: this._findDocument })
  }

  private _addEventListeners() {
    this._removeEventListeners()
    this._eventListenerTracker.register({
      hook: (e: Element) => {
        e.addEventListener('beforetoggle', this._onBeforeToggle)
        return (e1: Element) => {
          e1.removeEventListener('beforetoggle', this._onBeforeToggle)
        }
      },
      nodeLocator: this._findHost,
    })
    this._eventListenerTracker.register({
      hook: (e: Element) => {
        e.addEventListener('focusin', this._closeOnFocusOutside)
        e.addEventListener('keydown', this._closeOnEscape)
        e.addEventListener('focusin', this._onInterest)
        e.addEventListener('pointerover', this._onInterest)
        e.addEventListener('pointerout', this._closeOnLostInterest)
        e.addEventListener('click', this._keepOpenOnTriggerClick)
        return (e1: Element) => {
          e1.removeEventListener('focusin', this._closeOnFocusOutside)
          e1.removeEventListener('keydown', this._closeOnEscape)
          e1.removeEventListener('focusin', this._onInterest)
          e1.removeEventListener('pointerover', this._onInterest)
          e1.removeEventListener('pointerout', this._closeOnLostInterest)
          e1.removeEventListener('click', this._keepOpenOnTriggerClick)
        }
      },
      nodeLocator: this._findDocument,
    })
    // the host (and its document) always exist, so hook now instead of waiting for a render (pre-rendered markup skips it)
    this._eventListenerTracker.refreshSubscriptions()
  }

  connectedCallback() {
    this._addEventListeners()
    // attributes can't be set from the constructor (custom elements spec)
    this._syncPopoverMode()
    // forwards the parts when the popper is inside another component's shadow root; the value is static
    this.setAttribute('exportparts', Object.values(PopperWebComponent.parts).join(', '))
    // pre-rendered markup needs the stylesheet too; adopting is idempotent
    if (this.shadowRoot) {
      adoptStylesheet(this.shadowRoot, styles.stylesheet)
    }
    if (!this._preRendered) {
      this.render()
    }
  }

  disconnectedCallback() {
    this.render.cancel()
    clearTimeout(this._loseInterestTimeout)
    this._removeEventListeners()
    this._stopTrackingPosition()
  }

  get placement(): PopperPlacement {
    const placement = this.getAttribute('placement')
    return Object.values(PopperPlacement).find((value) => value === placement) ?? PopperPlacement.BOTTOM
  }
  set placement(placement: PopperPlacement) {
    this.setAttribute('placement', placement)
  }

  get alignment(): PopperAlignment {
    const alignment = this.getAttribute('alignment')
    return Object.values(PopperAlignment).find((value) => value === alignment) ?? PopperAlignment.START
  }
  set alignment(alignment: PopperAlignment) {
    this.setAttribute('alignment', alignment)
  }

  // the anchor's point the aligned edge goes to; by default the matching one (start to start, ...)
  get offset(): PopperAlignment {
    const offset = this.getAttribute('offset')
    return Object.values(PopperAlignment).find((value) => value === offset) ?? this.alignment
  }
  set offset(offset: PopperAlignment) {
    this.setAttribute('offset', offset)
  }

  get showStrategy(): PopperShowStrategy {
    const showStrategy = this.getAttribute('show-strategy')
    return Object.values(PopperShowStrategy).find((value) => value === showStrategy) ?? PopperShowStrategy.CLICK
  }
  set showStrategy(showStrategy: PopperShowStrategy) {
    this.setAttribute('show-strategy', showStrategy)
  }

  get hideStrategy(): PopperHideStrategy {
    const hideStrategy = this.getAttribute('hide-strategy')
    return Object.values(PopperHideStrategy).find((value) => value === hideStrategy) ?? PopperHideStrategy.ALWAYS
  }
  set hideStrategy(hideStrategy: PopperHideStrategy) {
    this.setAttribute('hide-strategy', hideStrategy)
  }

  get arrow() {
    return !!this._attributes.arrow
  }
  set arrow(value: string | boolean | null) {
    this._attributes.arrow = typeof value === 'string' ? value !== 'false' : !!value
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null) {
    if (oldVal === newVal) {
      return
    }
    if (name === 'arrow') {
      this.arrow = newVal
      this.render()
    }
    // before connecting, connectedCallback syncs it; switching the mode of an open popover closes it (browser behavior)
    if (name === 'hide-strategy' && this.isConnected) {
      this._syncPopoverMode()
    }
  }
}
