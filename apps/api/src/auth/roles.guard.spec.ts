import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SYSTEM_ROLES } from '@bigolabs/shared';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const makeContext = (user: unknown, params = {}) =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user, params }),
      }),
    }) as never;

  it('allows super_admin regardless of org membership', () => {
    const reflector = { getAllAndOverride: () => [SYSTEM_ROLES.ORG_ADMIN] } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(
      guard.canActivate(makeContext({ id: 'u1', isSuperAdmin: true, memberships: [] })),
    ).toBe(true);
  });

  it('denies student accessing trainer endpoint', () => {
    const reflector = { getAllAndOverride: () => [SYSTEM_ROLES.TRAINER] } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(() =>
      guard.canActivate(
        makeContext({
          id: 'u2',
          isSuperAdmin: false,
          memberships: [{ organizationId: 'org1', roleCode: 'student' }],
        }),
      ),
    ).toThrow(ForbiddenException);
  });
});
