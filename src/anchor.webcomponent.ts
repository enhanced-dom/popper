import { adoptStylesheet } from '@enhanced-dom/css'
import { EventListenerTracker } from '@enhanced-dom/dom'

import * as styles from './anchor.webcomponent.pcss'
import { ANCHOR_TAG } from './constants'

/**
 * A point following the pointer, to show a popper there instead of at its trigger: `popper.showPopover({ source: anchor })`.
 * It has to be its own element, outside the popper: an anchor can't be inside the element it positions.
 * With `for` (an element id, as on a <label>), it only follows the pointer over that element, so it stays inside it.
 */
export class AnchorWebComponent extends HTMLElement {
  static tag = ANCHOR_TAG
  static register = () => {
    if (!window.customElements.get(AnchorWebComponent.tag)) {
      window.customElements.define(AnchorWebComponent.tag, AnchorWebComponent)
    }
  }

  constructor() {
    super()
    // an open declarative shadow root (<template shadowrootmode="open">) is already attached when the constructor runs
    if (!this.shadowRoot) {
      const style = document.createElement('style')
      // empty where the stylesheet gets adopted; where it can't be, the css read from the document
      style.textContent = styles.getCss()
      this.attachShadow({ mode: 'open' }).append(style)
    }
  }

  get htmlFor() {
    return this.getAttribute('for') ?? ''
  }
  set htmlFor(id: string) {
    this.setAttribute('for', id)
  }

  // looked up on every move, so the element may come and go; composedPath: it may be inside a shadow root
  private _isOverArea(event: Event) {
    const root = this.getRootNode()
    const area = this.htmlFor && (root instanceof Document || root instanceof ShadowRoot) ? root.getElementById(this.htmlFor) : null
    return !this.htmlFor || (!!area && event.composedPath().includes(area))
  }

  private _followPointer = (event: Event) => {
    if (event instanceof MouseEvent && this._isOverArea(event)) {
      this.style.setProperty('--anchor-x-local', `${event.clientX}px`)
      this.style.setProperty('--anchor-y-local', `${event.clientY}px`)
    }
  }

  private _eventListenerTracker = new EventListenerTracker()
  private _findDocument = (): Element => this.ownerDocument.documentElement

  connectedCallback() {
    this._eventListenerTracker.register({
      hook: (e: Element) => {
        e.addEventListener('pointermove', this._followPointer)
        return (e1: Element) => {
          e1.removeEventListener('pointermove', this._followPointer)
        }
      },
      nodeLocator: this._findDocument,
    })
    // the document always exists, so hook now instead of waiting for a render (there is none)
    this._eventListenerTracker.refreshSubscriptions()
    if (this.shadowRoot) {
      adoptStylesheet(this.shadowRoot, styles.stylesheet)
    }
  }

  disconnectedCallback() {
    this._eventListenerTracker.unregister({ nodeLocator: this._findDocument })
  }
}
