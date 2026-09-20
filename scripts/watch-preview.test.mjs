import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  classifyPreviewChanges,
  classifyPreviewPath,
  createBuildQueue,
  publishSnapshot,
  runPreviewCycle,
  validatePreviewOutput,
} from './watch-preview.mjs'

const quietLogger = { error() {}, log() {} }

const withTempDirectory = async callback => {
  const root = await mkdtemp(join(tmpdir(), 'site-preview-test-'))
  try {
    return await callback(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

const requiredOutput = [
  'index.html',
  'index.js',
  'styles.css',
  'app.wasm',
  'ghc_wasm_jsffi.js',
  '404.html',
  'sitemap.xml',
  'robots.txt',
  'feed.xml',
]

const writeCompleteOutput = async (outputDir, { css = 'styles.css', stamp = 'default' } = {}) => {
  await mkdir(outputDir, { recursive: true })
  const contents = Object.fromEntries(requiredOutput.map(file => [file, file]))
  contents['index.html'] = `<link rel="stylesheet" href="/styles.css?v=${stamp}">`
  contents['styles.css'] = css
  await Promise.all(Object.entries(contents).map(([file, content]) => writeFile(join(outputDir, file), content)))
}

test('preview input filtering ignores generated outputs but rebuilds social inputs', () => {
  assert.equal(classifyPreviewPath('static/styles.css'), 'ignore')
  assert.equal(classifyPreviewPath('static/assets/social/thought/foo.png'), 'ignore')
  assert.equal(classifyPreviewPath('generated/Site/Social/Generated.hs'), 'ignore')
  assert.equal(classifyPreviewPath('styles/input.css'), 'css')
  assert.equal(classifyPreviewPath('scripts/social/Site/Social/Cards.hs'), 'full')
  assert.equal(classifyPreviewPath('static/assets/banners/new-cover.png'), 'full')
  // Only whole path components may match, so a sibling name is not ignored.
  assert.equal(classifyPreviewPath('scripts/public/index.mjs'), 'full')
  assert.equal(classifyPreviewPath('src/generated-thing.hs'), 'full')
  assert.deepEqual(
    classifyPreviewChanges([
      'styles/input.css',
      'static/styles.css',
    ]),
    { kind: 'css', paths: ['styles/input.css'] },
  )
})

test('build queue serializes work and recovers after a failed process', async () => {
  let active = 0
  let maximumActive = 0
  let calls = 0
  const queue = createBuildQueue({
    debounceMs: 0,
    logger: quietLogger,
    run: async request => {
      active += 1
      maximumActive = Math.max(maximumActive, active)
      calls += 1
      await Promise.resolve()
      active -= 1
      if (calls === 1) throw new Error('compiler failed')
      return { ok: true, kind: request.kind }
    },
  })

  const failed = queue.enqueue(['content/post.md'], { immediate: true })
  const recovered = queue.enqueue(['src/Site/View.hs'], { immediate: true })
  const [failedResult, recoveredResult] = await Promise.all([failed, recovered])

  assert.equal(failedResult.ok, false)
  assert.equal(recoveredResult.ok, true)
  assert.equal(calls, 2)
  assert.equal(maximumActive, 1)
  await queue.close()
})

test('publishing swaps the current link only after the complete snapshot is staged', async () => {
  await withTempDirectory(async root => {
    const previewRoot = join(root, '.preview')
    const stage = join(previewRoot, 'staging', 'build-one')
    const snapshotRoot = join(previewRoot, 'snapshots')
    const currentLink = join(previewRoot, 'current')
    await writeCompleteOutput(stage)

    const published = await publishSnapshot({
      stageDir: stage,
      snapshotRoot,
      currentLink,
    })

    assert.equal(await realpath(currentLink), published.snapshotDir)
    assert.equal(await readFile(join(currentLink, 'app.wasm'), 'utf8'), 'app.wasm')
  })
})

test('CSS changes rebuild and publish a complete snapshot with a fresh HTML stamp', async () => {
  await withTempDirectory(async root => {
    const previewRoot = join(root, '.preview')
    const commands = []
    let buildNumber = 0

    const processDriver = async ({ command, args }) => {
      commands.push({ command, args })
      assert.equal(command, 'make')
      assert.equal(args[0], 'preview')
      const outputDir = args.find(arg => arg.startsWith('OUTPUT_DIR=')).slice('OUTPUT_DIR='.length)
      buildNumber += 1
      await writeCompleteOutput(outputDir, {
        css: `css-${buildNumber}`,
        stamp: `stamp-${buildNumber}`,
      })
      return { code: 0 }
    }

    const full = await runPreviewCycle({
      cwd: root,
      processDriver,
      stagingRoot: join(previewRoot, 'staging'),
      snapshotRoot: join(previewRoot, 'snapshots'),
      currentLink: join(previewRoot, 'current'),
      paths: ['content/post.md'],
      logger: quietLogger,
    })
    const oldSnapshot = full.snapshotDir

    const css = await runPreviewCycle({
      cwd: root,
      processDriver,
      stagingRoot: join(previewRoot, 'staging'),
      snapshotRoot: join(previewRoot, 'snapshots'),
      currentLink: join(previewRoot, 'current'),
      changeKind: 'css',
      paths: ['styles/input.css'],
      logger: quietLogger,
    })

    assert.equal(full.ok, true)
    assert.equal(css.ok, true)
    assert.deepEqual(commands.map(command => command.args[0]), ['preview', 'preview'])
    assert.equal(await readFile(join(css.currentLink, 'styles.css'), 'utf8'), 'css-2')
    assert.match(await readFile(join(css.currentLink, 'index.html'), 'utf8'), /styles\.css\?v=stamp-2/)
    assert.equal(await readFile(join(oldSnapshot, 'styles.css'), 'utf8'), 'css-1')
    assert.match(await readFile(join(oldSnapshot, 'index.html'), 'utf8'), /styles\.css\?v=stamp-1/)
  })
})

test('preview output validation requires the feed', async () => {
  await withTempDirectory(async root => {
    await writeCompleteOutput(root)
    await rm(join(root, 'feed.xml'))
    await assert.rejects(
      validatePreviewOutput({ outputDir: root }),
      /preview output is incomplete: missing .*feed\.xml/,
    )
  })
})

test('a non-zero build is not published', async () => {
  await withTempDirectory(async root => {
    const previewRoot = join(root, '.preview')
    await assert.rejects(
      runPreviewCycle({
        cwd: root,
        processDriver: async () => ({ code: 17 }),
        stagingRoot: join(previewRoot, 'staging'),
        snapshotRoot: join(previewRoot, 'snapshots'),
        currentLink: join(previewRoot, 'current'),
        paths: ['src/Site/View.hs'],
        logger: quietLogger,
      }),
      /make preview failed with exit code 17/,
    )
  })
})

test('a process spawn error is reported without publishing', async () => {
  await withTempDirectory(async root => {
    const previewRoot = join(root, '.preview')
    await assert.rejects(
      runPreviewCycle({
        cwd: root,
        processDriver: async () => {
          throw new Error('ENOENT: make')
        },
        stagingRoot: join(previewRoot, 'staging'),
        snapshotRoot: join(previewRoot, 'snapshots'),
        currentLink: join(previewRoot, 'current'),
        paths: ['src/Site/View.hs'],
        logger: quietLogger,
      }),
      /make preview could not start: ENOENT: make/,
    )
  })
})

test('a signalled build is reported as a failure without publishing', async () => {
  await withTempDirectory(async root => {
    const previewRoot = join(root, '.preview')
    await assert.rejects(
      runPreviewCycle({
        cwd: root,
        processDriver: async () => ({ code: null, signal: 'SIGTERM' }),
        stagingRoot: join(previewRoot, 'staging'),
        snapshotRoot: join(previewRoot, 'snapshots'),
        currentLink: join(previewRoot, 'current'),
        paths: ['src/Site/View.hs'],
        logger: quietLogger,
      }),
      /make preview terminated by signal SIGTERM/,
    )
  })
})
