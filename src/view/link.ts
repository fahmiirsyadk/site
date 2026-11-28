import { type Html } from '@effect/ui/html'

import { internalLinkKey } from '../config.ts'
import { type AppRoute, routePath } from '../route.ts'

// Klik kiri biasa diambil alih untuk animasi keluar halaman. Klik dengan
// modifier dibiarkan ke browser (tab baru, dsb.). Saat handler mengembalikan
// message, default-nya dibatalkan, dan BrowserRouter melewati klik yang sudah
// dibatalkan, jadi navigasinya jalan lewat update.
const isPlainClick = (click: Html.PointerPayload): boolean =>
  click.button === 0 && !click.shift && !click.ctrl && !click.alt && !click.meta

export const InternalLink = <M>(
  h: Html.H<M>,
  route: AppRoute,
  onFollow: (route: AppRoute) => M,
) =>
  h.a
    .attr('href', routePath(route))
    .attr(`data-${internalLinkKey}`, 'true')
    .on('click', click => (isPlainClick(click) ? onFollow(route) : undefined), {
      preventDefault: true,
    })
