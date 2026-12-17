import { User } from '@core/models/api';

/** A signed-in user for specs; override roles/permissions per test. */
export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    name: 'Priya Raman',
    email: 'finance@meridian.test',
    phone: null,
    is_active: true,
    email_verified_at: null,
    last_login_at: null,
    roles: ['Finance Manager'],
    permissions: ['dashboard.view', 'transactions.view', 'transactions.create'],
    employee: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}
