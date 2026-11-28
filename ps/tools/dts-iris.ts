// ps-effect gen (Iris): membuat `index.d.ts` di samping setiap `output-iris/<Modul>/index.js`.
//
// Sumber tipe:
//   - `iris watch query module <M> --json`: signature setiap ekspor, termasuk constructor ADT
//   - `iris watch query definition type <M>.<X>`: lokasi deklarasi tipe, lalu isi `type`/`newtype`
//     dibaca dari source (query hanya memberi kind-nya)
//   - import di source: untuk me-resolve nama tipe yang dicetak tanpa qualifier
//
// Bedanya dengan gen/dts.ts (purs): ADT dipetakan ke discriminated union sesuai runtime Iris:
//   data Shape = Circle Number | Empty   ->   type Shape = { readonly tag: "Circle"; readonly _1: number } | "Empty"
//
// Pemakaian: IRIS=/path/ke/iris node gen/dts-iris.ts [outputDir=output-iris]
// Bila belum ada `iris watch` untuk outputDir, skrip menjalankannya sendiri lalu menghentikannya.

import { spawn, spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { parseType, splitSignature, type Row, type Ty } from "./ps-type.ts"

const IRIS = process.env.IRIS ?? "iris"
const outDir = process.argv[2] ?? "output-iris"
const BINDING = "EffectTS"

// ---------------------------------------------------------------------------
// Klien `iris watch query`

function query(...args: string[]): { ok: true; value: any } | { ok: false; code: number; message: string } {
  const r = spawnSync(IRIS, ["watch", "query", "-o", outDir, "--json", ...args], { encoding: "utf8" })
  if (r.status === 4) return { ok: false, code: 4, message: "tidak ada watcher" }
  try {
    const j = JSON.parse(r.stdout)
    return j.kind === "result" ? { ok: true, value: j.value } : { ok: false, code: r.status ?? 1, message: j.message }
  } catch {
    return { ok: false, code: r.status ?? 1, message: (r.stderr || r.stdout).trim() }
  }
}

async function ensureWatcher(): Promise<(() => void) | null> {
  if (query("wait").ok) return null
  const child = spawn(IRIS, ["watch", "-o", outDir, "-q", "--color", "never"], { stdio: "ignore" })
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 500))
    if (query("wait").ok) return () => child.kill()
  }
  child.kill()
  throw new Error("iris watch tidak siap dalam 60 detik")
}

// ---------------------------------------------------------------------------
// Source: header modul, import, deklarasi tipe

const fileText = new Map<string, string>()
const read = (path: string) => {
  if (!fileText.has(path)) fileText.set(path, readFileSync(path, "utf8"))
  return fileText.get(path)!
}
const moduleOfFile = (path: string) => read(path).match(/^module\s+([\w.]+)/m)?.[1] ?? null

type Import = { module: string; names: string[] | null; hiding: boolean; alias?: string }
const moduleSource = new Map<string, string>() // modul -> path source

function imports(module: string): Import[] {
  const path = moduleSource.get(module)
  if (!path) return []
  const src = read(path).replace(/--[^\n]*/g, "")
  const out: Import[] = []
  // satu deklarasi import = baris `import` + baris lanjutan yang berindentasi
  for (const m of src.matchAll(/^import\s+([\w.]+)([^\n]*(?:\n[ \t]+[^\n]*)*)/gm)) {
    const rest = m[2].replace(/\s+/g, " ")
    const alias = rest.match(/\)?\s*as\s+([\w.]+)\s*$/)?.[1]
    const list = rest.match(/\((.*)\)/)?.[1]
    const names = list
      ? list.split(",").map((s) => s.trim().replace(/^(type|class)\s+/, "").replace(/\(.*$/, "").trim()).filter(Boolean)
      : null
    out.push({ module: m[1], names, hiding: /^\s*hiding\b/.test(rest), alias })
  }
  return out
}

type TypeDecl =
  | { kind: "synonym"; params: string[]; body: Ty; module: string }
  | { kind: "newtype" | "data"; params: string[]; module: string }
  | { kind: "foreign"; arity: number; module: string }

/** Baca deklarasi tipe dari source pada lokasi `definition`. */
function readTypeDecl(module: string, name: string): TypeDecl | null {
  const def = query("definition", "type", `${module}.${name}`)
  if (!def.ok) return null
  const loc = def.value.locations[0]
  const path = resolve(loc.path)
  const lines = read(path).split("\n")
  const re = new RegExp(`^(type|newtype|data|foreign import data)\\s+${name}\\b`)
  let i = loc.line - 1
  while (i < lines.length && !re.test(lines[i])) i++
  if (i >= lines.length) return null
  let text = lines[i]
  for (let j = i + 1; j < lines.length && (/^\s/.test(lines[j]) || lines[j] === ""); j++) text += "\n" + lines[j]
  text = text.replace(/--[^\n]*/g, "")
  const head = text.match(re)![1]
  const defModule = moduleOfFile(path) ?? module
  if (head === "foreign import data") {
    const kind = text.split("::")[1] ?? ""
    return { kind: "foreign", arity: (kind.match(/->/g) ?? []).length, module: defModule }
  }
  const [lhs, ...rhs] = text.slice(text.indexOf(name) + name.length).split("=")
  const params = lhs.trim().split(/\s+/).filter(Boolean).map((p) => p.replace(/^\(|::.*$|\)$/g, "")).filter(Boolean)
  if (head === "type") return { kind: "synonym", params, body: parseType(rhs.join("="), params), module: defModule }
  return { kind: head as "newtype" | "data", params, module: defModule }
}

// ---------------------------------------------------------------------------
// Resolusi nama tipe

const PRIM_TYPES = new Set(["Int", "Number", "String", "Char", "Boolean", "Array", "Record", "Function", "Type", "Row", "Symbol", "Constraint"])
const resolved = new Map<string, string | null>()
const warnings = new Set<string>()

/** Nama tipe mentah (mis. `Ref`, `Row.Cons`) di dalam `module` -> nama kanonik `Modul.Nama`. */
function resolveName(module: string, raw: string): string | null {
  const key = `${module}|${raw}`
  if (resolved.has(key)) return resolved.get(key)!
  const dot = raw.lastIndexOf(".")
  const qual = dot > 0 ? raw.slice(0, dot) : null
  const name = raw.slice(dot + 1)
  const imps = imports(module)

  let candidates: string[]
  if (qual) {
    candidates = imps.filter((i) => i.alias === qual).map((i) => i.module)
    if (candidates.length === 0) candidates = [qual] // sudah qualified penuh
  } else {
    const explicit = imps.filter((i) => i.names && !i.hiding && i.names.includes(name)).map((i) => i.module)
    // Iris mencetak nama tanpa qualifier walau di-import qualified (`Ref` dari `import Effect.Ref as Ref`)
    const open = imps.filter((i) => !explicit.includes(i.module)).map((i) => i.module)
    candidates = [...explicit, module, ...(PRIM_TYPES.has(name) ? ["Prim"] : []), ...open, "Prim"]
  }
  let result: string | null = null
  for (const c of candidates) {
    const def = query("definition", "type", `${c}.${name}`)
    if (!def.ok) continue
    const path = resolve(def.value.locations[0].path)
    const m = moduleOfFile(path)
    if (m) {
      result = `${m}.${name}`
      if (!moduleSource.has(m) && !path.includes("/Prim")) moduleSource.set(m, path)
      break
    }
  }
  if (!result) warnings.add(`nama tipe tidak ter-resolve: ${raw} (di ${module})`)
  resolved.set(key, result)
  return result
}

// ---------------------------------------------------------------------------
// Data per modul: signature ekspor & constructor ADT

const moduleExports = new Map<string, { name: string; type: string; doc: string | null }[]>()
function exportsOf(module: string) {
  if (!moduleExports.has(module)) {
    const r = query("module", module)
    moduleExports.set(
      module,
      r.ok
        ? r.value.declarations.map((d: any) => ({ ...splitSignature(d.signature), doc: d.documentation }))
        : [],
    )
  }
  return moduleExports.get(module)!
}

/** Hasil akhir tipe fungsi: `a -> b -> T x` -> `T x`, beserta jumlah argumen. */
function resultOf(t: Ty): { res: Ty; arity: number } {
  let arity = 0
  for (;;) {
    if (t.k === "forall") t = t.body
    else if (t.k === "fn") { arity++; t = t.res }
    else return { res: t, arity }
  }
}
const headName = (t: Ty) => (t.k === "con" ? t.name : t.k === "app" && t.head.k === "con" ? t.head.name : null)

type Ctor = { name: string; type: Ty; args: Ty[]; resArgs: Ty[] }
function constructorsOf(module: string, typeName: string): Ctor[] {
  const out: Ctor[] = []
  for (const e of exportsOf(module)) {
    if (!/^[A-Z]/.test(e.name) || isKind(e.type)) continue
    let t: Ty
    try { t = parseType(e.type) } catch { continue }
    if (t.k === "app" || t.k === "con" || t.k === "forall" || t.k === "fn") {
      const { res } = resultOf(t)
      if (headName(res) !== typeName) continue
      const args: Ty[] = []
      let cur = t.k === "forall" ? t.body : t
      while (cur.k === "fn") { args.push(cur.arg); cur = cur.res }
      out.push({ name: e.name, type: t, args, resArgs: res.k === "app" ? res.args : [] })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Pemetaan Ty -> TypeScript

type Ctx = {
  module: string // modul tempat tipe ditulis (untuk resolusi nama)
  emitIn: string // modul .d.ts yang sedang ditulis (untuk import relatif)
  vars: Map<string, string>
  used: Set<string>
  rowUsed: Set<string>
}

const tsVar = (v: string) => {
  const n = v.replace(/'/g, "_").replace(/^./, (c) => c.toUpperCase())
  return ["Tagged", "ServiceId", "ReadonlyArray", "Promise"].includes(n) ? `${n}_` : n
}
const label = (l: string) => (/^[A-Za-z_$][\w$]*$/.test(l) ? l : JSON.stringify(l))
const union = (xs: string[]) => (xs.length ? xs.join(" | ") : "never")
const ref = (ctx: Ctx, module: string, name: string) =>
  module === ctx.emitIn ? name : `import("../${module}/index.js").${name}`

const needed = new Map<string, Set<string>>() // modul -> tipe yang perlu di-emit
const need = (module: string, name: string) => {
  if (!needed.has(module)) needed.set(module, new Set())
  needed.get(module)!.add(name)
}

const declCache = new Map<string, TypeDecl | null>()
function declOf(qname: string): TypeDecl | null {
  if (!declCache.has(qname)) {
    const i = qname.lastIndexOf(".")
    declCache.set(qname, readTypeDecl(qname.slice(0, i), qname.slice(i + 1)))
  }
  return declCache.get(qname)!
}

function substitute(t: Ty, s: Map<string, Ty>): Ty {
  switch (t.k) {
    case "var": return s.get(t.name) ?? t
    case "app": return { ...t, head: substitute(t.head, s), args: t.args.map((a) => substitute(a, s)) }
    case "fn": return { k: "fn", arg: substitute(t.arg, s), res: substitute(t.res, s) }
    case "forall": { const s2 = new Map(s); t.vars.forEach((v) => s2.delete(v)); return { ...t, body: substitute(t.body, s2) } }
    case "constrained": return { ...t, constraints: t.constraints.map((c) => substitute(c, s)), body: substitute(t.body, s) }
    case "record": case "row": return { ...t, row: { fields: t.row.fields.map(([l, f]) => [l, substitute(f, s)]), tail: t.row.tail && substitute(t.row.tail, s) } }
    default: return t
  }
}

/** Ratakan row; sinonim row (`RepoErrors e`) diekspansi di tempat. Mengembalikan field + modul asal tiap field. */
function flattenRow(t: Ty, module: string): { fields: [string, Ty, string][]; tail?: string } {
  if (t.k === "row") {
    const rest = t.row.tail ? flattenRow(t.row.tail, module) : { fields: [] }
    return { fields: [...t.row.fields.map(([l, f]) => [l, f, module] as [string, Ty, string]), ...rest.fields], tail: rest.tail }
  }
  if (t.k === "var") return { fields: [], tail: t.name }
  const h = headName(t)
  if (h) {
    const q = resolveName(module, h)
    const d = q ? declOf(q) : null
    if (d?.kind === "synonym") {
      const args = t.k === "app" ? t.args : []
      return flattenRow(substitute(d.body, new Map(d.params.map((p, i) => [p, args[i]]))), d.module)
    }
  }
  warnings.add(`row tidak dikenal di ${module}`)
  return { fields: [] }
}

function toTS(t: Ty, ctx: Ctx): string {
  switch (t.k) {
    case "var": {
      const n = ctx.vars.get(t.name)
      if (!n) return "unknown"
      ctx.used.add(t.name)
      return n
    }
    case "str": return JSON.stringify(t.value)
    case "int": return String(t.value)
    case "wildcard": return "unknown"
    case "record": {
      const r = flattenRow({ k: "row", row: t.row }, ctx.module)
      if (r.fields.length === 0 && r.tail && ctx.vars.has(r.tail)) { ctx.used.add(r.tail); return ctx.vars.get(r.tail)! }
      const fs = r.fields.map(([l, f, m]) => `readonly ${label(l)}: ${toTS(f, { ...ctx, module: m })}`)
      return fs.length ? `{ ${fs.join("; ")} }` : "{}"
    }
    case "row": return "never"
    case "fn": return `(arg: ${toTS(t.arg, ctx)}) => ${toTS(t.res, ctx)}`
    case "forall": {
      const inner: Ctx = { ...ctx, vars: new Map(ctx.vars), used: new Set(), rowUsed: new Set() }
      t.vars.forEach((v) => inner.vars.set(v, tsVar(v)))
      const out = toTS(t.body, inner)
      for (const u of inner.used) if (!t.vars.includes(u)) ctx.used.add(u)
      for (const u of inner.rowUsed) if (!t.vars.includes(u)) ctx.rowUsed.add(u)
      const own = t.vars.filter((v) => inner.used.has(v))
      const gens = [
        ...own.filter((v) => !inner.rowUsed.has(v)).map(tsVar),
        ...own.filter((v) => inner.rowUsed.has(v)).map((v) => `${tsVar(v)} = never`),
      ]
      if (!gens.length) return out
      if (out.startsWith("(")) return `<${gens.join(", ")}>${out}`
      // nilai non-fungsi (mis. `Nothing :: forall a. Maybe a`): kovarian, isi never
      const names = own.map(tsVar).join("|")
      return out.replace(new RegExp(`\\s*\\|\\s*\\b(${names})\\b`, "g"), "").replace(new RegExp(`\\b(${names})\\b`, "g"), "never")
    }
    case "constrained": {
      let out = toTS(t.body, ctx)
      for (const c of [...t.constraints].reverse()) {
        const h = headName(c)
        const q = h ? resolveName(ctx.module, h) : null
        out = q?.startsWith("Prim.") ? `() => ${out}` : `(dict: unknown /* ${q ?? h} */) => ${out}`
      }
      return out
    }
    case "con":
    case "app": {
      const h = headName(t)
      if (!h) return "unknown"
      const q = resolveName(ctx.module, h)
      const args = t.k === "app" ? t.args : []
      const a = (i: number) => toTS(args[i], ctx)
      if (!q) return `unknown /* ${h} */`
      switch (q) {
        case "Prim.Int": case "Prim.Number": return "number"
        case "Prim.String": case "Prim.Char": return "string"
        case "Prim.Boolean": return "boolean"
        case "Data.Unit.Unit": return "void"
        case "Prim.Array": return `ReadonlyArray<${a(0)}>`
        case "Prim.Function": return `(arg: ${a(0)}) => ${a(1)}`
        case "Prim.Record": return toTS({ k: "record", row: args[0]?.k === "row" ? args[0].row : { fields: [], tail: args[0] } }, ctx)
        case "Effect.Effect": return `() => ${a(0)}`
        case `${BINDING}.Eff`: {
          const tg = ref(ctx, BINDING, "Tagged"), sid = ref(ctx, BINDING, "ServiceId")
          const withTail = (r: { tail?: string }, xs: string[]) => {
            if (r.tail && ctx.vars.has(r.tail)) { ctx.used.add(r.tail); ctx.rowUsed.add(r.tail); xs.push(ctx.vars.get(r.tail)!) }
            return union(xs)
          }
          const er = flattenRow(args[0], ctx.module), rr = flattenRow(args[1], ctx.module)
          const errs = er.fields.map(([l, f, m]) => `${tg}<${JSON.stringify(l)}, ${toTS(f, { ...ctx, module: m })}>`)
          const reqs = rr.fields.map(([l]) => `${sid}<${JSON.stringify(l)}>`)
          return `$Effect.Effect<${a(2)}, ${withTail(er, errs)}, ${withTail(rr, reqs)}>`
        }
        case `${BINDING}.Key`: return `$Context.Service<${ref(ctx, BINDING, "ServiceId")}<${a(0)}>, ${a(1)}>`
        case `${BINDING}.Layer`: return `$Layer.Layer<${ref(ctx, BINDING, "ServiceId")}<${a(0)}>>`
        case `${BINDING}.Promise`: return `globalThis.Promise<${a(0)}>`
        case `${BINDING}.Schedule`: return `$Schedule.Schedule<any>`
        case `${BINDING}.Option.Option`: return `$Option.Option<${a(0)}>`
        case "Data.Array.NonEmpty.Internal.NonEmptyArray": {
          // runtime plain array dengan minimal satu elemen: `readonly [A, ...A[]]` (= Array.NonEmptyReadonlyArray)
          const t = a(0)
          return `readonly [${t}, ...${/^[\w.]+$/.test(t) ? `${t}[]` : `Array<${t}>`}]`
        }
        case `${BINDING}.Literal.Literal`: {
          // runtime string label itu sendiri: Literal ( light :: Unit, dark :: Unit ) -> "light" | "dark"
          const r = flattenRow(args[0], ctx.module)
          return union(r.fields.map(([l]) => JSON.stringify(l)))
        }
        case `${BINDING}.TaggedUnion.TaggedUnion`: {
          // runtime `{ _tag, ...fields }` = bentuk Schema.TaggedStruct / defineTaggedUnion Foldkit
          const tg = ref(ctx, BINDING, "Tagged")
          const r = flattenRow(args[0], ctx.module)
          return union(r.fields.map(([l, f, m]) => `${tg}<${JSON.stringify(l)}, ${toTS(f, { ...ctx, module: m })}>`))
        }
      }
      // Data.Function.Uncurried.FnN: fungsi JS multi-argumen biasa di runtime
      const fnN = q.match(/^Data\.Function\.Uncurried\.Fn(\d+)$/)
      if (fnN) {
        const n = Number(fnN[1])
        const params = Array.from({ length: n }, (_, k) => `arg${k}: ${a(k)}`)
        return `(${params.join(", ")}) => ${a(n)}`
      }
      const i = q.lastIndexOf(".")
      const mod = q.slice(0, i), name = q.slice(i + 1)
      const d = declOf(q)
      if (d?.kind === "synonym") {
        // sinonim row tidak punya padanan TS; sinonim biasa direferensikan by name
        if (d.body.k === "row") return "never"
        need(mod, name)
        return ref(ctx, mod, name) + (args.length ? `<${args.map((_, k) => a(k)).join(", ")}>` : "")
      }
      if (d) {
        need(mod, name)
        return ref(ctx, mod, name) + (args.length ? `<${args.map((_, k) => a(k)).join(", ")}>` : "")
      }
      warnings.add(`deklarasi tipe tidak ditemukan: ${q}`)
      return `unknown /* ${q} */`
    }
  }
}

// ---------------------------------------------------------------------------
// Emit

const newCtx = (module: string, emitIn: string, params: string[] = []): Ctx => ({
  module, emitIn, vars: new Map(params.map((p) => [p, tsVar(p)])), used: new Set(), rowUsed: new Set(),
})
const gen = (ps: string[]) => (ps.length ? `<${ps.map(tsVar).join(", ")}>` : "")

function emitType(module: string, name: string): string[] {
  const d = declOf(`${module}.${name}`)
  if (!d) return [`// ${name}: deklarasi tidak ditemukan`]
  if (d.kind === "foreign") {
    if (module === BINDING || module.startsWith(`${BINDING}.`)) return [`// ${name}: foreign data, dipetakan khusus`]
    const ps = Array.from({ length: d.arity }, (_, i) => `T${i}`)
    // brand invariant terhadap parameter: Ref<number> tidak bisa dipakai sebagai Ref<string>
    const brand = ps.length ? `(_: [${ps.join(", ")}]) => [${ps.join(", ")}]` : "never"
    return [`/** foreign data ${module}.${name}: opaque */`, `export interface ${name}${ps.length ? `<${ps.join(", ")}>` : ""} { readonly "~ps-foreign/${module}.${name}": ${brand} }`]
  }
  if (d.kind === "synonym") {
    if (d.body.k === "row") return [`// row synonym ${name}: diekspansi di tempat pemakaian`]
    return [`export type ${name}${gen(d.params)} = ${toTS(d.body, newCtx(d.module, module, d.params))}`]
  }
  const ctors = constructorsOf(module, name)
  if (d.kind === "newtype" && ctors.length === 1) {
    const c = ctors[0]
    const rename = new Map(c.resArgs.map((r, i) => [r.k === "var" ? r.name : `_${i}`, d.params[i]]))
    const ctx = newCtx(module, module, d.params)
    const inner = toTS(substitute(c.args[0], new Map([...rename].map(([k, v]) => [k, { k: "var", name: v } as Ty]))), ctx)
    return [`/** newtype (dihapus di runtime) */`, `export type ${name}${gen(d.params)} = ${inner}`]
  }
  if (ctors.length === 0) {
    const ps = d.params.map(tsVar)
    const brand = ps.length ? `(_: [${ps.join(", ")}]) => [${ps.join(", ")}]` : "never"
    return [`/** ${d.kind} ${name}: constructor tidak diekspor (tipe abstrak) */`, `export interface ${name}${gen(d.params)} { readonly "~ps-abstract/${module}.${name}": ${brand} }`]
  }
  // ADT Iris: nullary -> "Nama", n-ary -> { tag: "Nama", _1, ..., _n }
  const variants = ctors.map((c) => {
    if (c.args.length === 0) return JSON.stringify(c.name)
    const s = new Map(c.resArgs.map((r, i) => [r.k === "var" ? r.name : `_${i}`, { k: "var", name: d.params[i] } as Ty]))
    const ctx = newCtx(module, module, d.params)
    const fs = c.args.map((arg, i) => `readonly _${i + 1}: ${toTS(substitute(arg, s), ctx)}`)
    return `{ readonly tag: ${JSON.stringify(c.name)}; ${fs.join("; ")} }`
  })
  return [`/** data ${name} (representasi Iris) */`, `export type ${name}${gen(d.params)} =\n  | ${variants.join("\n  | ")}`]
}

const HELPERS = [
  `/** Identitas service = key string \`Context.Service\` (= label row di PureScript). */`,
  `export interface ServiceId<L> { readonly "~ps-effect/service": L }`,
  `/** Error bertipe: label row = nilai \`_tag\` di runtime. */`,
  `export type Tagged<T, F> = { readonly _tag: T } & F`,
]

function header(module: string, partial: boolean) {
  return [
    `// Dibuat otomatis oleh gen/dts-iris.ts dari \`iris watch query\`. Jangan diedit.`,
    ...(partial ? [`// Parsial: hanya tipe dari modul ini yang dirujuk modul proyek.`] : []),
    `import type { Context as $Context, Effect as $Effect, Layer as $Layer, Option as $Option, Schedule as $Schedule } from "effect"`,
    "",
    ...(module === BINDING ? HELPERS : []),
  ]
}

function emitUserModule(module: string): string {
  const lines = header(module, false)
  const exps = exportsOf(module)
  // tipe yang diekspor: signature-nya berupa kind (`Shape :: Type`, `Box :: Type -> Type`)
  for (const e of exps) if (/^[A-Z]/.test(e.name) && isKind(e.type)) lines.push(...emitType(module, e.name))
  for (const e of exps) {
    if (isKind(e.type) && /^[A-Z]/.test(e.name)) continue
    if (e.doc) lines.push(`/** ${e.doc.replace(/\*\//g, "*\\/").replace(/\n/g, "\n * ")} */`)
    try {
      lines.push(`export declare const ${e.name}: ${toTS(parseType(e.type), newCtx(module, module))}`)
    } catch (err) {
      warnings.add(`${module}.${e.name}: ${(err as Error).message.slice(0, 100)}`)
      lines.push(`export declare const ${e.name}: unknown // gagal di-parse`)
    }
  }
  return lines.join("\n") + "\n"
}

const isKind = (t: string) => {
  try { return isKindTy(parseType(t)) } catch { return false }
}
function isKindTy(t: Ty): boolean {
  if (t.k === "fn") return isKindTy(t.arg) && isKindTy(t.res)
  if (t.k === "forall") return isKindTy(t.body)
  if (t.k === "var") return true
  const h = headName(t)
  return h === "Type" || h === "Row" || h === "Symbol" || h === "Constraint"
}

// ---------------------------------------------------------------------------
// Main

const stop = await ensureWatcher()
try {
  const userModules: string[] = []
  for (const dir of readdirSync(outDir)) {
    const meta = join(outDir, dir, "metadata.json")
    if (!existsSync(meta)) continue
    const m = JSON.parse(readFileSync(meta, "utf8"))
    if (m.editable) {
      userModules.push(dir)
      moduleSource.set(dir, m.source)
    }
    const old = join(outDir, dir, "index.d.ts")
    if (existsSync(old)) rmSync(old)
  }

  for (const m of userModules) {
    writeFileSync(join(outDir, m, "index.d.ts"), emitUserModule(m))
    console.log(`✓ ${m}/index.d.ts`)
  }
  // modul library yang tipenya dirujuk: emit parsial (tipe saja) sampai titik tetap
  const done = new Set<string>()
  for (let changed = true; changed; ) {
    changed = false
    for (const [mod, names] of needed) {
      if (userModules.includes(mod)) continue
      const key = `${mod}:${[...names].sort().join(",")}`
      if (done.has(key)) continue
      done.add(key)
      changed = true
      const lines = header(mod, true)
      for (const n of [...names].sort()) lines.push(...emitType(mod, n))
      writeFileSync(join(outDir, mod, "index.d.ts"), lines.join("\n") + "\n")
    }
  }
  const libs = [...needed.keys()].filter((m) => !userModules.includes(m))
  if (libs.length) console.log(`✓ parsial (tipe yang dirujuk): ${libs.map((m) => `${m}/index.d.ts`).join(", ")}`)
  for (const w of warnings) console.log(`  ! ${w}`)
} finally {
  stop?.()
}
