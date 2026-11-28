import { type Effect, type Schema, type Stream } from 'effect'

import {
  Command,
  type Component as UiComponent,
  type Router,
  Subscription,
  type View,
} from '@effect/ui'
import { Html } from '@effect/ui/html'

type Codec<A> = Schema.Codec<A, unknown>

type Services = Router.Push | Router.Router

type Issued<M> = Command.Command<M | UiComponent.Noop, Services>

type Sub<M> = Subscription.Subscription<M, Services>

type HeadEntry = View.HeadEntry<Html.Elements>

type Child<M> = View.Content<M, never> | string | null

type Ui<P, Mo, Msg, E> = UiComponent.Component<
  string,
  P,
  Mo,
  Msg,
  E,
  Services,
  Html.Elements
>

type Next<Mo, Msg, E> = {
  readonly model: Mo
  readonly commands: ReadonlyArray<Issued<Msg>>
  readonly events: ReadonlyArray<E>
}

type Current<P, Mo> = { readonly model: Mo; readonly props: P }

type Spec<P, Mo, Msg, E> = {
  readonly name: string
  readonly props: Codec<P> | null
  readonly model: Codec<Mo>
  readonly message: Codec<Msg>
  readonly events: Codec<E> | null
  readonly restore: ((model: Mo) => Mo) | null
  readonly init: (props: P) => Next<Mo, Msg, E>
  readonly update: (
    current: Current<P, Mo>,
  ) => (message: Msg) => Next<Mo, Msg, E>
  readonly subscriptions:
    | ((current: Current<P, Mo>) => ReadonlyArray<Sub<Msg>>)
    | null
  readonly head: ((current: Current<P, Mo>) => ReadonlyArray<HeadEntry>) | null
  readonly view: (h: Html.H<Msg>) => (current: Current<P, Mo>) => Child<Msg>
}

type Stepper<Mo, Msg, E> = {
  readonly set: (model: Mo) => Steps<Mo, Msg, E>
}

type Steps<Mo, Msg, E> = {
  readonly run: (command: Issued<Msg>) => Steps<Mo, Msg, E>
  readonly emit: (event: E) => Steps<Mo, Msg, E>
}

const settle = <Mo, Msg, E>(
  $: Stepper<Mo, Msg, E>,
  next: Next<Mo, Msg, E>,
): Mo | Steps<Mo, Msg, E> => {
  if (next.commands.length === 0 && next.events.length === 0) {
    return next.model
  }
  const ran = next.commands.reduce(
    (step, command) => step.run(command),
    $.set(next.model),
  )
  return next.events.reduce((step, event) => step.emit(event), ran)
}

export const component = <P, Mo, Msg, E>(
  spec: Spec<P, Mo, Msg, E>,
): Ui<P, Mo, Msg, E> => {
  const subscriptions = spec.subscriptions
  const head = spec.head
  const restore = spec.restore
  return Html.component({
    name: spec.name,
    props: spec.props ?? undefined,
    model: spec.model,
    message: spec.message,
    events: spec.events ?? undefined,
    restore: restore === null ? undefined : (model: Mo) => restore(model),
  }).make({
    init: $ => settle($, spec.init($.props)),
    update: ($, message) =>
      settle($, spec.update({ model: $.model, props: $.props })(message)),
    subscriptions:
      subscriptions === null
        ? undefined
        : ({ model, props }) => subscriptions({ model, props }),
    head:
      head === null ? undefined : ({ model, props }) => head({ model, props }),
    view: (h, model) => spec.view(h)({ model, props: h.props }),
  })
}

const handlersFor = <E, M>(
  events: Codec<E>,
  onEmit: (event: E) => M,
): Record<string, (event: E) => M> => {
  const cases: object = Reflect.get(events, 'cases') ?? {}
  return Object.fromEntries(Object.keys(cases).map(tag => [tag, onEmit]))
}

export const child =
  <P, Mo, Msg, E>(component: Ui<P, Mo, Msg, E>) =>
  <M>(h: Html.H<M>) =>
  (onEmit: (event: E) => M): Child<M> =>
    component(h, { onEmit: handlersFor(component.events, onEmit) })

export const keyedChild =
  <P, Mo, Msg, E>(component: Ui<P, Mo, Msg, E>) =>
  <M>(h: Html.H<M>) =>
  (key: string) =>
  (props: P) =>
  (onEmit: (event: E) => M): Child<M> =>
    component(h, {
      key,
      props,
      onEmit: handlersFor(component.events, onEmit),
    })

export const command =
  (name: string) =>
  <A>(args: Codec<A>) =>
  <M>(run: (args: A) => Effect.Effect<M>): Command.Factory<A, M> =>
    Command.make(name, { args }, run)

export const plainCommand =
  (name: string) =>
  <M>(run: Effect.Effect<M>): Command.Factory<{}, M> =>
    Command.make(name, {}, () => run)

export const issue =
  <A, M>(definition: Command.Factory<A, M>) =>
  (args: A): Issued<M> =>
    definition.make(args)

export const issuePlain = <M>(definition: Command.Factory<{}, M>): Issued<M> =>
  definition.make()

export const silent = <A, M>(command: Issued<A>): Issued<M> =>
  Command.asNoop(command)

export const subscription =
  (name: string) =>
  <M>(stream: Stream.Stream<M>): Sub<M> =>
    Subscription.make(name, true, () => stream)
