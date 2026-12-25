import { authRequest } from './client';
import { parseHealth, parseUserAnswer, type Health, type User } from './shapes';

export const login = async (email: string, password: string): Promise<User> => {
  const answer = await authRequest('/auth/login', { method: 'POST', body: { email, password } });
  return parseUserAnswer(answer.body);
};

/** The current user, or an ApiError with code UNAUTHENTICATED when there is no valid session. */
export const currentUser = async (): Promise<User> => {
  const answer = await authRequest('/auth/me', { method: 'GET' });
  return parseUserAnswer(answer.body);
};

export const logout = async (): Promise<void> => {
  await authRequest('/auth/logout', { method: 'POST' });
};

/** GET /api/healthz: the cloud and the API version. Public; used by the footer only. */
export const healthz = async (signal?: AbortSignal): Promise<Health> => {
  const response = await fetch('/api/healthz', { cache: 'no-store', signal });
  if (!response.ok) {
    throw new Error(`healthz: HTTP ${response.status}`);
  }
  return parseHealth(await response.json());
};
