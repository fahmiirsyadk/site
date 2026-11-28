import { darkClassName, prefersDarkQuery, themeStorageKey } from './config'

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
