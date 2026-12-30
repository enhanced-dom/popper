import { AnchorWebComponent } from '../src/anchor.webcomponent'

describe('anchor webcomponent', () => {
  afterEach(() => document.body.replaceChildren())

  test('ANCHOR-1: follows the pointer anywhere in the document while connected', () => {
    AnchorWebComponent.register()
    const anchor = document.createElement(AnchorWebComponent.tag)
    const elsewhere = document.createElement('div')
    document.body.append(anchor, elsewhere)
    const move = (clientX: number, clientY: number) =>
      elsewhere.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX, clientY }))
    const position = () => [anchor.style.getPropertyValue('--anchor-x-local'), anchor.style.getPropertyValue('--anchor-y-local')]

    move(10, 20)
    expect(position()).toEqual(['10px', '20px'])

    anchor.remove()
    move(30, 40)
    expect(position()).toEqual(['10px', '20px'])
  })

  test('ANCHOR-2: with `for`, follows the pointer only over that element (its descendants and shadow root included)', () => {
    AnchorWebComponent.register()
    const anchor = document.createElement(AnchorWebComponent.tag)
    const area = document.createElement('div')
    const label = document.createElement('span')
    const elsewhere = document.createElement('div')
    area.id = 'area'
    area.append(label)
    const shadowed = area.attachShadow({ mode: 'open' })
    shadowed.innerHTML = '<b></b><slot></slot>'
    anchor.setAttribute('for', 'area')
    document.body.append(anchor, area, elsewhere)
    const move = (target: Element, clientX: number, clientY: number) =>
      target.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, composed: true, clientX, clientY }))
    const position = () => [anchor.style.getPropertyValue('--anchor-x-local'), anchor.style.getPropertyValue('--anchor-y-local')]

    move(label, 10, 20)
    expect(position()).toEqual(['10px', '20px'])
    move(shadowed.querySelector('b') ?? area, 11, 21)
    expect(position()).toEqual(['11px', '21px'])
    move(elsewhere, 300, 400)
    expect(position()).toEqual(['11px', '21px'])

    anchor.setAttribute('for', 'missing')
    move(label, 12, 22)
    expect(position()).toEqual(['11px', '21px'])
  })
})
