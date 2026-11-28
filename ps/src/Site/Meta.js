// FFI modul Site.Meta.
// - Konstanta situs diambil langsung dari `src/config.ts`, supaya tidak ada salinan kedua.
//   Path ini berlaku dari `ps/src/Site/` maupun `ps/output/Site.Meta/` (kedalamannya sama).
// - Konstruktor JSON-LD adalah identitas: objeknya sudah berbentuk JSON-LD.
export {
  defaultSocialImage,
  githubDisplayName,
  githubProfileUrl,
  siteDescription,
  siteName,
  siteUrl,
  socialCardHeight,
  socialCardMime,
  socialCardWidth,
} from "../../../src/config.ts";

export const webSiteLd = (value) => value;
export const blogPostingLd = (value) => value;
export const imageUrlLd = (value) => value;
export const imageObjectLd = (value) => value;
