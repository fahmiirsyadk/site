export type CardField = 'title' | 'banner' | 'ogImage' | 'card'

export class SocialCardError extends Error {
  override readonly name = 'SocialCardError'

  constructor(
    readonly slug: string,
    readonly field: CardField,
    readonly problem: string,
    options?: ErrorOptions,
  ) {
    super(`${slug}: ${field} ${problem}`, options)
  }
}
