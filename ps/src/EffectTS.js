import { Context, Effect, Layer, Schedule } from "effect";

// Monad
export const succeed = (a) => Effect.succeed(a);
export const mapImpl = (f) => (fa) => Effect.map(fa, f);
export const flatMapImpl = (fa) => (f) => Effect.flatMap(fa, f);
export const liftEffectImpl = (eff) => Effect.sync(eff);

// Error bertipe
export const failImpl = (tag) => (fields) => Effect.fail({ ...fields, _tag: tag });
export const catchTagImpl = (tag) => (handler) => (fa) =>
  Effect.catchTag(fa, tag, (err) => handler(err));
export const catchAllImpl = (handler) => (fa) =>
  Effect.catch(fa, (err) => handler(err?._tag ?? String(err)));
export const die = (msg) => Effect.die(new Error(msg));
export const orDie = (fa) => Effect.orDie(fa);

// Service
export const keyImpl = (name) => Context.Service(name);
export const serviceImpl = (k) => Effect.service(k);
export const layerSucceed = (k) => (impl) => Layer.succeed(k)(impl);
export const provideImpl = (layer) => (fa) => Effect.provide(fa, layer);

// Schedule & retry
export const exponential = (ms) => Schedule.exponential(`${ms} millis`);
export const spaced = (ms) => Schedule.spaced(`${ms} millis`);
export const retry = (schedule) => (times) => (fa) => Effect.retry(fa, { schedule, times });

// Interop
export const tryPromiseImpl = (tag) => (mkFields) => (mkPromise) =>
  Effect.tryPromise({
    try: () => mkPromise(),
    catch: (e) => ({ ...mkFields(e instanceof Error ? e.message : String(e)), _tag: tag }),
  });

export const sleep = (ms) => Effect.sleep(`${ms} millis`);
export const log = (msg) => Effect.log(msg);
export const forEachPar = (xs) => (f) => Effect.forEach(xs, f, { concurrency: "unbounded" });

export const runMain = (eff) => () => {
  Effect.runPromise(eff).catch((err) => {
    console.error("Defect:", err);
    process.exitCode = 1;
  });
};
