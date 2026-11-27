// FFI modul Site.Post.
// - `Date.parse` JS, sama dengan versi TypeScript asli (NaN untuk tanggal tidak valid,
//   dan dibiarkan merambat).
// - Konstanta situs diambil langsung dari `src/config.ts`, supaya tidak ada salinan kedua.
//   Path ini berlaku dari `ps/src/Site/` maupun `ps/output/Site.Post/` (kedalamannya sama).
export const parseDate = (value) => Date.parse(value);
export { siteName, socialDirectory } from "../../../src/config.ts";
