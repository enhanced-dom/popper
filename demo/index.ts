import { AnchorWebComponent, PopperAlignment, PopperHideStrategy, PopperShowStrategy, PopperPlacement, PopperWebComponent } from '../src'
import './demo.styles.css'

// where the button sits in the window (the controls take the center)
enum ButtonPosition {
  TOP_LEFT = 'top-left',
  TOP = 'top',
  TOP_RIGHT = 'top-right',
  LEFT = 'left',
  RIGHT = 'right',
  BOTTOM_LEFT = 'bottom-left',
  BOTTOM = 'bottom',
  BOTTOM_RIGHT = 'bottom-right',
}

// what the menu is positioned against: its trigger, or the pointer (an anchor element following it)
enum AnchorType {
  BUTTON = 'button',
  POINTER = 'pointer',
}

PopperWebComponent.register()
AnchorWebComponent.register()

const html = String.raw
const tag = PopperWebComponent.tag
const options = (values: string[], selected: string) =>
  values.map((value) => html`<option ${value === selected ? 'selected' : ''}>${value}</option>`).join('')

const root = document.getElementById('root')
if (root) {
  root.innerHTML = html`
    <main class="stage">
      <div class="controls">
        <small>
          The show strategy picks what opens the menu (a click, or hovering / focusing its trigger), the hide strategy what
          closes it. "See more" always opens on hover / focus and closes once the pointer leaves. Near the window edges the
          popper flips to where it fits.
        </small>
        <label>
          Button position
          <select id="position">${options(Object.values(ButtonPosition), ButtonPosition.TOP_LEFT)}</select>
        </label>
        <label>
          Anchor
          <select id="anchor">${options(Object.values(AnchorType), AnchorType.BUTTON)}</select>
        </label>
        <label>
          Preferred placement
          <select data-attribute="placement">
            ${options(Object.values(PopperPlacement), PopperPlacement.BOTTOM)}
          </select>
        </label>
        <label>
          Preferred alignment
          <select data-attribute="alignment">
            ${options(Object.values(PopperAlignment), PopperAlignment.START)}
          </select>
        </label>
        <label>
          Preferred offset
          <select data-attribute="offset">
            ${options(Object.values(PopperAlignment), PopperAlignment.START)}
          </select>
        </label>
        <label>
          Show strategy
          <select data-attribute="show-strategy">
            ${options(Object.values(PopperShowStrategy), PopperShowStrategy.CLICK)}
          </select>
        </label>
        <label>
          Hide strategy
          <select data-attribute="hide-strategy">
            ${options(Object.values(PopperHideStrategy), PopperHideStrategy.ALWAYS)}
          </select>
        </label>
        <label><input type="checkbox" id="arrow" checked /> Arrow</label>
        <label><input type="checkbox" id="submenu" checked /> Submenu</label>
      </div>
      <${AnchorWebComponent.tag} for="trigger"></${AnchorWebComponent.tag}>
      <button type="button" id="trigger" class="trigger" data-position="${ButtonPosition.TOP_LEFT}" popovertarget="menu">Actions</button>
      <${tag} id="menu" arrow>
        <div class="menu">
          <button type="button">Edit</button>
          <button type="button">Duplicate</button>
          <button type="button">Archive</button>
          <button type="button">Delete</button>
          <button type="button" class="more" popovertarget="more-menu">See more ›</button>
          <${tag}
            id="more-menu"
            show-strategy="${PopperShowStrategy.INTEREST}"
            hide-strategy="${PopperHideStrategy.INTEREST}"
            placement="${PopperPlacement.RIGHT}"
          >
            <div class="menu">
              <button type="button">Move</button>
              <button type="button">Share</button>
              <button type="button">Export</button>
            </div>
          </${tag}>
        </div>
      </${tag}>
    </main>
  `

  const trigger = root.querySelector('.trigger')
  const popper = root.querySelector('#menu')
  const positionSelect = root.querySelector('#position')
  if (trigger && positionSelect instanceof HTMLSelectElement) {
    positionSelect.addEventListener('change', () => trigger.setAttribute('data-position', positionSelect.value))
  }
  // each select mirrors its value onto the menu popper's attribute it names
  root.querySelectorAll<HTMLSelectElement>('select[data-attribute]').forEach((select) => {
    const attribute = select.dataset.attribute
    if (popper && attribute) {
      select.addEventListener('change', () => popper.setAttribute(attribute, select.value))
    }
  })
  const arrowCheckbox = root.querySelector('#arrow')
  if (popper && arrowCheckbox instanceof HTMLInputElement) {
    arrowCheckbox.addEventListener('change', () => popper.toggleAttribute('arrow', arrowCheckbox.checked))
  }
  // The trigger (popovertarget) anchors the menu to itself. At the pointer, the menu gets opened from here instead, with
  // the anchor as its source; these listeners on the trigger run before the popper's own (on the document).
  const anchor = root.querySelector(AnchorWebComponent.tag)
  const anchorSelect = root.querySelector('#anchor')
  if (trigger && popper instanceof HTMLElement && anchor instanceof HTMLElement && anchorSelect instanceof HTMLSelectElement) {
    const atPointer = () => anchorSelect.value === AnchorType.POINTER
    const opensOnInterest = () => popper.getAttribute('show-strategy') === PopperShowStrategy.INTEREST
    const isOpen = () => popper.matches(':popover-open')
    trigger.addEventListener('click', (event) => {
      if (atPointer()) {
        event.preventDefault()
        if (!isOpen()) {
          popper.showPopover({ source: anchor })
        } else if (!opensOnInterest()) {
          popper.hidePopover()
        }
      }
    })
    trigger.addEventListener('pointerover', () => {
      if (atPointer() && opensOnInterest() && !isOpen()) {
        popper.showPopover({ source: anchor })
      }
    })
  }
  // without its trigger, the submenu can't be opened
  const more = root.querySelector('.more')
  const submenuCheckbox = root.querySelector('#submenu')
  if (more && submenuCheckbox instanceof HTMLInputElement) {
    submenuCheckbox.addEventListener('change', () => more.toggleAttribute('hidden', !submenuCheckbox.checked))
  }
}
