import { Option } from 'effect'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

import {
  defaultSocialImage,
  siteName,
  socialCardHeight,
  socialCardMime,
  socialCardWidth,
  socialDirectory,
} from '../src/config.ts'
import { socialCardAlt, socialCardPath } from '../src/post.ts'
import { compileDirectory } from './contentPlugin.ts'
import type { CompiledPost } from './post.ts'
import {
  type AssetField,
  type SocialAsset,
  resolveSocialAsset,
} from './socialAsset.ts'
import { renderCard, requirePlaceholders } from './socialCard.ts'

const defaultTemplateFile = join(import.meta.dirname, 'social', 'card.svg')

type ManifestAsset = Readonly<{
  path: string
  width: number
  height: number
  mime: string
  alt: string
}>

type Source = Readonly<{
  entry: CompiledPost
  banner: SocialAsset | undefined
  ogImage: SocialAsset | undefined
}>

const cardAsset = (path: string, alt: string): ManifestAsset => ({
  path,
  width: socialCardWidth,
  height: socialCardHeight,
  mime: socialCardMime,
  alt,
})

const stillAssetOf = (
  asset: SocialAsset | undefined,
  alt: string,
): ReadonlyArray<ManifestAsset> =>
  asset?.kind === 'image' && !asset.isAnimated
    ? [
        {
          path: asset.path,
          width: asset.width,
          height: asset.height,
          mime: asset.mime,
          alt,
        },
      ]
    : []

const byText =
  <A>(text: (value: A) => string) =>
  (left: A, right: A): number => {
    const leftText = text(left)
    const rightText = text(right)
    return leftText < rightText ? -1 : leftText > rightText ? 1 : 0
  }

const refuseDuplicates = (entries: ReadonlyArray<CompiledPost>): void => {
  const seen = new Set<string>()
  entries.forEach(({ post }) => {
    const route = `${post.section}/${post.slug}`
    if (seen.has(route)) {
      throw new Error(`duplicate social route ${route}`)
    }
    seen.add(route)
  })
}

const localImagesOf = (
  sources: ReadonlyArray<Source>,
): ReadonlyArray<ManifestAsset> => {
  const byPath = new Map<string, ManifestAsset>()
  sources
    .flatMap(({ entry, banner, ogImage }) =>
      [banner, ogImage].flatMap(asset =>
        stillAssetOf(asset, socialCardAlt(entry.post)),
      ),
    )
    .forEach(asset => {
      if (!byPath.has(asset.path)) {
        byPath.set(asset.path, asset)
      }
    })
  return [...byPath.values()].sort(byText(asset => asset.path))
}

const manifestOf = (
  sources: ReadonlyArray<Source>,
  published: ReadonlyArray<Source>,
): string =>
  JSON.stringify({
    version: 1,
    width: socialCardWidth,
    height: socialCardHeight,
    mime: socialCardMime,
    default: cardAsset(defaultSocialImage, siteName),
    posts: published.map(({ entry: { post }, ogImage }) => ({
      section: post.section,
      slug: post.slug,
      card: cardAsset(socialCardPath(post), socialCardAlt(post)),
      ogImage: stillAssetOf(ogImage, socialCardAlt(post))[0] ?? null,
    })),
    localImages: localImagesOf(sources),
  })

export type SocialCardsOptions = Readonly<{
  contentDirectory: string
  staticDirectory: string
  templateFile?: string
}>

export const generateSocialCards = ({
  contentDirectory,
  staticDirectory,
  templateFile = defaultTemplateFile,
}: SocialCardsOptions): ReadonlyMap<string, string | Uint8Array> => {
  const template = readFileSync(templateFile, 'utf8')
  requirePlaceholders(template)
  const entries = compileDirectory(contentDirectory, () => undefined)
  refuseDuplicates(entries)
  const resolveField = (
    entry: CompiledPost,
    field: AssetField,
  ): SocialAsset | undefined =>
    resolveSocialAsset(
      staticDirectory,
      entry.post.slug,
      field,
      Option.getOrElse(entry.post[field], () => ''),
    )
  const sources = entries.map(entry => ({
    entry,
    banner: resolveField(entry, 'banner'),
    ogImage: resolveField(entry, 'ogImage'),
  }))
  const published = sources
    .filter(({ entry }) => entry.status === 'published')
    .sort(byText(({ entry: { post } }) => `${post.section}/${post.slug}`))
  return new Map<string, string | Uint8Array>([
    [defaultSocialImage, renderCard(template, 'default', siteName, undefined)],
    ...published.map(({ entry: { post }, banner }): [string, Uint8Array] => [
      socialCardPath(post),
      renderCard(template, post.slug, post.title, banner),
    ]),
    [`${socialDirectory}/manifest.json`, manifestOf(sources, published)],
  ])
}

export const socialCards = (options: SocialCardsOptions): Plugin => ({
  name: 'site-social-cards',
  generateBundle() {
    if (this.environment.name !== 'client') {
      return
    }
    generateSocialCards(options).forEach((source, path) => {
      this.emitFile({ type: 'asset', fileName: path.slice(1), source })
    })
  },
})
