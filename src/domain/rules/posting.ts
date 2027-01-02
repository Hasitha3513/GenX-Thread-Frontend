type Posting = {
  status: string
  paid: number
  receipts?: readonly { id: string }[]
}

// A storage event can refresh the workspace while a dialog still holds its opening document.
export function postingChanged(
  action: string,
  opened: Posting,
  current: Posting | undefined,
  openingBalance: number,
  currentBalance: number,
): boolean {
  if (action === 'convert') return false
  if (!current || opened.status !== current.status) return true
  if (action === 'receive') return (opened.receipts?.length ?? 0) !== (current.receipts?.length ?? 0)
  return opened.paid !== current.paid || openingBalance !== currentBalance
}
