module Site.DitherArticle
  ( Entry
  , Observer
  , SubtreeObserver
  , ditheredImageSelector
  , contentScrollSelector
  , sameElement
  , queryAllWithin
  , newVisibilityObserver
  , newReachObserver
  , newSubtreeObserver
  , setTimer
  , clearTimer
  , attachDitheredImages
  ) where

import Prelude

import Data.Array (filter, find, null, snoc)
import Data.Foldable (any, for_, traverse_)
import Data.Maybe (Maybe(..), isJust, isNothing)
import Data.Nullable (Nullable, toNullable)
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref (Ref)
import Effect.Ref as Ref
import EffectTS (Eff, optional, runSync)
import EffectTS.Scope (Closeable, Scoped, acquireRelease, addFinalizer, closeScope, forkScope, provideScope)
import Site.Dom (Element, querySelector)
import Site.DitherRoot (DitheredRoot, Renderer, acquireDitherRenderer, acquireDitheredRoot)

type Entry = { target :: Element, isIntersecting :: Boolean }

type Observer = { observe :: Element -> Effect Unit, unobserve :: Element -> Effect Unit, disconnect :: Effect Unit }

type SubtreeObserver = { observe :: Element -> Effect Unit, disconnect :: Effect Unit }

type Mounted = { element :: Element, root :: DitheredRoot, scope :: Closeable }

type ArticleState =
  { observed :: Array Element
  , waiting :: Array Element
  , mounted :: Array Mounted
  , timer :: Maybe Number
  , renderer :: Maybe (Maybe Renderer)
  }

type Ctx =
  { article :: Element
  , articleScope :: Closeable
  , state :: Ref ArticleState
  , visibility :: Observer
  , reach :: Observer
  }

foreign import ditheredImageSelector :: String

foreign import contentScrollSelector :: String

foreign import sameElement :: Element -> Element -> Boolean

foreign import queryAllWithin :: String -> Element -> Effect (Array Element)

foreign import newVisibilityObserver :: (Array Entry -> Effect Unit) -> Effect Observer

foreign import newReachObserver :: Nullable Element -> String -> (Array Entry -> Effect Unit) -> Effect Observer

foreign import newSubtreeObserver :: Effect Unit -> Effect SubtreeObserver

foreign import setTimer :: Number -> Effect Unit -> Effect Number

foreign import clearTimer :: Number -> Effect Unit

reachMargin :: String
reachMargin = "100% 0px"

mountSpacingMilliseconds :: Number
mountSpacingMilliseconds = 180.0

initialState :: ArticleState
initialState = { observed: [], waiting: [], mounted: [], timer: Nothing, renderer: Nothing }

includes :: Element -> Array Element -> Boolean
includes element = any (sameElement element)

without :: Element -> Array Element -> Array Element
without element = filter (\other -> not (sameElement element other))

addWaiting :: Element -> Array Element -> Array Element
addWaiting element waiting = if includes element waiting then waiting else snoc waiting element

findMounted :: Element -> Array Mounted -> Maybe Mounted
findMounted element = find (\mounted -> sameElement element mounted.element)

withoutMounted :: Element -> Array Mounted -> Array Mounted
withoutMounted element = filter (\mounted -> not (sameElement element mounted.element))

withContext :: Ref (Maybe Ctx) -> (Ctx -> Effect Unit) -> Effect Unit
withContext ref run = Ref.read ref >>= traverse_ run

childScope :: Closeable -> Effect Closeable
childScope parent = runSync (provideScope parent forkScope)

acquireRenderer :: Closeable -> Effect (Maybe Renderer)
acquireRenderer parent = do
  scope <- childScope parent
  maybeRenderer <- runSync (provideScope scope (optional acquireDitherRenderer))
  when (isNothing maybeRenderer) (closeScope scope)
  pure maybeRenderer

sharedRenderer :: Ctx -> Effect (Maybe Renderer)
sharedRenderer ctx = do
  state <- Ref.read ctx.state
  case state.renderer of
    Just cached -> pure cached
    Nothing -> do
      acquired <- acquireRenderer ctx.articleScope
      Ref.modify_ (\current -> current { renderer = Just acquired }) ctx.state
      pure acquired

mountRoot :: Ctx -> Element -> Effect Unit
mountRoot ctx element = do
  maybeRenderer <- sharedRenderer ctx
  scope <- childScope ctx.articleScope
  root <- runSync (provideScope scope (acquireDitheredRoot element maybeRenderer))
  Ref.modify_ (\current -> current { mounted = snoc current.mounted { element, root, scope } }) ctx.state
  ctx.visibility.observe element

forget :: Ctx -> Element -> Effect Unit
forget ctx element = do
  Ref.modify_ (\current -> current { observed = without element current.observed, waiting = without element current.waiting }) ctx.state
  ctx.reach.unobserve element
  ctx.visibility.unobserve element
  state <- Ref.read ctx.state
  for_ (findMounted element state.mounted) \mounted -> do
    Ref.modify_ (\current -> current { mounted = withoutMounted element current.mounted }) ctx.state
    closeScope mounted.scope

scheduleMountPass :: Ctx -> Effect Unit
scheduleMountPass ctx = do
  state <- Ref.read ctx.state
  when (isNothing state.timer && not (null state.waiting)) do
    handle <- setTimer mountSpacingMilliseconds (mountNextWaiting ctx)
    Ref.modify_ (\current -> current { timer = Just handle }) ctx.state

mountNextWaiting :: Ctx -> Effect Unit
mountNextWaiting ctx = do
  Ref.modify_ (\current -> current { timer = Nothing }) ctx.state
  state <- Ref.read ctx.state
  for_ (find (\element -> includes element state.waiting) state.observed) \next -> do
    Ref.modify_ (\current -> current { waiting = without next current.waiting }) ctx.state
    ctx.reach.unobserve next
    mountRoot ctx next
  scheduleMountPass ctx

clearPendingTimer :: Ref ArticleState -> Effect Unit
clearPendingTimer state = do
  current <- Ref.read state
  for_ current.timer clearTimer

onVisibility :: Ref ArticleState -> Array Entry -> Effect Unit
onVisibility state entries = for_ entries \entry -> do
  current <- Ref.read state
  for_ (findMounted entry.target current.mounted) \mounted ->
    mounted.root.setVisible entry.isIntersecting

onReach :: Ctx -> Array Entry -> Effect Unit
onReach ctx entries = do
  for_ entries \entry -> do
    state <- Ref.read ctx.state
    let isMounted = isJust (findMounted entry.target state.mounted)
    if entry.isIntersecting && not isMounted then
      Ref.modify_ (\current -> current { waiting = addWaiting entry.target current.waiting }) ctx.state
    else
      Ref.modify_ (\current -> current { waiting = without entry.target current.waiting }) ctx.state
  scheduleMountPass ctx

reconcile :: Ctx -> Effect Unit
reconcile ctx = do
  current <- queryAllWithin ditheredImageSelector ctx.article
  state <- Ref.read ctx.state
  for_ (filter (\element -> not (includes element current)) state.observed) (forget ctx)
  for_ current \element -> do
    latest <- Ref.read ctx.state
    unless (includes element latest.observed) do
      Ref.modify_ (\observedState -> observedState { observed = snoc observedState.observed element }) ctx.state
      ctx.reach.observe element

attachDitheredImages :: Element -> Eff () (Scoped ()) Unit
attachDitheredImages article = do
  articleScope <- forkScope
  state <- liftEffect (Ref.new initialState)
  addFinalizer (liftEffect (clearPendingTimer state))
  ctxRef <- liftEffect (Ref.new Nothing)
  scroller <- liftEffect (querySelector contentScrollSelector)
  visibility <- acquireRelease (liftEffect (newVisibilityObserver (onVisibility state))) (\observer -> liftEffect observer.disconnect)
  reach <- acquireRelease (liftEffect (newReachObserver (toNullable scroller) reachMargin (\entries -> withContext ctxRef (\ctx -> onReach ctx entries)))) (\observer -> liftEffect observer.disconnect)
  mutations <- acquireRelease (liftEffect (newSubtreeObserver (withContext ctxRef reconcile))) (\observer -> liftEffect observer.disconnect)
  let ctx = { article, articleScope, state, visibility, reach }
  liftEffect (Ref.write (Just ctx) ctxRef)
  liftEffect (mutations.observe article)
  liftEffect (reconcile ctx)
