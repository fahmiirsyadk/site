import * as Markup from '../ps/output/Site.Markup/index.js'

// Implementasinya ditulis di PureScript (ps/src/Site/Markup.purs). Anotasi di
// bawah adalah kontraknya: tsc menolak bila tipe hasil generator
// (ps/output/*/index.d.ts) tidak cocok dengan API yang dipakai modul lain.
export const escapeMarkup: (value: string) => string = Markup.escapeMarkup
