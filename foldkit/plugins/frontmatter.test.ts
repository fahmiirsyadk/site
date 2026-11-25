import { describe, expect, test } from 'vitest'

import { compilePost } from './post.ts'

const POST_PATH = '/content/example-post.md'

const withFrontmatter = (
  lines: ReadonlyArray<string>,
  body = 'Body text.\n',
): string => `---\n${lines.join('\n')}\n---\n\n${body}`

const validLines: ReadonlyArray<string> = [
  'title: Example post',
  'date: "2026-06-22T06:30:00+07:00"',
  'section: lab',
  'status: published',
  'tags: ["systems", "notes"]',
]

describe('compilePost', () => {
  test('decodes a complete frontmatter block into a published post', () => {
    const compiled = compilePost(POST_PATH, withFrontmatter(validLines))

    expect(compiled.status).toBe('published')
    expect(compiled.post.slug).toBe('example-post')
    expect(compiled.post.dateLabel).toBe('Jun 22, 2026')
    expect(compiled.post.tags).toEqual(['systems', 'notes'])
  })

  test('rejects frontmatter that is missing a required field, naming the file', () => {
    const source = withFrontmatter(
      validLines.filter(line => !line.startsWith('title:')),
    )

    expect(() => compilePost(POST_PATH, source)).toThrow(
      `${POST_PATH}: invalid frontmatter`,
    )
  })

  test.each([
    ['section', 'section: thought-leadership'],
    ['status', 'status: scheduled'],
    ['date', 'date: "2026-06-22T06:30:00"'],
    ['slug', 'slug: "Not/Valid"'],
  ])('rejects an invalid %s value, naming the file', (key, line) => {
    const source = withFrontmatter([
      ...validLines.filter(existing => !existing.startsWith(`${key}:`)),
      line,
    ])

    expect(() => compilePost(POST_PATH, source)).toThrow(`${POST_PATH}:`)
  })

  test('rejects a file without a frontmatter block', () => {
    expect(() => compilePost(POST_PATH, 'Just a body, no header.\n')).toThrow(
      `${POST_PATH}: frontmatter must start with ---`,
    )
  })

  test('rejects frontmatter that is not valid YAML, naming the file', () => {
    const source = '---\ntitle: [unclosed\n---\n\nBody.\n'

    expect(() => compilePost(POST_PATH, source)).toThrow(
      `${POST_PATH}: frontmatter is not valid YAML`,
    )
  })
})
