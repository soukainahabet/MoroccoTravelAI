/** Accounts and authentication (`AuthController`, `UserController` records). */

export type RoleName = 'USER' | 'ADMIN';

/** `UserResponse` record. */
export interface User {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  roles: RoleName[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** `AuthResponse` record (register, login, refresh). */
export interface AuthResponse {
  /** JWT, sent as `Authorization: Bearer <token>`. */
  accessToken: string;
  tokenType: 'Bearer';
  /** Validity of the access token, in seconds. */
  expiresIn: number;
  /** Opaque, single-use token, exchanged for a new pair by `POST /api/auth/refresh`. */
  refreshToken: string;
  user: User;
}

export interface LoginRequest {
  email: string;
  password: string;
}

/** Password: 8 to 72 characters with at least one letter and one digit (`PasswordRules`). */
export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface UpdateProfileRequest {
  firstName: string;
  lastName: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
