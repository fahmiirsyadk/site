import * as Rounding from '../../ps/output/Site.Hollow.Rounding/index.js'

// Implementasinya ditulis di PureScript (ps/src/Site/Hollow/Rounding.purs). Anotasi di
// bawah adalah kontraknya: tsc menolak bila tipe hasil generator
// (ps/output/*/index.d.ts) tidak cocok dengan API yang dipakai modul lain.
export const roundHalfEven: (value: number) => number = Rounding.roundHalfEven
