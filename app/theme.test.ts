import { describe, expect, test } from 'vitest'

import { toggleLabel, toggleTheme } from '#ps/Site.Theme'

describe('theme', () => {
  test('toggling twice returns to the theme it started from', () => {
    expect(toggleTheme(toggleTheme('light'))).toBe('light')
    expect(toggleTheme('light')).toBe('dark')
  })

  test('names the theme the toggle switches to', () => {
    expect(toggleLabel('light')).toBe('Use dark theme')
    expect(toggleLabel('dark')).toBe('Use light theme')
  })
})
