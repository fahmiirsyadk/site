import { type MetaTag, type PageHead, headTagSelectors } from './head'

const metaElement = (tag: MetaTag): HTMLMetaElement => {
  const element = document.createElement('meta')
  element.setAttribute(tag.attribute, tag.key)
  element.setAttribute('content', tag.content)
  return element
}

const structuredDataElement = (json: string): HTMLScriptElement => {
  const element = document.createElement('script')
  element.setAttribute('type', 'application/ld+json')
  element.textContent = json
  return element
}

export const syncDocumentHead = (head: PageHead): void => {
  headTagSelectors.forEach(selector => {
    document.head.querySelectorAll(selector).forEach(element => {
      element.remove()
    })
  })
  head.meta.forEach(tag => {
    document.head.append(metaElement(tag))
  })
  document.head.append(structuredDataElement(head.structuredData))
}
