import { Option } from "effect";

export const some = (a) => Option.some(a);
export const none = Option.none();
export const matchImpl = (onNone) => (onSome) => (o) =>
  Option.match(o, { onNone: () => onNone, onSome });
