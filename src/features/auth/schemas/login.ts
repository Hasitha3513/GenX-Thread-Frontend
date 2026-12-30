import { z } from 'zod'
export const credentials = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Enter your username.')
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'Enter your password.'),
})
export type Credentials = z.infer<typeof credentials>
