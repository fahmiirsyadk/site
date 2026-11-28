/// <reference types="@effect/ui/html/HtmlServerViteDocument" />

declare module 'markdown-it-footnote' {
  const footnote: import('markdown-it').PluginSimple
  export default footnote
}

declare module 'virtual:post-index' {
  export const postSummaries: ReadonlyArray<unknown>
  export const loadPostModule: Readonly<
    Record<string, () => Promise<{ readonly post: unknown }>>
  >
}

declare module 'virtual:post/*' {
  export const post: unknown
}
