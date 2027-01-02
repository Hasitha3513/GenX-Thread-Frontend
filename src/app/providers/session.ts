import { z } from 'zod'
import { workspaceClient } from './api'

const identity = z.object({
  id: z.string(),
  company: z.string(),
  name: z.string(),
  role: z.string(),
  branch: z.string(),
})
const access = z.object({
  workflows: z
    .object({
      day: z.iso.date(),
      agents: z.array(z.object({ id: z.uuid(), name: z.string() })),
      reports: z.array(z.object({ type: z.string(), snapshot: z.boolean() })),
    })
    .optional(),
  company: z.string(),
  branch: z.string(),
  role: z.string(),
  actions: z.array(z.string()),
  readOnly: z.boolean(),
  workspace: z.object({
    linked: z.boolean(),
    subscription: z.boolean(),
    frozen: z.boolean(),
    reports: z.boolean(),
  }),
})
export type Session = Awaited<ReturnType<typeof authenticate>>
export type Client = ReturnType<typeof workspaceClient>
export async function authenticate(
  credentials: { username: string; password: string },
  signal: AbortSignal,
  expire: () => void,
) {
  const login = await workspaceClient()({
    path: 'v1/auth/login',
    method: 'POST',
    body: credentials,
    signal,
    schema: z.object({
      token: z.string().min(1),
      branch: z.string(),
      expiresAt: z.iso.datetime({ offset: true }),
    }),
  })
  const client = workspaceClient({ token: () => login.token, onUnauthorized: expire })
  const logout = () =>
    client({
      path: 'v1/auth/logout',
      method: 'POST',
      signal: new AbortController().signal,
      schema: z.object({ signedOut: z.literal(true) }),
    })
  async function load(branch: string) {
    const { user } = await client({ path: 'v1/me', signal, schema: z.object({ user: identity }) })
    const membership = await client({
      path: 'v1/me/branches',
      signal,
      schema: z.object({
        items: z.array(z.object({ id: z.string(), name: z.string() })),
        current: z.string(),
      }),
    })
    if (
      user.branch !== branch ||
      membership.current !== branch ||
      !membership.items.some((item) => item.id === branch)
    )
      throw Error('Branch changed')
    const policy = await client({ path: 'v1/me/access', branch, signal, schema: access })
    if (policy.company !== user.company || policy.branch !== branch || policy.role !== user.role)
      throw Error('Access changed')
    return {
      user,
      branches: membership.items,
      actions: policy.actions,
      readOnly: policy.readOnly || policy.workspace.frozen,
      workspace: policy.workspace,
      workflows: policy.workflows,
    }
  }
  async function switchBranch(branch: string) {
    const result = await client({
      path: 'v1/me/branch',
      method: 'PUT',
      body: { branch },
      signal,
      schema: z.object({ branch: z.literal(branch) }),
    })
    return load(result.branch)
  }
  try {
    return {
      ...(await load(login.branch)),
      client,
      logout,
      switchBranch,
      expires: Date.parse(login.expiresAt),
    }
  } catch (error) {
    await logout().catch(() => undefined)
    throw error
  }
}
