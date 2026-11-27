// Parser tipe PureScript kecil untuk signature yang dicetak `iris watch query`
// dan untuk isi deklarasi `type`/`newtype` di source.
//
// Yang didukung: forall (termasuk `@a` dan binder ber-kind), kind application (`Cons @Type`), constraint `C a =>` dan
// `(C a, D b) =>`, fungsi `->`, aplikasi tipe, record `{ l :: T | r }`, row `( l :: T | r )`,
// tipe ber-kind `(e :: Row Type)`, string tipe-level, label tanpa kutip (`next-cursor`),
// nama qualified (`Row.Cons`), dan notasi unicode (∀ → ⇒ ∷).

export type Ty =
  | { k: "var"; name: string }
  | { k: "con"; name: string } // nama mentah (belum di-resolve), boleh qualified
  | { k: "app"; head: Ty; args: Ty[] }
  | { k: "fn"; arg: Ty; res: Ty }
  | { k: "forall"; vars: string[]; body: Ty }
  | { k: "constrained"; constraints: Ty[]; body: Ty }
  | { k: "record"; row: Row }
  | { k: "row"; row: Row }
  | { k: "str"; value: string }
  | { k: "int"; value: number }
  | { k: "wildcard" }

export type Row = { fields: [string, Ty][]; tail?: Ty }

type Tok = { t: string; v: string }

function lex(src: string): Tok[] {
  const s = src
    .replace(/--[^\n]*/g, "")
    .replaceAll("∀", "forall ")
    .replaceAll("→", "->")
    .replaceAll("⇒", "=>")
    .replaceAll("∷", "::")
  const out: Tok[] = []
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (/\s/.test(c)) { i++; continue }
    const two = s.slice(i, i + 2)
    if (two === "->" || two === "=>" || two === "::") { out.push({ t: two, v: two }); i += 2; continue }
    if ("(){},|.@=".includes(c)) { out.push({ t: c, v: c }); i++; continue }
    if (c === '"') {
      let j = i + 1, v = ""
      while (j < s.length && s[j] !== '"') { if (s[j] === "\\") j++; v += s[j]; j++ }
      out.push({ t: "str", v }); i = j + 1; continue
    }
    if (/[0-9]/.test(c)) {
      let j = i
      while (j < s.length && /[0-9]/.test(s[j])) j++
      out.push({ t: "int", v: s.slice(i, j) }); i = j; continue
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i
      for (;;) {
        while (j < s.length && (/[A-Za-z0-9_']/.test(s[j]) || (s[j] === "-" && s[j + 1] !== ">" && /[A-Za-z0-9]/.test(s[j + 1] ?? ""))))
          j++
        // `Row.Cons`, `Data.Maybe.Maybe`: segmen kapital diikuti titik + huruf
        const seg = s.slice(i, j).split(".").pop()!
        if (s[j] === "." && /^[A-Z]/.test(seg) && /[A-Za-z]/.test(s[j + 1] ?? "")) { j++; continue }
        break
      }
      const v = s.slice(i, j)
      out.push({ t: v === "forall" ? "forall" : "word", v }); i = j; continue
    }
    throw new Error(`karakter tak dikenal ${JSON.stringify(c)} di: ${src.slice(0, 120)}`)
  }
  return out
}

const isVarName = (w: string) => /^[a-z_]/.test(w) && !w.includes(".")

export function parseType(src: string, scope: Iterable<string> = []): Ty {
  const toks = lex(src)
  let p = 0
  const bound: string[][] = [[...scope]]
  const isBound = (n: string) => bound.some((b) => b.includes(n))
  const peek = (o = 0) => toks[p + o]
  const at = (t: string, o = 0) => peek(o)?.t === t
  const eat = (t: string) => {
    const tok = toks[p]
    if (!tok || tok.t !== t) throw new Error(`mengharapkan '${t}', dapat '${tok?.v ?? "EOF"}' di: ${src.slice(0, 160)}`)
    p++
    return tok
  }

  function type(): Ty {
    if (at("forall")) {
      p++
      const vars: string[] = []
      while (!at(".")) {
        if (at("(")) {
          eat("(")
          if (at("@")) p++
          vars.push(eat("word").v)
          eat("::")
          type() // kind, diabaikan
          eat(")")
        } else {
          if (at("@")) p++
          vars.push(eat("word").v)
        }
      }
      eat(".")
      bound.push(vars)
      const body = type()
      bound.pop()
      return { k: "forall", vars, body }
    }
    const lhs = fnType()
    if (at("=>")) {
      p++
      const constraints = lhs.k === "app" && (lhs as any).tuple ? (lhs as any).tuple : [lhs]
      return { k: "constrained", constraints, body: type() }
    }
    return lhs
  }

  function fnType(): Ty {
    const a = appType()
    if (at("->")) { p++; return { k: "fn", arg: a, res: type() } }
    return a
  }

  const startsAtom = () => {
    const t = peek()
    return !!t && (t.t === "word" || t.t === "str" || t.t === "int" || t.t === "(" || t.t === "{")
  }

  function appType(): Ty {
    const head = atom()
    const args: Ty[] = []
    for (;;) {
      if (at("@")) { p++; atom(); continue } // kind application `Cons @Type`: diabaikan
      if (!startsAtom()) break
      args.push(atom())
    }
    return args.length ? { k: "app", head, args } : head
  }

  function label(): string {
    const t = peek()
    if (t.t === "word" || t.t === "str") { p++; return t.v }
    throw new Error(`label tidak valid '${t.v}' di: ${src.slice(0, 160)}`)
  }

  function row(close: string): Row {
    const fields: [string, Ty][] = []
    let tail: Ty | undefined
    while (!at(close)) {
      if (at("|")) { p++; tail = type(); break }
      const l = label()
      eat("::")
      fields.push([l, type()])
      if (at(",")) p++
    }
    eat(close)
    return { fields, tail }
  }

  function atom(): Ty {
    const t = peek()
    if (!t) throw new Error(`akhir input tak terduga: ${src.slice(0, 160)}`)
    if (t.t === "str") { p++; return { k: "str", value: t.v } }
    if (t.t === "int") { p++; return { k: "int", value: Number(t.v) } }
    if (t.t === "word") {
      p++
      if (t.v === "_") return { k: "wildcard" }
      return isVarName(t.v) ? { k: "var", name: t.v } : { k: "con", name: t.v }
    }
    if (t.t === "{") { p++; return { k: "record", row: row("}") } }
    if (t.t === "(") {
      // `()` row kosong, `( | r )`, `( l :: T, ... )` row, `(e :: K)` ber-kind, `(T)`, `(C a, D b)`
      if (at(")", 1)) { p += 2; return { k: "row", row: { fields: [] } } }
      if (at("|", 1)) { p++; return { k: "row", row: row(")") } }
      const isLabel = (peek(1).t === "word" || peek(1).t === "str") && at("::", 2)
      if (isLabel && !(peek(1).t === "word" && isBound(peek(1).v))) { p++; return { k: "row", row: row(")") } }
      p++
      const inner = type()
      if (at("::")) { p++; type(); eat(")"); return inner } // tipe ber-kind
      if (at(",")) {
        const items = [inner]
        while (at(",")) { p++; items.push(type()) }
        eat(")")
        return Object.assign({ k: "app", head: { k: "con", name: "(,)" }, args: items } as Ty, { tuple: items })
      }
      eat(")")
      return inner
    }
    throw new Error(`token tak terduga '${t.v}' di: ${src.slice(0, 160)}`)
  }

  const result = type()
  if (p !== toks.length) throw new Error(`sisa input '${toks.slice(p).map((x) => x.v).join(" ")}' di: ${src.slice(0, 160)}`)
  return result
}

/** Pecah `nama :: tipe` hasil `iris watch query`. */
export function splitSignature(sig: string): { name: string; type: string } {
  const i = sig.indexOf("::")
  return { name: sig.slice(0, i).trim(), type: sig.slice(i + 2).trim() }
}
