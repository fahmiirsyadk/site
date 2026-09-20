// Production-parity live preview.
//
// One serialized build queue owns the cold start as well as rebuilds, so a
// source edit arriving during the initial build is coalesced instead of
// starting a second make process. Each cycle writes an isolated OUTPUT_DIR and
// publishes a complete snapshot under dist-preview/ by atomically swapping the
// dist-preview/current symlink; http-server keeps serving the previous
// complete snapshot while a cycle is compiling. CSS-only changes go through the
// same complete cycle so generated HTML and stylesheet version stamps stay
// coherent.
import { spawn as defaultSpawn } from 'node:child_process'
import { existsSync, readdirSync, statSync, watch as defaultWatch } from 'node:fs'
import { lstat, mkdir, mkdtemp, readdir, realpath, rename, rm, symlink } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// `dist*` is already ignored by the repository, so preview snapshots do not
// require a separate ignore-file change.
export const DEFAULT_PREVIEW_ROOT = 'dist-preview'
export const DEFAULT_STAGING_ROOT = join(DEFAULT_PREVIEW_ROOT, 'staging')
export const DEFAULT_SNAPSHOT_ROOT = join(DEFAULT_PREVIEW_ROOT, 'snapshots')
export const DEFAULT_CURRENT_LINK = join(DEFAULT_PREVIEW_ROOT, 'current')
export const DEFAULT_DEBOUNCE_MS = 300

export const PORT = '8080'

const defaultFsOps = {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  realpath,
  rename,
  rm,
  symlink,
}

const asPreviewPath = value => String(value).replaceAll('\\', '/').replace(/^\.\/+/, '')

const hasPathPrefix = (value, prefix) =>
  value === prefix || value.startsWith(`${prefix}/`)

export const GENERATED_PREVIEW_OUTPUTS = Object.freeze([
  'static/styles.css',
  'static/assets/social',
  'generated',
  'public',
  DEFAULT_PREVIEW_ROOT,
])

export const PREVIEW_INPUTS = Object.freeze([
  'app',
  'src',
  'content',
  'content-core',
  'content-compiler',
  'prerender',
  'scripts',
  'scripts/content',
  'scripts/hollow',
  'scripts/shaders',
  'scripts/social',
  'shaders',
  'styles',
  'static',
  'static/assets',
  'Makefile',
  'cabal.project',
  'flake.nix',
  'flake.lock',
  'site-miso.cabal',
  'package.json',
  'package-lock.json',
])

export const isIgnoredPreviewPath = value => {
  const path = asPreviewPath(value)
  const filename = path.slice(path.lastIndexOf('/') + 1)
  return (
    filename.endsWith('~') ||
    filename.endsWith('.swp') ||
    filename.startsWith('.#') ||
    path.endsWith('/static/styles.css') ||
    path === 'static/styles.css' ||
    hasPathPrefix(path, 'static/assets/social') ||
    hasPathPrefix(path, 'generated') ||
    hasPathPrefix(path, 'public') ||
    hasPathPrefix(path, DEFAULT_PREVIEW_ROOT)
  )
}

export const classifyPreviewPath = value => {
  const path = asPreviewPath(value)
  if (isIgnoredPreviewPath(path)) return 'ignore'
  if (hasPathPrefix(path, 'styles') && path.endsWith('.css')) return 'css'
  return 'full'
}

export const classifyPreviewChanges = values => {
  const paths = [...new Set(values.map(asPreviewPath))].filter(path => !isIgnoredPreviewPath(path))
  if (paths.length === 0) return { kind: 'ignore', paths: [] }
  return {
    kind: paths.every(path => classifyPreviewPath(path) === 'css') ? 'css' : 'full',
    paths,
  }
}

const resultCode = result => {
  if (typeof result === 'number') return result
  return result?.code ?? null
}

export const createSpawnDriver = ({ spawnImpl = defaultSpawn } = {}) =>
  ({ command, args = [], cwd, env }) =>
    new Promise((resolveProcess, rejectProcess) => {
      let child
      try {
        child = spawnImpl(command, args, {
          cwd,
          env,
          stdio: 'inherit',
        })
      } catch (error) {
        rejectProcess(error)
        return
      }

      let settled = false
      child.once('error', error => {
        if (!settled) {
          settled = true
          rejectProcess(error)
        }
      })
      child.once('close', (code, signal) => {
        if (!settled) {
          settled = true
          resolveProcess({ code, signal })
        }
      })
    })

export const runChecked = async ({ processDriver, command, args = [], cwd, label = command, env }) => {
  let result
  try {
    result = await processDriver({ command, args, cwd, env })
  } catch (error) {
    throw new Error(`${label} could not start: ${error.message}`, { cause: error })
  }

  const code = resultCode(result)
  const signal = result?.signal ?? null
  if (signal) throw new Error(`${label} terminated by signal ${signal}`)
  if (code == null) throw new Error(`${label} exited without a status`)
  if (code !== 0) throw new Error(`${label} failed with exit code ${code}`)
  return result
}

const pathExists = async (fsOps, path) => {
  try {
    await fsOps.lstat(path)
    return true
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false
    throw error
  }
}

export const createStagingDirectory = async ({ fsOps = defaultFsOps, stagingRoot, prefix = `build-${Date.now()}` }) => {
  await fsOps.mkdir(stagingRoot, { recursive: true })
  return fsOps.mkdtemp(join(stagingRoot, `${prefix}-`))
}

export const publishSnapshot = async ({
  fsOps = defaultFsOps,
  stageDir,
  snapshotRoot,
  currentLink,
}) => {
  await fsOps.mkdir(snapshotRoot, { recursive: true })
  const snapshotDir = join(snapshotRoot, basename(stageDir))
  await fsOps.rename(stageDir, snapshotDir)

  const temporaryLink = `${currentLink}.${process.pid}.${Date.now()}.tmp`
  const target = relative(dirname(currentLink), snapshotDir) || basename(snapshotDir)
  await fsOps.rm(temporaryLink, { force: true })
  try {
    await fsOps.symlink(target, temporaryLink, 'dir')
    try {
      // rename replaces an existing symlink atomically, so readers see either
      // the old complete snapshot or the new complete snapshot.
      await fsOps.rename(temporaryLink, currentLink)
    } catch (error) {
      // A stale directory from an interrupted pre-snapshot version is not
      // replaceable by rename. It is safe to remove only this tool-owned link.
      if (error.code !== 'EEXIST' && error.code !== 'ENOTDIR') throw error
      await fsOps.rm(currentLink, { recursive: true, force: true })
      await fsOps.rename(temporaryLink, currentLink)
    }
  } finally {
    await fsOps.rm(temporaryLink, { force: true }).catch(() => {})
  }

  return { snapshotDir, currentLink }
}

export const pruneSnapshots = async ({ fsOps = defaultFsOps, snapshotRoot, currentSnapshotPath, keep = 2 }) => {
  const entries = await fsOps.readdir(snapshotRoot, { withFileTypes: true })
  const snapshots = entries
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
    .reverse()
  const currentName = basename(currentSnapshotPath)
  const keepNames = new Set([
    currentName,
    ...snapshots.filter(name => name !== currentName).slice(0, Math.max(0, keep - 1)),
  ])
  await Promise.all(
    snapshots
      .filter(name => !keepNames.has(name))
      .map(name => fsOps.rm(join(snapshotRoot, name), { recursive: true, force: true })),
  )
}

const requiredPreviewFiles = Object.freeze([
  'index.html',
  'index.js',
  'styles.css',
  'app.wasm',
  'ghc_wasm_jsffi.js',
  '404.html',
  'sitemap.xml',
  'robots.txt',
  'feed.xml',
])

export const validatePreviewOutput = async ({ fsOps = defaultFsOps, outputDir }) => {
  for (const file of requiredPreviewFiles) {
    if (!(await pathExists(fsOps, join(outputDir, file)))) {
      throw new Error(`preview output is incomplete: missing ${join(outputDir, file)}`)
    }
  }
}

export const currentSnapshot = async ({ fsOps = defaultFsOps, currentLink }) => {
  try {
    return await fsOps.realpath(currentLink)
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null
    throw error
  }
}

export const runPreviewCycle = async ({
  cwd = process.cwd(),
  fsOps = defaultFsOps,
  processDriver,
  makeCommand = 'make',
  changeKind,
  paths = [],
  stagingRoot = resolve(cwd, DEFAULT_STAGING_ROOT),
  snapshotRoot = resolve(cwd, DEFAULT_SNAPSHOT_ROOT),
  currentLink = resolve(cwd, DEFAULT_CURRENT_LINK),
  logger = console,
}) => {
  const classified = changeKind ? { kind: changeKind, paths } : classifyPreviewChanges(paths)
  if (classified.kind === 'ignore') return { ok: true, skipped: true, kind: 'ignore', paths: [] }

  const stageDir = await createStagingDirectory({ fsOps, stagingRoot })
  let movedToSnapshot = false

  try {
    // CSS changes use the same complete staged build as every other source
    // change. Copying an old prerendered tree and replacing only styles.css
    // leaves its HTML pointing at a stale stylesheet stamp (and can mix it
    // with output from a source tree that later fails to build).
    await runChecked({
      processDriver,
      command: makeCommand,
      args: ['preview', `OUTPUT_DIR=${stageDir}`],
      cwd,
      label: 'make preview',
    })

    await validatePreviewOutput({ fsOps, outputDir: stageDir })
    const published = await publishSnapshot({
      fsOps,
      stageDir,
      snapshotRoot,
      currentLink,
    })
    movedToSnapshot = true
    await pruneSnapshots({
      fsOps,
      snapshotRoot,
      currentSnapshotPath: published.snapshotDir,
    }).catch(error => logger.error?.(`[preview] could not prune old snapshots: ${error.message}`))
    return {
      ok: true,
      kind: 'full',
      paths: classified.paths,
      ...published,
    }
  } finally {
    if (!movedToSnapshot) {
      await fsOps.rm(stageDir, { recursive: true, force: true }).catch(() => {})
    }
  }
}

export const createBuildQueue = ({
  run,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout,
  onResult = () => {},
  logger = console,
}) => {
  let closed = false
  let running = false
  let timer = null
  let activePromise = Promise.resolve()
  const pendingPaths = new Set()
  const pendingWaiters = []

  const pump = () => {
    if (closed || running || pendingPaths.size === 0) return activePromise

    const batch = [...pendingPaths]
    pendingPaths.clear()
    const waiters = pendingWaiters.splice(0)
    running = true
    activePromise = (async () => {
      let result
      try {
        const classified = classifyPreviewChanges(batch)
        result = classified.kind === 'ignore'
          ? { ok: true, skipped: true, kind: 'ignore', paths: [] }
          : await run({ ...classified })
      } catch (error) {
        result = { ok: false, kind: classifyPreviewChanges(batch).kind, paths: batch, error }
        logger.error?.(`[preview] rebuild failed: ${error.message}`)
      }

      try {
        onResult(result)
      } catch (error) {
        logger.error?.(`[preview] result handler failed: ${error.message}`)
      }
      for (const resolveWaiter of waiters) resolveWaiter(result)
      running = false
      if (pendingPaths.size > 0 && timer == null && !closed) void pump()
      return result
    })()
    return activePromise
  }

  const schedule = () => {
    if (timer != null) clearTimeoutImpl(timer)
    timer = setTimeoutImpl(() => {
      timer = null
      void pump()
    }, debounceMs)
  }

  const enqueue = (values, { immediate = false } = {}) => {
    if (closed) return Promise.resolve({ ok: false, closed: true, paths: [] })
    const paths = Array.isArray(values) ? values : [values]
    for (const path of paths) pendingPaths.add(asPreviewPath(path))

    const result = new Promise(resolveResult => pendingWaiters.push(resolveResult))
    if (immediate) {
      if (timer != null) {
        clearTimeoutImpl(timer)
        timer = null
      }
      void pump()
    } else {
      schedule()
    }
    return result
  }

  const close = async () => {
    closed = true
    if (timer != null) {
      clearTimeoutImpl(timer)
      timer = null
    }
    const closedResult = { ok: false, closed: true, paths: [] }
    for (const resolveResult of pendingWaiters.splice(0)) resolveResult(closedResult)
    while (running) await activePromise
  }

  return {
    enqueue,
    close,
    get busy() {
      return running
    },
  }
}

export const absolutePath = (cwd, value) => (isAbsolute(value) ? value : resolve(cwd, value))

// ---------------------------------------------------------------------------
// File watching and the dev server.
// ---------------------------------------------------------------------------

const defaultWatchFs = {
  existsSync,
  readdirSync,
  statSync,
  watch: defaultWatch,
}

const toRepoPath = (root, path) => relative(root, path).replaceAll(sep, '/') || '.'
const isInside = (candidate, root) => candidate === root || candidate.startsWith(`${root}${sep}`)

const directoryOrNull = (fsModule, path) => {
  try {
    return fsModule.statSync(path).isDirectory() ? path : null
  } catch {
    return null
  }
}

const nearestExistingDirectory = (fsModule, path) => {
  let candidate = path
  while (candidate !== dirname(candidate)) {
    if (directoryOrNull(fsModule, candidate)) return candidate
    candidate = dirname(candidate)
  }
  return directoryOrNull(fsModule, candidate)
}

const directoriesUnder = (fsModule, root) => {
  const result = []
  const visit = directory => {
    result.push(directory)
    let entries
    try {
      entries = fsModule.readdirSync(directory, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.isDirectory()) visit(join(directory, entry.name))
    }
  }
  visit(root)
  return result
}

const chooseWatchRoots = (cwd, paths, fsModule) => {
  const candidates = paths
    .map(path => resolve(cwd, path))
    .sort((left, right) => left.length - right.length)
  const roots = []
  for (const candidate of candidates) {
    if (roots.some(root => isInside(candidate, root))) continue
    // Files, existing directories, and not-yet-created source paths all get a
    // subscription. Missing paths are watched through their nearest existing
    // parent so creating the directory later is noticed.
    roots.push(candidate)
  }
  return roots
}

const watchOneRoot = ({ cwd, root, fsModule, onChange, logger }) => {
  const watchers = new Map()
  const retryTimers = new Set()
  let closed = false

  const report = candidate => {
    const path = toRepoPath(cwd, candidate)
    if (classifyPreviewPath(path) !== 'ignore') onChange(path)
  }

  const refresh = () => {
    if (closed) return
    const targetDirectory = directoryOrNull(fsModule, root)
    const directories = targetDirectory
      ? directoriesUnder(fsModule, targetDirectory)
      : [nearestExistingDirectory(fsModule, dirname(root))].filter(Boolean)
    const wanted = new Set(directories)

    for (const [directory, watcher] of watchers) {
      if (!wanted.has(directory)) {
        watcher.close()
        watchers.delete(directory)
      }
    }

    for (const directory of directories) {
      if (watchers.has(directory)) continue
      let watcher
      try {
        watcher = fsModule.watch(directory, { persistent: true }, (event, filename) => {
          const name = filename == null ? '' : filename.toString()
          const candidate = name ? resolve(directory, name) : root
          if (isInside(candidate, root) || candidate === root) report(candidate)
          if (event === 'rename') refresh()
        })
      } catch (error) {
        logger.error?.(`[preview] cannot watch ${toRepoPath(cwd, directory)}: ${error.message}`)
        if (!closed) {
          const retry = setTimeout(() => {
            retryTimers.delete(retry)
            refresh()
          }, 1000)
          retry.unref?.()
          retryTimers.add(retry)
        }
        continue
      }
      watcher.on?.('error', error => {
        logger.error?.(`[preview] watch error in ${toRepoPath(cwd, directory)}: ${error.message}`)
        watcher.close()
        watchers.delete(directory)
        if (!closed) {
          const retry = setTimeout(() => {
            retryTimers.delete(retry)
            refresh()
          }, 1000)
          retry.unref?.()
          retryTimers.add(retry)
        }
      })
      watchers.set(directory, watcher)
    }
  }

  refresh()

  return {
    close() {
      closed = true
      for (const timer of retryTimers) clearTimeout(timer)
      retryTimers.clear()
      for (const watcher of watchers.values()) watcher.close()
      watchers.clear()
    },
  }
}

export const watchPreviewInputs = ({
  cwd = process.cwd(),
  paths = PREVIEW_INPUTS,
  fsModule = defaultWatchFs,
  onChange,
  logger = console,
}) => {
  const roots = chooseWatchRoots(cwd, paths, fsModule)
  const subscriptions = roots.map(root => watchOneRoot({
    cwd,
    root,
    fsModule,
    onChange,
    logger,
  }))
  return {
    roots,
    close() {
      for (const subscription of subscriptions) subscription.close()
    },
  }
}

export const createPreviewServer = ({
  cwd = process.cwd(),
  root,
  port = PORT,
  spawnImpl = defaultSpawn,
  logger = console,
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout,
}) => {
  let child = null
  let stopping = false
  let retryTimer = null

  const scheduleRetry = () => {
    if (stopping || retryTimer != null) return
    retryTimer = setTimeoutImpl(() => {
      retryTimer = null
      start()
    }, 1000)
    retryTimer.unref?.()
  }

  const start = () => {
    if (stopping || child != null) return child != null
    try {
      child = spawnImpl('http-server', [root, '-p', port, '-c-1'], {
        cwd,
        stdio: 'inherit',
      })
    } catch (error) {
      logger.error?.(`[preview] server could not start: ${error.message}`)
      scheduleRetry()
      return false
    }

    child.once?.('error', error => {
      logger.error?.(`[preview] server error: ${error.message}`)
      child = null
      scheduleRetry()
    })
    child.once?.('exit', (code, signal) => {
      child = null
      if (!stopping) {
        logger.error?.(`[preview] server exited with ${signal ?? `code ${code}`}`)
        scheduleRetry()
      }
    })
    logger.log?.(`[preview] serving http://127.0.0.1:${port} (refresh after each rebuild)`)
    return true
  }

  const stop = async () => {
    stopping = true
    if (retryTimer != null) {
      clearTimeoutImpl(retryTimer)
      retryTimer = null
    }
    const active = child
    if (active == null) return
    await new Promise(resolveStop => {
      const finish = () => resolveStop()
      active.once?.('exit', finish)
      try {
        active.kill('SIGTERM')
      } catch {
        finish()
      }
    })
    child = null
  }

  return { start, stop }
}

export const main = async ({
  cwd = process.cwd(),
  fsModule = defaultWatchFs,
  fsOps,
  processDriver = createSpawnDriver(),
  spawnImpl = defaultSpawn,
  logger = console,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  port = PORT,
} = {}) => {
  const currentLink = absolutePath(cwd, DEFAULT_CURRENT_LINK)
  const previewRoot = dirname(currentLink)
  const server = createPreviewServer({
    cwd,
    root: currentLink,
    port,
    spawnImpl,
    logger,
  })

  const queue = createBuildQueue({
    debounceMs,
    logger,
    run: request => runPreviewCycle({
      cwd,
      fsOps,
      processDriver,
      changeKind: request.kind,
      paths: request.paths,
      stagingRoot: join(previewRoot, 'staging'),
      snapshotRoot: join(previewRoot, 'snapshots'),
      currentLink,
      logger,
    }),
    onResult: result => {
      if (!shuttingDown && result.ok && !result.skipped) server.start()
      if (result.ok && !result.skipped) logger.log?.(`[preview] published ${result.kind} snapshot`)
    },
  })

  const watcher = watchPreviewInputs({
    cwd,
    fsModule,
    logger,
    onChange: path => {
      if (classifyPreviewPath(path) !== 'ignore') void queue.enqueue([path])
    },
  })

  let shuttingDown = false
  let resolveShutdown
  const shutdownComplete = new Promise(resolveShutdownPromise => {
    resolveShutdown = resolveShutdownPromise
  })
  const shutdown = async () => {
    if (shuttingDown) return
    shuttingDown = true
    watcher.close()
    await server.stop()
    await queue.close()
    resolveShutdown?.()
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)

  // A previous successful snapshot is safe to serve while the cold rebuild
  // runs. A fresh checkout has no link yet, so the initial queue item starts
  // the server after its first complete publication.
  if (await currentSnapshot({ fsOps, currentLink })) server.start()
  const initial = await queue.enqueue(['<initial build>'], { immediate: true })
  if (!initial.ok) logger.error?.('[preview] initial build failed; fix the input and save to retry')

  await shutdownComplete
  process.removeListener('SIGINT', shutdown)
  process.removeListener('SIGTERM', shutdown)
}

const isMain = process.argv[1] != null && fileURLToPath(import.meta.url) === resolve(process.argv[1])
if (isMain) {
  try {
    await main()
  } catch (error) {
    console.error(`[preview] fatal error: ${error.message}`)
    process.exitCode = 1
  }
}
