module Site.Component
  ( stay
  , run
  , emit
  ) where

import Data.Array as Array
import Site.Ffi.Component (Command, Next)

stay :: forall model message events. model -> Next model message events
stay model = { model, commands: [], events: [] }

run :: forall model message events. Command message -> Next model message events -> Next model message events
run command next = next { commands = Array.snoc next.commands command }

emit :: forall model message events. events -> Next model message events -> Next model message events
emit event next = next { events = Array.snoc next.events event }
