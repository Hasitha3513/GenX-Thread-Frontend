export type Entry = 'store' | 'login' | 'erp' | 'account'
export type Decision = { type: 'allow' } | { type: 'redirect'; to: string } | { type: 'denied' }
export function decide(
  entry: Entry,
  hash: string,
  signedIn: boolean,
  staff: boolean,
  landing: string,
): Decision {
  if (entry === 'login' && signedIn) return { type: 'redirect', to: staff ? landing : '/account/' }
  if ((entry === 'account' || entry === 'erp') && !signedIn) {
    const next =
      entry === 'erp' && hash === '#subscription'
        ? '?next=subscription'
        : entry === 'erp' && hash === '#settings/access'
          ? '?next=access'
          : entry === 'erp' && hash === '#settings/seasons'
            ? '?next=seasons'
            : ''
    return { type: 'redirect', to: '/login/' + next }
  }
  if (entry === 'erp' && !staff) return { type: 'denied' }
  return { type: 'allow' }
}
