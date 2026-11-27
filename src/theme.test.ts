import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import { decodeTheme, toggleLabel, toggleTheme } from './theme'

describe('theme', () => {
  test('toggling twice returns to the theme it started from', () => {
    expect(toggleTheme(toggleTheme('light'))).toBe('light')
    expect(toggleTheme('light')).toBe('dark')
  })

  test('names the theme the toggle switches to', () => {
    expect(toggleLabel('light')).toBe('Use dark theme')
    expect(toggleLabel('dark')).toBe('Use light theme')
  })

  test.each(['auto', 'Dark', ''])(
    'does not read the stored value %j as a theme',
    value => {
      expect(Option.isNone(decodeTheme(value))).toBe(true)
    },
  )
})
