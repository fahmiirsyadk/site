import { type Attribute, type Html, type HtmlBuilder } from 'foldkit/html'

import { internalLinkKey } from '../config'
import { type Message } from '../message'
import { type AppRoute, routePath } from '../route'

export const internalLinkAttributes = (
  route: AppRoute,
  attributes: ReadonlyArray<Attribute<Message>>,
  h: HtmlBuilder<Message>,
): ReadonlyArray<Attribute<Message>> => [
  h.Href(routePath(route)),
  h.DataAttribute(internalLinkKey, 'true'),
  ...attributes,
]

export const internalLink = (
  route: AppRoute,
  attributes: ReadonlyArray<Attribute<Message>>,
  children: ReadonlyArray<Html | string>,
  h: HtmlBuilder<Message>,
): Html => h.a(internalLinkAttributes(route, attributes, h), children)
