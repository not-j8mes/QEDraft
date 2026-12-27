// Loosens a few browser types for `npm run typecheck`. Elements found with a selector could be any
// kind, and the browser turns attribute values into text itself. Nothing here reaches the app.
interface ParentNode {
  querySelector(selectors: string): any
  querySelectorAll(selectors: string): NodeListOf<any>
}
interface EventTarget {
  closest?(selectors: string): any
  matches?(selectors: string): boolean
}
interface Element {
  closest(selectors: string): any
  setAttribute(name: string, value: string | number | boolean): void
}
interface CSSStyleDeclaration {
  setProperty(property: string, value: string | number | null, priority?: string): void
}
