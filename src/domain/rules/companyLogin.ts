// The public sample has exactly one published tenant. Never route an unknown
// suffix to the local HMTP workspace, even if a local username happens to match.
export const companyCode = 'HMTP'
export function resolveCompanyLogin(input: string): string | null {
  const value = input.trim().toLowerCase()
  if (value === 'customer') return value
  const split = value.lastIndexOf('.')
  if (split < 1 || value.slice(split + 1) !== companyCode.toLowerCase()) return null
  const user = value.slice(0, split)
  if (
    !/^[a-z][a-z0-9._-]{1,63}$/.test(user) ||
    user.endsWith('.') ||
    user.includes('..') ||
    user === 'customer'
  )
    return null
  return user
}
