import { z } from 'zod';

/** Limites de tamanho e formato. As regras de negócio ficam no domínio da API. */
const email = z.string().max(254);
const password = z.string().max(128);
const secret = z.string().min(1).max(200);

export const roleSchema = z.enum(['admin', 'supervisor', 'guard']);
export type Role = z.infer<typeof roleSchema>;

export const userSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: roleSchema,
  status: z.enum(['invited', 'active', 'deactivated']),
  createdAt: z.iso.datetime(),
});
export type UserDto = z.infer<typeof userSchema>;

export const registerCompanySchema = z.strictObject({
  cnpj: z.string().max(20),
  companyName: z.string().max(200),
  adminName: z.string().max(120),
  adminEmail: email,
});
export type RegisterCompanyInput = z.infer<typeof registerCompanySchema>;

export const signInSchema = z.strictObject({
  email,
  password,
  /** O web recebe o token de renovação em cookie HttpOnly. O mobile o recebe no corpo. */
  client: z.enum(['web', 'mobile']).default('web'),
});
export type SignInInput = z.input<typeof signInSchema>;

/** Só o mobile envia o token no corpo. O web usa o cookie. */
export const refreshSchema = z.strictObject({ refreshToken: secret.optional() });
export type RefreshInput = z.infer<typeof refreshSchema>;

export const sessionSchema = z.object({
  user: userSchema,
  accessToken: z.string(),
  accessTokenExpiresAt: z.iso.datetime(),
  refreshToken: z.string().optional(),
});
export type SessionDto = z.infer<typeof sessionSchema>;

export const requestPasswordResetSchema = z.strictObject({ email });
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;

export const definePasswordSchema = z.strictObject({ token: secret, password });
export type DefinePasswordInput = z.infer<typeof definePasswordSchema>;

export const changePasswordSchema = z.strictObject({
  currentPassword: password,
  newPassword: password,
  client: z.enum(['web', 'mobile']).default('web'),
});
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

export const inviteUserSchema = z.strictObject({
  name: z.string().max(120),
  email,
  role: roleSchema,
});
export type InviteUserInput = z.infer<typeof inviteUserSchema>;

export const updateUserSchema = z
  .strictObject({ name: z.string().max(120).optional(), role: roleSchema.optional() })
  .refine((v) => v.name !== undefined || v.role !== undefined, 'Informe o que deve mudar.');
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const listUsersSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.uuid().optional(),
});
export type ListUsersQuery = z.input<typeof listUsersSchema>;

export interface UserPageDto {
  users: UserDto[];
  nextCursor: string | null;
}

export interface ErrorDto {
  code: string;
  message: string;
  fields?: { path: string; message: string }[];
}
