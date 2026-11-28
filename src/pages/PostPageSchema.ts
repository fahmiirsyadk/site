import { Schema } from 'effect'

import { UiSchema } from '@effect/ui'

import { CopyState, PostReveal, PostSummary } from '../post.ts'
import { ProgressCommand, ReadingProgress } from '../reading.ts'
import { AppRoute } from '../route.ts'

// Schema PostPage dipisah dari komponennya supaya view di src/view/post.ts
// dan src/view/reading.ts bisa memakainya tanpa import melingkar.

export const PostPageProps = Schema.Struct({
  summary: PostSummary,
  // Dibaca hanya di init: true saat halaman dibuka lewat navigasi di client,
  // sehingga slice body muncul bertahap.
  initialReveal: Schema.Boolean,
})
export type PostPageProps = typeof PostPageProps.Type

export const PostLoad = Schema.Literals(['Loading', 'Loaded', 'Failed'])
export type PostLoad = typeof PostLoad.Type

export const PostPageModel = Schema.Struct({
  load: PostLoad,
  reveal: PostReveal,
  reading: ReadingProgress,
  copy: CopyState,
})
export type PostPageModel = typeof PostPageModel.Type

export const PostPageMessage = UiSchema.TaggedEnum({
  SucceededLoadPost: {},
  FailedLoadPost: {},
  CompletedReadFragment: { fragment: Schema.NullOr(Schema.String) },
  ElapsedPostSliceInterval: {},
  UpdatedReadingProgress: { progress: ReadingProgress },
  PressedReadingProgressKey: { command: ProgressCommand },
  ClickedReadingTick: { percent: Schema.Int },
  ClickedCopyLink: {},
  SucceededCopyLink: { revision: Schema.Int },
  FailedCopyLink: { revision: Schema.Int },
  CompletedWaitBeforeCopyReset: { revision: Schema.Int },
  ClickedInternalLink: { route: AppRoute },
})
export type PostPageMessage = typeof PostPageMessage.Type

export const PostPageEvents = UiSchema.TaggedEnum({
  RequestedNavigation: { route: AppRoute },
})
export type PostPageEvents = typeof PostPageEvents.Type
