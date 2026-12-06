import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { SystemRole } from '@bigolabs/shared';
import type { AuthenticatedUser } from './current-user.decorator';

export const ROLES_KEY = 'required_roles';
export const Roles = (...roles: SystemRole[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<SystemRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    if (user.isSuperAdmin) {
      return true;
    }

    const orgId: string | undefined =
      request.params?.organizationId ?? request.body?.organizationId ?? request.query?.organizationId;

    const hasRole = user.memberships.some((m) => {
      const roleMatches = requiredRoles.includes(m.roleCode as SystemRole);
      return orgId ? roleMatches && m.organizationId === orgId : roleMatches;
    });

    if (!hasRole) {
      throw new ForbiddenException('Insufficient role permissions for this resource');
    }

    return true;
  }
}
