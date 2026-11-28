import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { build } from 'vite'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { cardSvg, wrapTitle } from '../ps/output/Site.SocialCard/index.js'
import { runMagick } from './imageMagick.ts'
import { type SocialAsset, resolveSocialAsset } from './socialAsset.ts'
import { ditherRgba, renderCard } from './socialCard.ts'
import { SocialCardError } from './socialCardError.ts'
import { generateSocialCards, socialCards } from './socialCards.ts'
import { staticFiles } from './staticFiles.ts'

let root: string

const inRoot = (...path: ReadonlyArray<string>): string => join(root, ...path)

const write = (path: string, source: string | Uint8Array): void => {
  mkdirSync(dirname(inRoot(path)), { recursive: true })
  writeFileSync(inRoot(path), source)
}

const writePost = (
  slug: string,
  fields: Readonly<Record<string, string>> = {},
): void => {
  const frontmatter = {
    title: 'A post',
    date: '2026-06-22T06:30:00+07:00',
    section: 'thought',
    status: 'published',
    ...fields,
  }
  const lines = Object.entries(frontmatter).map(
    ([key, value]) => `${key}: ${JSON.stringify(value)}`,
  )
  write(`content/${slug}.md`, `---\n${lines.join('\n')}\n---\n\nBody.\n`)
}

const options = () => ({
  contentDirectory: inRoot('content'),
  staticDirectory: inRoot('static'),
})

const generate = () => generateSocialCards(options())

const caught = (run: () => unknown): Error | undefined => {
  try {
    run()
    return undefined
  } catch (failure) {
    return failure instanceof Error ? failure : undefined
  }
}

const png = (): Buffer => runMagick(['-size', '8x8', 'xc:black', 'png:-'])

const animatedGif = (): Buffer =>
  runMagick(['-size', '8x8', 'xc:black', 'xc:white', 'gif:-'])

const bytesOf = (
  cards: ReadonlyMap<string, string | Uint8Array>,
  path: string,
): Buffer => {
  const source = cards.get(path)
  if (source === undefined) {
    throw new Error(`no output at ${path}`)
  }
  return Buffer.from(source)
}

const pixelsOf = (image: Uint8Array): string =>
  runMagick(['-', '-format', '%#', 'info:-'], image).toString('utf8')

const countNearWhite = (image: Uint8Array): number =>
  Number(
    runMagick(
      [
        '-',
        '-fuzz',
        '3%',
        '-fill',
        'black',
        '+opaque',
        '#f5f5f5',
        '-fill',
        'white',
        '-opaque',
        '#f5f5f5',
        '-format',
        '%[fx:mean.r*w*h]',
        'info:-',
      ],
      image,
    ).toString('utf8'),
  )

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'social-cards-'))
  mkdirSync(inRoot('content'))
  mkdirSync(inRoot('static', 'assets'), { recursive: true })
})

afterEach(() => {
  rmSync(root, { recursive: true })
})

describe('generated files', () => {
  test('are the default card, one card per published post by section and slug, and the manifest', () => {
    writePost('swing')
    writePost('file-name', { section: 'lab', slug: 'chosen-slug' })
    writePost('unfinished', { status: 'draft' })

    expect([...generate().keys()].sort()).toEqual([
      '/assets/social/default.png',
      '/assets/social/lab/chosen-slug.png',
      '/assets/social/manifest.json',
      '/assets/social/thought/swing.png',
    ])
  })

  test('are 1200x630 PNGs showing the title in light ink', () => {
    writePost('swing')
    const cards = generate()

    ;['/assets/social/default.png', '/assets/social/thought/swing.png'].forEach(
      path => {
        const card = bytesOf(cards, path)
        expect(
          runMagick(
            ['identify', '-format', '%m %w %h %z', '-'],
            card,
          ).toString(),
        ).toBe('PNG 1200 630 8')
        expect(countNearWhite(card)).toBeGreaterThan(1000)
      },
    )
  })

  test('refuse two posts on one route, draft or not', () => {
    writePost('one', { slug: 'same' })
    writePost('two', { slug: 'same', status: 'draft' })

    expect(generate).toThrow('duplicate social route thought/same')
  })
})

describe('template', () => {
  test('is refused when either placeholder is missing', () => {
    ;['<svg>{{COVER}}</svg>', '<svg>{{TITLE_LINES}}</svg>'].forEach(
      template => {
        write('card.svg', template)
        expect(() =>
          generateSocialCards({
            ...options(),
            templateFile: inRoot('card.svg'),
          }),
        ).toThrow('card.svg is missing a required placeholder')
      },
    )
  })

  test('takes a title as text, whatever markup or placeholder it contains', () => {
    const svg = cardSvg(
      '<svg>{{COVER}}{{TITLE_LINES}}</svg>',
      '<b> $& {{COVER}}',
      '<image/>',
    )

    expect(svg.match(/<image\/>/g)).toHaveLength(1)
    expect(svg).toContain('>&lt;b&gt; $&amp; {{COVER}}</text>')
  })
})

describe('title', () => {
  test('breaks between words before a line passes 25 characters', () => {
    expect(wrapTitle('aaaaaaaaaaaa bbbbbbbbbbbb c')).toEqual([
      'aaaaaaaaaaaa bbbbbbbbbbbb',
      'c',
    ])
  })

  test('ends the fourth line with an ellipsis when there is more', () => {
    const word = 'abcdefghijklmnopqrstuvwxy'

    expect(wrapTitle([word, word, word, word].join(' '))).toHaveLength(4)
    expect(wrapTitle([word, word, word, word, word].join(' ')).at(-1)).toBe(
      'abcdefghijklmnopqrs…',
    )
  })

  test.each([
    ['one line', 'Swing', 1],
    ['two lines', 'aaaaaaaaaaaa bbbbbbbbbbbb c', 2],
    ['three lines', 'aaaaaaaaaaaaaaaaaaaaaaaaa bbbbbbbbbbbbbbbbbbbbbbbbb c', 3],
    [
      'four lines',
      'aaaaaaaaaaaaaaaaaaaaaaaaa bbbbbbbbbbbbbbbbbbbbbbbbb ccccccccccccccccccccccccc d',
      4,
    ],
  ])(
    'sets %s a full line apart and centred on the card',
    (_, title, lineCount) => {
      const baselines = [
        ...cardSvg('{{TITLE_LINES}}', title, '').matchAll(/ y="(-?\d+)"/g),
      ].map(([, y]) => Number(y))
      const gaps = baselines.flatMap((y, index) =>
        index === 0 ? [] : [y - (baselines[index - 1] ?? 0)],
      )

      expect(baselines).toHaveLength(lineCount)
      expect(gaps.every(gap => gap === 108)).toBe(true)
      expect((Math.min(...baselines) + Math.max(...baselines)) / 2).toBe(360)
    },
  )

  test('is the site name when the title has no words', () => {
    expect(wrapTitle(' \t ')).toEqual(['Faah'])
  })
})

describe('cover', () => {
  const inkOf = (luminance: number): ReadonlyArray<number> =>
    [...ditherRgba(64, 64, new Uint8Array(64 * 64).fill(luminance))].filter(
      (_, index) => index % 4 === 3,
    )

  test('inks black fully and white not at all, fading out at the edge', () => {
    const black = inkOf(0)

    expect(black[32 * 64 + 32]).toBe(255)
    expect(black.slice(0, 64).every(alpha => alpha === 0)).toBe(true)
    expect(inkOf(255).every(alpha => alpha === 0)).toBe(true)
  })

  test('inks a mid grey in the order of the 4x4 Bayer thresholds', () => {
    const grey = inkOf(128)
    const tile = [0, 1, 2, 3].map(y =>
      [0, 1, 2, 3].map(x => (grey[(32 + y) * 64 + 32 + x] === 255 ? 1 : 0)),
    )

    expect(tile).toEqual([
      [0, 1, 0, 1],
      [0, 0, 1, 0],
      [0, 1, 0, 1],
      [1, 0, 0, 0],
    ])
  })

  test('keeps the aspect ratio and crops at the centre', () => {
    write(
      'static/assets/bands.png',
      runMagick([
        '-size',
        '20x20',
        'xc:white',
        'xc:black',
        'xc:white',
        '+append',
        'png:-',
      ]),
    )
    const bands: SocialAsset = {
      kind: 'image',
      path: '/assets/bands.png',
      file: inRoot('static/assets/bands.png'),
      width: 60,
      height: 20,
      mime: 'image/png',
      isAnimated: false,
    }
    const card = renderCard(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">{{COVER}}</svg>',
      'swing',
      'Swing',
      bands,
    )
    const probes = [230, 340, 600, 860, 970]
    const alphas = runMagick(
      [
        '-',
        '-format',
        probes.map(x => `%[fx:p{${x},315}.a]`).join(' '),
        'info:-',
      ],
      card,
    )
      .toString('utf8')
      .split(' ')
      .map(Number)

    expect(alphas).toEqual([0, 1, 1, 1, 0])
  }, 20_000)

  test('comes from a still local banner, and otherwise matches a post without one', () => {
    write('static/assets/still.png', png())
    write('static/assets/moving.gif', animatedGif())
    writePost('plain')
    writePost('still', { banner: '/assets/still.png' })
    writePost('moving', { banner: '/assets/moving.gif' })
    writePost('remote', { banner: 'https://example.com/a.png' })
    const cards = generate()
    const pixels = (slug: string): string =>
      pixelsOf(bytesOf(cards, `/assets/social/thought/${slug}.png`))

    expect(pixels('still')).not.toBe(pixels('plain'))
    expect(pixels('moving')).toBe(pixels('plain'))
    expect(pixels('remote')).toBe(pixels('plain'))
  }, 20_000)
})

describe('asset validation', () => {
  const BANNER_OR_OG_IMAGE: ReadonlyArray<readonly [string, string, string]> = [
    ['outside /assets/', '/fonts/a.png', 'must be a local /assets/ path'],
    ['with a query', '/assets/a.png?v=1', 'must be a local /assets/ path'],
    ['that is missing', '/assets/none.png', 'does not exist'],
    ['above the root', '/assets/../../outside.png', 'escapes the static'],
    ['symlinked out', '/assets/link.png', 'through a symlink'],
    ['of another type', '/assets/a.svg', 'unsupported type'],
    ['misnamed', '/assets/gif.png', 'invalid type or dimensions'],
    ['among the generated cards', '/assets/social/a.png', 'never published'],
  ]

  beforeEach(() => {
    write('outside.png', png())
    symlinkSync(inRoot('outside.png'), inRoot('static/assets/link.png'))
    write('static/assets/a.png', png())
    write('static/assets/social/a.png', png())
    write('static/assets/a.svg', '<svg/>')
    write('static/assets/gif.png', animatedGif())
    write('static/assets/moving.gif', animatedGif())
    write('static/assets/fake.mp4', 'not a video')
    write(
      'static/assets/a.mp4',
      Buffer.from('00000018667479706d703432000000006d70343269736f6d', 'hex'),
    )
  })

  test.each(BANNER_OR_OG_IMAGE)(
    'refuses a path %s in either field, naming the post and field',
    (_, path, problem) => {
      ;['banner', 'ogImage'].forEach(field => {
        writePost('swing', { [field]: path })
        expect(generate).toThrow(new RegExp(`swing: ${field} .*${problem}`))
      })
    },
  )

  test.each([
    ['a video', '/assets/a.mp4', 'cannot be an mp4'],
    ['a remote video', 'https://example.com/a.MP4?x', 'cannot reference'],
    ['an animation', '/assets/moving.gif', 'has 2 frames'],
  ])('refuses %s as ogImage only', (_, path, problem) => {
    writePost('swing', { ogImage: path })
    expect(generate).toThrow(problem)

    writePost('swing', { banner: path })
    expect(generate().has('/assets/social/thought/swing.png')).toBe(true)
  })

  test('refuses a banner that is only named mp4', () => {
    writePost('swing', { banner: '/assets/fake.mp4' })

    expect(generate).toThrow('named mp4 but has type text/plain')
  })

  test.each([
    ['banner', 'unreadable'],
    ['ogImage', 'unreadable'],
  ])('names the post and the %s when the image is %s', (field, _) => {
    const whole = png()
    write('static/assets/cut.png', whole.subarray(0, whole.length - 20))
    writePost('swing', { [field]: '/assets/cut.png' })

    const failure = caught(generate)

    expect(failure).toBeInstanceOf(SocialCardError)
    expect(failure).toMatchObject({
      name: 'SocialCardError',
      slug: 'swing',
      field,
    })
    expect(failure?.message).toContain('swing: ')
    expect(failure?.cause).toBeInstanceOf(Error)
  })

  test('covers drafts', () => {
    writePost('unfinished', { status: 'draft', banner: '/assets/none.png' })

    expect(generate).toThrow('does not exist')
  })
})

describe('card rendering', () => {
  test.each([
    ['a control character', 'Swing\u0001 back', 'U+0001'],
    ['a lone surrogate', 'Swing\ud800 back', 'U+D800'],
  ])('names the post and the title when the title has %s', (_, title, code) => {
    writePost('swing', { title })

    const failure = caught(generate)

    expect(failure).toBeInstanceOf(SocialCardError)
    expect(failure).toMatchObject({ slug: 'swing', field: 'title' })
    expect(failure?.message).toContain(`swing: title contains ${code}`)
  })

  test('names the post and the banner, with the cause, when the banner cannot be drawn', () => {
    write('static/assets/ok.png', png())
    writePost('swing', { banner: '/assets/ok.png' })
    const asset = resolveSocialAsset(
      inRoot('static'),
      'swing',
      'banner',
      '/assets/ok.png',
    )
    if (asset?.kind !== 'image') {
      throw new Error('expected a local image')
    }
    rmSync(asset.file)

    const failure = caught(() =>
      renderCard('{{TITLE_LINES}}{{COVER}}', 'swing', 'Swing', asset),
    )

    expect(failure).toBeInstanceOf(SocialCardError)
    expect(failure).toMatchObject({ slug: 'swing', field: 'banner' })
    expect(failure?.cause).toBeInstanceOf(Error)
  })

  test('accepts tabs and line breaks in a title, which wrap as spaces', () => {
    writePost('swing', { title: 'Swing\tback\nand forth' })

    expect(generate().has('/assets/social/thought/swing.png')).toBe(true)
  }, 20_000)
})

describe('manifest', () => {
  test('describes each published card and its still ogImage', () => {
    write('static/assets/a.png', png())
    writePost('swing', { title: 'Swing', ogImage: '/assets/a.png' })
    writePost('unfinished', { status: 'draft' })
    const alt = 'Swing — Faah'
    const image = {
      path: '/assets/a.png',
      width: 8,
      height: 8,
      mime: 'image/png',
      alt,
    }
    const card = { width: 1200, height: 630, mime: 'image/png' }

    expect(
      JSON.parse(
        bytesOf(generate(), '/assets/social/manifest.json').toString(),
      ),
    ).toEqual({
      version: 1,
      ...card,
      default: { ...card, path: '/assets/social/default.png', alt: 'Faah' },
      posts: [
        {
          section: 'thought',
          slug: 'swing',
          card: { ...card, path: '/assets/social/thought/swing.png', alt },
          ogImage: image,
        },
      ],
      localImages: [image],
    })
  })

  describe('localImages', () => {
    const localImagesOf = (): ReadonlyArray<{ path: string; alt: string }> => {
      const manifest: {
        localImages: ReadonlyArray<{ path: string; alt: string }>
      } = JSON.parse(
        bytesOf(generate(), '/assets/social/manifest.json').toString(),
      )
      return manifest.localImages
    }

    beforeEach(() => {
      ;['a', 'b', 'c'].forEach(name =>
        write(`static/assets/${name}.png`, png()),
      )
      write('static/assets/moving.gif', animatedGif())
    })

    test('are sorted by path, not by post', () => {
      writePost('one', { banner: '/assets/c.png', ogImage: '/assets/a.png' })
      writePost('two', { banner: '/assets/b.png' })

      expect(localImagesOf().map(({ path }) => path)).toEqual([
        '/assets/a.png',
        '/assets/b.png',
        '/assets/c.png',
      ])
    })

    test('keep the alt text of the first post when posts share an image', () => {
      writePost('first', { title: 'First', banner: '/assets/a.png' })
      writePost('second', {
        title: 'Second',
        banner: '/assets/b.png',
        ogImage: '/assets/a.png',
      })

      expect(localImagesOf()).toEqual([
        expect.objectContaining({ path: '/assets/a.png', alt: 'First — Faah' }),
        expect.objectContaining({
          path: '/assets/b.png',
          alt: 'Second — Faah',
        }),
      ])
    })

    test('leave out an animated banner', () => {
      writePost('moving', { banner: '/assets/moving.gif' })

      expect(localImagesOf()).toEqual([])
    })

    test('include the still images of a draft, which has no card', () => {
      writePost('unfinished', {
        title: 'Unfinished',
        status: 'draft',
        banner: '/assets/a.png',
      })

      expect(localImagesOf()).toEqual([
        expect.objectContaining({
          path: '/assets/a.png',
          alt: 'Unfinished — Faah',
        }),
      ])
    })

    test.each(['http://example.com/a.png', 'HTTP://example.com/a.png'])(
      'leave out the remote asset %s without refusing it',
      address => {
        writePost('remote', { banner: address, ogImage: address })

        expect(localImagesOf()).toEqual([])
      },
    )
  })

  test('lists posts by section and slug', () => {
    writePost('swing-two')
    writePost('swing')
    const manifest: { posts: ReadonlyArray<{ slug: string }> } = JSON.parse(
      bytesOf(generate(), '/assets/social/manifest.json').toString(),
    )

    expect(manifest.posts.map(({ slug }) => slug)).toEqual([
      'swing',
      'swing-two',
    ])
  })
})

describe('client build', () => {
  test('publishes the generated cards and no card left in the static directory', async () => {
    writePost('swing')
    write('static/assets/social/default.png', 'stale')
    write('static/assets/social/thought/unfinished.png', 'stale')
    write('static/favicon.svg', '<svg/>')
    write('main.js', 'console.log(1)')

    await build({
      configFile: false,
      root,
      publicDir: false,
      logLevel: 'silent',
      plugins: [
        staticFiles({ directory: inRoot('static') }),
        socialCards(options()),
      ],
      build: { rollupOptions: { input: inRoot('main.js') } },
    })

    expect(
      readFileSync(inRoot('dist/assets/social/default.png')).subarray(1, 4),
    ).toEqual(Buffer.from('PNG'))
    expect(existsSync(inRoot('dist/assets/social/thought/swing.png'))).toBe(
      true,
    )
    expect(existsSync(inRoot('dist/favicon.svg'))).toBe(true)
    expect(
      existsSync(inRoot('dist/assets/social/thought/unfinished.png')),
    ).toBe(false)
  })
})
