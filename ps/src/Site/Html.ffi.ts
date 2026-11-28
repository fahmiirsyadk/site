import { type Stream } from 'effect'

import { type Component, Mount, type View } from '@effect/ui'
import { Html } from '@effect/ui/html'

type Builder<M> = View.ElementBuilder<M, never, any, any, any>

type Child<M> = View.Content<M, never> | string | null

type Issued<M> = Mount.Issued<M | Component.Noop, any, any, never>

type Factory<A> = Mount.Factory<{}, A, any, never>

type Attr = { readonly name: string; readonly value: string }

const record = (entries: ReadonlyArray<Attr>): Record<string, string> =>
  Object.fromEntries(entries.map(({ name, value }) => [name, value]))

export const elementImpl =
  (tag: string) =>
  <M>(h: Html.H<M>): Builder<M> => {
    const builder: Builder<M> = Reflect.get(h, tag)
    return builder
  }

export const textImpl = <M>(value: string): Child<M> => value

export const emptyImpl: Child<never> = null

export const nodeImpl = <M>(builder: Builder<M>): Child<M> => builder

export const classImpl =
  (value: string) =>
  <M>(builder: Builder<M>): Builder<M> =>
    builder instanceof Html.Element
      ? builder.class(value)
      : builder.attr('class', value)

export const attrImpl =
  (name: string) =>
  (value: string) =>
  <M>(builder: Builder<M>): Builder<M> =>
    builder.attr(name, value)

export const attrsImpl =
  (entries: ReadonlyArray<Attr>) =>
  <M>(builder: Builder<M>): Builder<M> =>
    builder.attrs(record(entries))

export const styleImpl =
  (entries: ReadonlyArray<Attr>) =>
  <M>(builder: Builder<M>): Builder<M> =>
    builder instanceof Html.Element ? builder.style(record(entries)) : builder

export const childrenImpl =
  <M>(items: ReadonlyArray<Child<M>>) =>
  (builder: Builder<M>): Builder<M> =>
    builder instanceof Html.Element ? builder.children(...items) : builder

export const keyImpl =
  (value: string) =>
  <M>(builder: Builder<M>): Builder<M> =>
    builder.key(value)

export const idImpl =
  (value: string) =>
  <M>(builder: Builder<M>): Builder<M> =>
    builder instanceof Html.Element ? builder.id(value) : builder

export const onImpl =
  (event: string) =>
  <M>(message: M) =>
  (builder: Builder<M>): Builder<M> =>
    builder.on(event, message)

export const onPointerImpl =
  (event: string) =>
  (preventDefault: boolean) =>
  <M>(
    handler: (payload: {
      readonly button: number
      readonly shift: boolean
      readonly ctrl: boolean
      readonly alt: boolean
      readonly meta: boolean
    }) => M | null,
  ) =>
  (builder: Builder<M>): Builder<M> =>
    builder.on(
      event,
      (payload: Html.PointerPayload) => handler(payload) ?? undefined,
      { preventDefault },
    )

export const onKeyImpl =
  (event: string) =>
  (preventDefault: boolean) =>
  <M>(handler: (payload: { readonly key: string }) => M | null) =>
  (builder: Builder<M>): Builder<M> =>
    builder.on(
      event,
      (payload: Html.KeyPayload) => handler(payload) ?? undefined,
      { preventDefault },
    )

export const onMountImpl =
  <M>(mount: Issued<M>) =>
  (builder: Builder<M>): Builder<M> =>
    builder.onMount(mount)

export const mountStreamImpl =
  (name: string) =>
  <A>(attach: (element: Element) => Stream.Stream<A>): Factory<A> =>
    Mount.makeStream(name, {}, (element: HTMLElement) => attach(element))

export const issueImpl = <A>(factory: Factory<A>): Issued<A> => factory()

export const issueSilentImpl = <M>(factory: Factory<never>): Issued<M> =>
  factory()

export const mapMountImpl =
  <A, M>(f: (a: A) => M) =>
  (mount: Issued<A>): Issued<M> =>
    mount.pipe(Mount.map(f))
