import { TAG } from './constants'

// namespaced: they're forwarded (exportparts) next to the parts of the component the popper is used in
export enum Parts {
  WRAPPER = `${TAG}-wrapper`,
  ARROW = `${TAG}-arrow`,
}
