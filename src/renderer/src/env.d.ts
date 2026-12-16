/// <reference types="vite/client" />
import type { JSX as ReactJSX } from 'react'

declare global {
  // React 19 no longer declares a global JSX namespace; components use JSX.Element as their return type.
  namespace JSX {
    type Element = ReactJSX.Element
  }
}
