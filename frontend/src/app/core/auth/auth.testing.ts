import { AuthResponse, User } from '../api/auth';

export function user(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'amal@example.ma',
    firstName: 'Amal',
    lastName: 'Bennani',
    roles: ['USER'],
    enabled: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

export function authResponse(access = 'access-1', refresh = 'refresh-1', overrides: Partial<User> = {}): AuthResponse {
  return { accessToken: access, tokenType: 'Bearer', expiresIn: 900, refreshToken: refresh, user: user(overrides) };
}
