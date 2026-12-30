import { PopperAlignment, PopperHideStrategy, PopperShowStrategy, PopperPlacement, PopperWebComponent } from '../src/popper.webcomponent'

const waitForRender = () => new Promise((resolve) => setTimeout(resolve, 20))

describe('popper webcomponent', () => {
  // disconnecting stops each popper's listeners and position tracking
  afterEach(() => {
    document.body.replaceChildren()
    jest.useRealTimers()
  })

  test('POPPER-1: renders its template into a fresh shadow root, exporting its parts, the arrow hidden from assistive technology', async () => {
    PopperWebComponent.register()
    const popper = document.createElement(PopperWebComponent.tag)
    document.body.appendChild(popper)
    await waitForRender()
    expect(popper.shadowRoot?.querySelector('slot')).not.toBeNull()
    expect(popper.getAttribute('exportparts')).toBe('enhanced-dom-popper-wrapper, enhanced-dom-popper-arrow')

    popper.setAttribute('arrow', '')
    await waitForRender()
    expect(popper.shadowRoot?.querySelector('[part="enhanced-dom-popper-arrow"]')?.getAttribute('aria-hidden')).toBe('true')
  })

  test('POPPER-3: hide-strategy picks the popover mode (auto unless trigger-only), overriding the one set by the consumer', () => {
    PopperWebComponent.register()
    const popper = new PopperWebComponent()
    const triggerOnly = document.createElement(PopperWebComponent.tag)
    popper.setAttribute('popover', 'manual')
    triggerOnly.setAttribute('hide-strategy', PopperHideStrategy.TRIGGER)
    document.body.append(popper, triggerOnly)
    expect(popper.hideStrategy).toBe(PopperHideStrategy.ALWAYS)
    expect(popper.getAttribute('popover')).toBe('auto')
    expect(triggerOnly.getAttribute('popover')).toBe('manual')

    popper.hideStrategy = PopperHideStrategy.TRIGGER
    expect(popper.getAttribute('popover')).toBe('manual')
    popper.setAttribute('hide-strategy', 'never')
    expect(popper.getAttribute('popover')).toBe('auto')
  })

  test('POPPER-4: placement prefers the bottom, unless the attribute names another known side', () => {
    PopperWebComponent.register()
    const popper = new PopperWebComponent()
    expect(popper.placement).toBe(PopperPlacement.BOTTOM)
    popper.setAttribute('placement', 'diagonal')
    expect(popper.placement).toBe(PopperPlacement.BOTTOM)
    popper.placement = PopperPlacement.TOP
    expect(popper.getAttribute('placement')).toBe(PopperPlacement.TOP)
  })

  test('POPPER-5: alignment defaults to start, unless the attribute names another known alignment', () => {
    PopperWebComponent.register()
    const popper = new PopperWebComponent()
    expect(popper.alignment).toBe(PopperAlignment.START)
    popper.setAttribute('alignment', 'justify')
    expect(popper.alignment).toBe(PopperAlignment.START)
    popper.alignment = PopperAlignment.CENTER
    expect(popper.getAttribute('alignment')).toBe(PopperAlignment.CENTER)
  })

  test('POPPER-14: offset (the anchor point the aligned edge goes to) defaults to the alignment, unless the attribute names another', () => {
    PopperWebComponent.register()
    const popper = new PopperWebComponent()
    expect(popper.offset).toBe(PopperAlignment.START)
    popper.alignment = PopperAlignment.END
    expect(popper.offset).toBe(PopperAlignment.END)
    popper.setAttribute('offset', 'middle')
    expect(popper.offset).toBe(PopperAlignment.END)
    popper.offset = PopperAlignment.CENTER
    expect(popper.getAttribute('offset')).toBe(PopperAlignment.CENTER)
  })

  test('POPPER-6: the fallbacks change on opening and whenever the open popper moves, so it starts from the preferred position again', async () => {
    const popper = document.createElement(PopperWebComponent.tag)
    document.body.appendChild(popper)
    let left = 0
    jest.spyOn(popper, 'getBoundingClientRect').mockImplementation(() => DOMRect.fromRect({ x: left, y: 0 }))
    const nextFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const beforeToggle = (newState: string) => popper.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState }))
    const resets = () => popper.hasAttribute('data-position-reset')

    beforeToggle('open')
    await nextFrames()
    expect(resets()).toBe(true)
    await nextFrames()
    expect(resets()).toBe(true) // not moved: left alone

    left = 10
    await nextFrames()
    expect(resets()).toBe(false) // moved while open

    beforeToggle('closed')
    left = 20
    await nextFrames()
    expect(resets()).toBe(false) // closed: no longer tracked
  })

  test('POPPER-7: the arrow goes on the edge facing the invoker, at its center; without an invoker, or covering it, there is none', async () => {
    const popper = document.createElement(PopperWebComponent.tag)
    const anchor = document.createElement('button')
    document.body.append(anchor, popper)
    jest.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 100, y: 0, width: 40, height: 20 }))
    const popperRect = jest
      .spyOn(popper, 'getBoundingClientRect')
      .mockReturnValue(DOMRect.fromRect({ x: 90, y: 28, width: 80, height: 40 }))
    const nextFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const open = (source: Element | null) => popper.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open', source }))

    open(anchor)
    await nextFrames()
    expect(popper.getAttribute('data-placed')).toBe(PopperPlacement.BOTTOM)
    expect(popper.style.getPropertyValue('--popper-arrow-offset-local')).toBe('30px')

    popperRect.mockReturnValue(DOMRect.fromRect({ x: 90, y: -50, width: 80, height: 40 })) // flipped above
    await nextFrames()
    expect(popper.getAttribute('data-placed')).toBe(PopperPlacement.TOP)

    popperRect.mockReturnValue(DOMRect.fromRect({ x: 100, y: 0, width: 80, height: 40 })) // covering it (overlap)
    await nextFrames()
    expect(popper.hasAttribute('data-placed')).toBe(false)

    open(null)
    await nextFrames()
    expect(popper.hasAttribute('data-placed')).toBe(false)
  })

  test('POPPER-8: closes when focus moves outside it and its invoker, unless only the trigger dismisses it', () => {
    const popper = document.createElement(PopperWebComponent.tag)
    const anchor = document.createElement('button')
    const item = document.createElement('button')
    const elsewhere = document.createElement('select')
    popper.append(item)
    document.body.append(anchor, popper, elsewhere)
    const hidePopover = jest.fn()
    popper.hidePopover = hidePopover
    popper.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open', source: anchor }))

    item.focus()
    anchor.focus()
    expect(hidePopover).not.toHaveBeenCalled()
    elsewhere.focus()
    expect(hidePopover).toHaveBeenCalledTimes(1)

    popper.setAttribute('hide-strategy', PopperHideStrategy.TRIGGER)
    anchor.focus()
    elsewhere.focus()
    expect(hidePopover).toHaveBeenCalledTimes(1)
  })

  test('POPPER-9: Escape closes an open trigger-only popper (the browser does it for the others)', () => {
    const popper = document.createElement(PopperWebComponent.tag)
    document.body.append(popper)
    const hidePopover = jest.fn()
    popper.hidePopover = hidePopover
    const pressKey = (key: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    const beforeToggle = (newState: string) => popper.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState }))

    beforeToggle('open')
    pressKey('Escape')
    expect(hidePopover).not.toHaveBeenCalled() // hide-strategy="always": left to the browser

    popper.setAttribute('hide-strategy', PopperHideStrategy.TRIGGER)
    pressKey('Enter')
    expect(hidePopover).not.toHaveBeenCalled()
    pressKey('Escape')
    expect(hidePopover).toHaveBeenCalledTimes(1)

    beforeToggle('closed')
    pressKey('Escape')
    expect(hidePopover).toHaveBeenCalledTimes(1)
  })

  // jsdom has no popover api: the trigger link and show / hide are stubbed, show / hide still firing beforetoggle
  const setupTriggered = () => {
    jest.useFakeTimers()
    const popper = document.createElement(PopperWebComponent.tag)
    const trigger = document.createElement('button')
    const item = document.createElement('button')
    const outside = document.createElement('button')
    popper.append(item)
    document.body.append(trigger, popper, outside)
    Object.defineProperty(trigger, 'popoverTargetElement', { value: popper })
    const beforeToggle = (newState: string, source?: Element) =>
      popper.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState, source }))
    const showPopover = jest.fn((options?: { source?: Element }) => beforeToggle('open', options?.source))
    const hidePopover = jest.fn(() => beforeToggle('closed'))
    Object.assign(popper, { showPopover, hidePopover })
    const pointer = (type: string, target: Element, relatedTarget: Element) =>
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, relatedTarget }))
    return { popper, trigger, item, outside, showPopover, hidePopover, pointer }
  }

  test('POPPER-10: show-strategy interest opens it on hovering or focusing the trigger, and a click on the trigger keeps it open; closing is left to hide-strategy', () => {
    const { popper, trigger, item, outside, showPopover, hidePopover, pointer } = setupTriggered()

    pointer('pointerover', trigger, outside)
    expect(showPopover).not.toHaveBeenCalled() // show-strategy click: left to the trigger

    popper.setAttribute('show-strategy', PopperShowStrategy.INTEREST)
    pointer('pointerover', trigger, outside)
    expect(showPopover).toHaveBeenCalledWith({ source: trigger })
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    trigger.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)

    pointer('pointerout', item, outside)
    jest.advanceTimersByTime(500)
    expect(hidePopover).not.toHaveBeenCalled() // hide-strategy always: the pointer leaving doesn't close it

    hidePopover()
    trigger.focus()
    expect(showPopover).toHaveBeenCalledTimes(2)
  })

  test('POPPER-11: hide-strategy interest closes it once the pointer leaves both the trigger and the popper, however and wherever it was opened', () => {
    const { popper, trigger, item, outside, showPopover, hidePopover, pointer } = setupTriggered()
    popper.setAttribute('hide-strategy', PopperHideStrategy.INTEREST)
    expect(popper.getAttribute('popover')).toBe('auto')
    showPopover({ source: trigger }) // as the trigger's click would

    pointer('pointerout', trigger, outside) // crossing the gap...
    pointer('pointerover', item, outside) // ...into the popper
    jest.advanceTimersByTime(500)
    expect(hidePopover).not.toHaveBeenCalled()
    pointer('pointerout', item, outside)
    jest.advanceTimersByTime(500)
    expect(hidePopover).toHaveBeenCalledTimes(1)

    // opened at another anchor (e.g. one following the pointer): its trigger still counts
    const anchor = document.createElement('span')
    document.body.append(anchor)
    showPopover({ source: anchor })
    pointer('pointerout', trigger, outside)
    jest.advanceTimersByTime(500)
    expect(hidePopover).toHaveBeenCalledTimes(2)
  })

  test('POPPER-13: opening unrolls from the side the popper ended up on, known on its first frame; not without a duration', async () => {
    const popper = document.createElement(PopperWebComponent.tag)
    const anchor = document.createElement('button')
    document.body.append(anchor, popper)
    jest.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 100, y: 100, width: 40, height: 20 }))
    jest.spyOn(popper, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 90, y: 40, width: 80, height: 52 })) // flipped above
    const animate = jest.fn()
    Object.assign(popper, { animate })
    const nextFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const open = () => popper.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open', source: anchor }))

    popper.style.transitionDuration = '0.15s' // the stylesheet's, which jest doesn't load
    open()
    await nextFrames()
    expect(animate).toHaveBeenCalledTimes(1)
    expect(animate).toHaveBeenCalledWith([{ clipPath: 'inset(100% 0 0 0)' }, {}], { duration: 150, easing: 'ease-out' })
    expect(popper.style.getPropertyValue('--popper-hidden-clip-local')).toBe('inset(100% 0 0 0)') // for hiding

    popper.style.transitionDuration = '0s' // e.g. reduced motion
    open()
    await nextFrames()
    expect(animate).toHaveBeenCalledTimes(1)
  })

  test('POPPER-2: keeps pre-rendered shadow content instead of re-rendering it', async () => {
    // jsdom can't parse declarative shadow DOM; a shadow root attached before the upgrade is the same starting state
    const tag = 'enhanced-dom-popper-prerendered'
    const popper = document.createElement(tag)
    popper.attachShadow({ mode: 'open' }).innerHTML = '<p>pre-rendered</p>'
    document.body.appendChild(popper)
    customElements.define(tag, class extends PopperWebComponent {})
    await waitForRender()
    expect(popper.shadowRoot?.querySelector('p')?.textContent).toBe('pre-rendered')
    expect(popper.shadowRoot?.querySelector('slot')).toBeNull()
  })
})
