import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      // Public routes still identify the viewer when a valid token is present
      // (e.g. FRIENDS/TEAM match visibility) but never reject anonymous access.
      try {
        await (super.canActivate(context) as Promise<boolean>);
      } catch {
        // anonymous
      }
      return true;
    }
    return super.canActivate(context) as Promise<boolean>;
  }
}
