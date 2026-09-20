{-# LANGUAGE ScopedTypeVariables #-}

-- | Native entry point for the social-card generator.
module Main (main) where

import           Control.Exception (Handler (..), IOException, catches)
import           System.Exit (exitFailure)
import           System.IO (hPutStrLn, stderr)
import           Site.Social.Cards (SocialError (..), generate)

main :: IO ()
main = generate `catches`
  [ Handler reportSocial
  , Handler reportIO
  ]
  where
    reportSocial (SocialError message) =
      hPutStrLn stderr ("social cards: " <> message) >> exitFailure
    reportIO (exception :: IOException) =
      hPutStrLn stderr ("social cards: " <> show exception) >> exitFailure
