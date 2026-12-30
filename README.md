# @enhanced-dom/popper

Anchored popover webcomponent, usable as a dropdown, a menu (with nested submenus) or a tooltip.

## Getting started

Run `npm install`.

## Demo

The [live demo](docs/index.html) shows an "Actions" menu with a "See more" submenu. Its controls move the button to the window's edges and corners, and change every attribute below, including anchoring the menu to the pointer.

## Usage

```html
<button type="button" popovertarget="menu">Actions</button>
<enhanced-dom-popper id="menu" arrow>
  <button type="button">Edit</button>
  <button type="button">Delete</button>
</enhanced-dom-popper>
```

```ts
import { PopperWebComponent } from '@enhanced-dom/popper'

PopperWebComponent.register()
```

## How it works

- **Native popover.** The popper is a native popover (`popover="auto"` or `"manual"`, picked by `hide-strategy`). Opening, closing, the top layer and focus come from the browser, e.g. through `<button popovertarget="...">` (the trigger), or `showPopover()` / `hidePopover()`.
- **CSS anchor positioning.** The element that opened it (the trigger, or the `source` given to `showPopover({ source })`) is its anchor. `placement`, `alignment` and `offset` are pure css; no re-render.
- **Fallbacks.** When the preferred position doesn't fit the window, the browser flips it (e.g. above instead of below). While open, the popper goes back to the preferred position as soon as that fits again.
- **Arrow.** With `arrow`, the arrow sits on the edge facing the anchor, wherever the popper ended up, pointing at the anchor's center. It is hidden when the popper covers its anchor (`overlap`) or has none.
- **Nesting.** A popper inside another popper's content is its submenu: the browser keeps the parent open while the submenu is, and closes the submenu with the parent.
- **Reveal.** Showing unrolls the popper from the edge facing its anchor, and hiding rolls it back up (where the browser can animate `display`). There is no animation with `prefers-reduced-motion: reduce`.

## Attributes

| Attribute       | Values                                                  | Description                                                                                                                                                                                                                                                  |
| --------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `placement`     | `bottom` (default), `top`, `left`, `right`, `overlap`   | Preferred side of the anchor. `overlap` covers the anchor, at least as wide as it, like a macOS pop-up button's menu.                                                                                                                                        |
| `alignment`     | `start` (default), `center`, `end`                      | Which edge of the popper lines up along that side.                                                                                                                                                                                                           |
| `offset`        | `start`, `center`, `end` (default: same as `alignment`) | Which point of the anchor that edge lines up with. E.g. `alignment="start" offset="center"`: the popper starts at the anchor's center.                                                                                                                       |
| `show-strategy` | `click` (default), `interest`                           | `click`: the trigger toggles it. `interest`: hovering or focusing the trigger opens it, and clicking the trigger keeps it open.                                                                                                                              |
| `hide-strategy` | `always` (default), `interest`, `trigger`               | `always`: Escape, the trigger, a click outside, or focus moving elsewhere. `interest`: the same, plus the pointer leaving both the trigger and the popper. `trigger`: Escape or the trigger only (a manual popover, so it doesn't close other open poppers). |
| `arrow`         | boolean attribute                                       | Shows the arrow.                                                                                                                                                                                                                                             |

Unknown values fall back to the default. All of them are also properties (`placement`, `alignment`, `offset`, `showStrategy`, `hideStrategy`, `arrow`), and their values are exported as enums: `PopperPlacement`, `PopperAlignment`, `PopperShowStrategy`, `PopperHideStrategy` (also `PopperWebComponent.placements`, `.alignments`, `.showStrategies`, `.hideStrategies`).

`hide-strategy` sets the `popover` attribute, overriding one set by hand.

## Css variables

Set them on the element, or on any ancestor (they inherit through shadow roots).

| Variable                    | Default   | Description                                                |
| --------------------------- | --------- | ---------------------------------------------------------- |
| `--popper-background-color` | `#222`    | Background of the popper and its arrow.                    |
| `--popper-text-color`       | `white`   | Text color.                                                |
| `--popper-spacing`          | `0.3rem`  | Padding inside the popper.                                 |
| `--popper-border-radius`    | `0.25rem` | Corner radius.                                             |
| `--popper-arrow-size`       | `0.5rem`  | Arrow size, and the gap between the popper and its anchor. |
| `--popper-reveal-duration`  | `0.15s`   | Duration of the show / hide animation.                     |

They are also exposed, typed, as `PopperWebComponent.cssVariables`.

## Parts and slots

- Parts: `enhanced-dom-popper-wrapper`, `enhanced-dom-popper-arrow` (`PopperWebComponent.parts`), for styling from outside with `::part()`. They're also set as `exportparts`, so they stay reachable when the popper is inside another component's shadow root (hence the prefix: they sit next to that component's own parts).
- Slot: the default slot, for the content.

## Anchoring to the pointer: `enhanced-dom-anchor`

A zero-size element following the pointer, to show a popper at the pointer instead of at its trigger (e.g. a tooltip):

```html
<enhanced-dom-anchor for="trigger"></enhanced-dom-anchor>
<button type="button" id="trigger" popovertarget="tip">Hover me</button>
<enhanced-dom-popper id="tip" role="tooltip" show-strategy="interest" hide-strategy="interest" arrow>…</enhanced-dom-popper>
```

```ts
import { AnchorWebComponent } from '@enhanced-dom/popper'

AnchorWebComponent.register()
popper.showPopover({ source: anchor })
```

- It has to be outside the popper (an anchor can't be inside the element it positions). It may be in another shadow root.
- `for` (an element id, like on a `<label>`; also the `htmlFor` property): it only follows the pointer while over that element, so the popper stays inside it. Without `for`, it follows the pointer anywhere in the document.
- The popper still treats its `popovertarget` button as its trigger (e.g. for `interest`), whatever it was opened at.
