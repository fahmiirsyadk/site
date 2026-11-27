// ps-effect check-ffi: memverifikasi bahwa implementasi FFI cocok dengan tipe yang
// diklaim `foreign import` di PureScript.
//
// Cara kerja, per modul PureScript yang punya foreign import:
//   1. Daftar nama foreign diambil dari output/<M>/corefn.json, dan file FFI dari `modulePath`.
//   2. Dibuat file kontrak output/<M>/ffi-contract.ts:
//        import type * as Decl from "./index.js"         // tipe klaim PS (index.d.ts hasil gen/dts.ts)
//        import * as Impl from "../../src/<M>.js"        // implementasi nyata (re-export TS ikut terbaca)
//        export const x: typeof Decl.x = Impl.x          // tsc: implementasi harus assignable ke klaim
//   3. Semua kontrak dicek dengan `tsc` (CLI), lalu setiap diagnostic dipetakan ke nama foreign-nya.
//   4. Asal implementasi juga diklasifikasikan:
//        TS          -> pengecekan penuh (file FFI me-re-export dari file .ts)
//        JS          -> lemah: tipe hasil inferensi dari JS, parameter umumnya `any`
//        non-ekspor  -> tidak dicek, karena docs.json hanya memuat tipe yang diekspor
//
// Pemakaian: node gen/check-ffi.ts [outputDir=output] [srcPrefix=src/]   (exit 1 bila ada yang tidak cocok)
//            node gen/check-ffi.ts --iris [outputDir=output-iris]
//   Mode --iris: modul & file FFI dari metadata.json, nama foreign import dibaca dari source,
//   tipe klaim dari index.d.ts hasil gen/dts-iris.ts.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { spawnSync } from "node:child_process"

const args = process.argv.slice(2)
const iris = args[0] === "--iris"
if (iris) args.shift()
const outDir = args[0] ?? (iris ? "output-iris" : "output")
const srcPrefix = args[1] ?? "src/"

/** Modul proyek yang punya FFI: nama foreign import, nama yang diekspor, dan path file FFI. */
function ffiModule(m: string): { foreign: string[]; exported: Set<string>; ffiFile: string } | null {
  if (iris) {
    const metaPath = join(outDir, m, "metadata.json")
    if (!existsSync(metaPath)) return null
    const meta = JSON.parse(readFileSync(metaPath, "utf8"))
    if (!meta.editable || !meta.foreign) return null
    const src = readFileSync(meta.source, "utf8").replace(/--[^\n]*/g, "")
    const foreign = [...src.matchAll(/^foreign import\s+(?!data\b)([a-z_][\w']*)\s*::/gm)].map((x) => x[1])
    const dts = existsSync(join(outDir, m, "index.d.ts")) ? readFileSync(join(outDir, m, "index.d.ts"), "utf8") : ""
    const exported = new Set([...dts.matchAll(/^export declare const ([\w$]+):/gm)].map((x) => x[1]))
    return { foreign, exported, ffiFile: meta.source.replace(/\.purs$/, ".js") }
  }
  const corefnPath = join(outDir, m, "corefn.json")
  if (!existsSync(corefnPath)) return null
  const corefn = JSON.parse(readFileSync(corefnPath, "utf8"))
  if (!corefn.modulePath.startsWith(srcPrefix) || corefn.foreign.length === 0) return null
  const docs = JSON.parse(readFileSync(join(outDir, m, "docs.json"), "utf8"))
  const exported = new Set<string>(docs.declarations.filter((d: any) => d.info.declType === "value").map((d: any) => d.title))
  return { foreign: corefn.foreign, exported, ffiFile: resolve(corefn.modulePath.replace(/\.purs$/, ".js")) }
}

type Item = { module: string; name: string; status: "ok" | "mismatch" | "weak" | "unexported"; detail?: string }
const items: Item[] = []
const contracts: { file: string; module: string; ffiFile: string; lineToName: Map<number, string> }[] = []

for (const m of readdirSync(outDir)) {
  const info = ffiModule(m)
  if (!info || info.foreign.length === 0) continue
  const { exported, ffiFile } = info
  const contractFile = resolve(outDir, m, "ffi-contract.ts")
  const implSpec = relative(join(outDir, m), ffiFile).replaceAll("\\", "/")

  const lines = [
    `// Dibuat otomatis oleh gen/check-ffi.ts. Jangan diedit.`,
    `import type * as Decl from "./index.js"`,
    `import * as Impl from "${implSpec.startsWith(".") ? implSpec : "./" + implSpec}"`,
    `// \`any\` lolos dari semua cek assignability (mis. re-export nama yang tidak ada dari file .js),`,
    `// jadi ditolak secara eksplisit.`,
    `type NotAny<T> = 0 extends 1 & T ? "IMPLEMENTASI_ANY" : true`,
    "",
  ]
  const lineToName = new Map<number, string>()
  for (const name of info.foreign) {
    if (!exported.has(name)) {
      items.push({ module: m, name, status: "unexported" })
      continue
    }
    lineToName.set(lines.length, name) // nomor baris 0-based
    lines.push(
      `export const ${name}: typeof Decl.${name} = Impl.${name}; const ${name}$notAny: NotAny<typeof Impl.${name}> = true`,
    )
  }
  writeFileSync(contractFile, lines.join("\n") + "\n")
  contracts.push({ file: contractFile, module: m, ffiFile, lineToName })
}

// ---------------------------------------------------------------------------
// Typecheck semua kontrak sekaligus lewat CLI tsc (TS 7 tidak lagi punya compiler API JS)

const tsconfigPath = resolve(outDir, "tsconfig.ffi-contract.json")
writeFileSync(
  tsconfigPath,
  JSON.stringify(
    {
      compilerOptions: {
        target: "es2022",
        module: "nodenext",
        moduleResolution: "nodenext",
        strict: true,
        noEmit: true,
        allowJs: true, // agar file FFI .js (dan re-export TS-nya) terbaca
        // checkJs dibutuhkan untuk menangkap re-export nama yang tidak ada: TS memberinya
        // "error type" yang menelan conditional type, jadi cek NotAny tidak cukup.
        // Diagnostic lain dari file .js diabaikan (lihat RESOLUTION_ERRORS).
        checkJs: true,
        allowImportingTsExtensions: true,
        skipLibCheck: true,
      },
      files: contracts.map((c) => relative(outDir, c.file)),
    },
    null,
    2,
  ),
)
const tsc = spawnSync("npx", ["tsc", "-p", tsconfigPath, "--pretty", "false"], { encoding: "utf8" })
const diagnostics: { file: string; line: number; text: string }[] = []
for (const raw of (tsc.stdout + tsc.stderr).split("\n")) {
  const m = raw.match(/^(.+?)\((\d+),(\d+)\): error (TS\d+: .*)$/)
  if (m) diagnostics.push({ file: resolve(m[1]), line: Number(m[2]) - 1, text: m[4] })
  else if (raw.startsWith(" ") && diagnostics.length) diagnostics[diagnostics.length - 1].text += "\n" + raw.trim()
}

// TS2305/TS2724: modul tidak punya ekspor bernama X; TS2307: modul tidak ditemukan
const RESOLUTION_ERRORS = /^TS(2305|2724|2307):/

/** Asal tiap ekspor file FFI: re-export dari file .ts -> "ts", selain itu dianggap JS. */
function exportOrigins(ffiFile: string): Map<string, string> {
  const src = readFileSync(ffiFile, "utf8")
  const out = new Map<string, string>()
  for (const m of src.matchAll(/export\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g))
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()!
      if (name) out.set(name, m[2])
    }
  return out
}

for (const c of contracts) {
  const errors = new Map<string, string>()
  for (const d of diagnostics) {
    if (d.file !== c.file) continue
    const name = c.lineToName.get(d.line)
    if (name)
      errors.set(
        name,
        d.text.includes('"IMPLEMENTASI_ANY"')
          ? "implementasi bertipe `any`: ekspor tidak ditemukan atau tidak bertipe"
          : (errors.get(name) ?? d.text),
      )
    else console.error(`! ${relative(".", c.file)}:${d.line + 1}: ${d.text}`)
  }
  // error resolusi di file FFI itu sendiri -> petakan ke nama ekspor di baris tersebut
  const ffiLines = readFileSync(c.ffiFile, "utf8").split("\n")
  for (const d of diagnostics) {
    if (d.file !== c.ffiFile || !RESOLUTION_ERRORS.test(d.text)) continue
    const missing = d.text.match(/exported member(?: named)? '([^']+)'/)?.[1]
    const names = missing ? [missing] : [...c.lineToName.values()].filter((n) => ffiLines[d.line]?.includes(n))
    for (const n of names) errors.set(n, `file FFI ${relative(".", c.ffiFile)}:${d.line + 1}: ${d.text}`)
  }

  const origins = exportOrigins(c.ffiFile)
  for (const name of c.lineToName.values()) {
    const from = origins.get(name)
    if (errors.has(name)) items.push({ module: c.module, name, status: "mismatch", detail: errors.get(name) })
    else if (from && /\.(ts|mts|cts)$/.test(from)) items.push({ module: c.module, name, status: "ok", detail: from })
    else items.push({ module: c.module, name, status: "weak", detail: relative(".", c.ffiFile) })
  }
}

// ---------------------------------------------------------------------------
// Laporan

const icon = { ok: "✓", mismatch: "✗", weak: "~", unexported: "-" }
const label = {
  ok: "cocok (implementasi TS)",
  mismatch: "TIDAK COCOK",
  weak: "lemah (implementasi JS, tipe hasil inferensi)",
  unexported: "tidak dicek (tidak diekspor)",
}
for (const m of new Set(items.map((i) => i.module))) {
  console.log(`\n${m}`)
  for (const i of items.filter((x) => x.module === m && x.status !== "unexported")) {
    console.log(`  ${icon[i.status]} ${i.name}: ${label[i.status]}${i.status === "mismatch" ? "" : `  [${i.detail}]`}`)
    if (i.status === "mismatch") console.log(i.detail!.split("\n").map((l) => "      " + l).join("\n"))
  }
  const un = items.filter((x) => x.module === m && x.status === "unexported").map((x) => x.name)
  if (un.length) console.log(`  - ${un.length} tidak dicek (tidak diekspor): ${un.join(", ")}`)
}
const count = (s: Item["status"]) => items.filter((i) => i.status === s).length
console.log(
  `\nRingkasan: ${count("ok")} cocok, ${count("mismatch")} tidak cocok, ${count("weak")} lemah, ${count("unexported")} tidak dicek`,
)
if (count("mismatch") > 0) process.exit(1)
