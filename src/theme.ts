import { Schema } from 'effect'

import * as ThemePs from '../ps/output/Site.Theme/index.js'
import { darkClassName, prefersDarkQuery, themeStorageKey } from './config'

export const Theme = Schema.Literals(['light', 'dark'])
export type Theme = typeof Theme.Type

export const decodeTheme = Schema.decodeUnknownOption(Theme)

// Implementasinya ditulis di PureScript (ps/src/Site/Theme.purs).
export const toggleTheme: (theme: Theme) => Theme = ThemePs.toggleTheme

export const toggleLabel: (theme: Theme) => string = ThemePs.toggleLabel

export const antiFlashScript = [
  '(function(){',
  "document.documentElement.classList.add('js');",
  'var systemDark=false;',
  `try{systemDark=window.matchMedia('${prefersDarkQuery}').matches;}catch(_){}`,
  'var stored=null;',
  `try{stored=localStorage.getItem('${themeStorageKey}');}catch(_){}`,
  "var dark=stored==='dark'||(stored!=='light'&&systemDark);",
  `document.documentElement.classList.toggle('${darkClassName}',dark);`,
  '})()',
].join('')
