import { ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

function contextWith(headers: Record<string, string>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

describe('OptionalJwtAuthGuard', () => {
  const parentCanActivate = jest
    .spyOn(
      AuthGuard('jwt').prototype as { canActivate: () => unknown },
      'canActivate',
    )
    .mockReturnValue(false);

  afterAll(() => parentCanActivate.mockRestore());

  it('lets anonymous requests through without validating anything', () => {
    const guard = new OptionalJwtAuthGuard();

    expect(guard.canActivate(contextWith({}))).toBe(true);
    expect(parentCanActivate).not.toHaveBeenCalled();
  });

  it('validates the token whenever an Authorization header is sent', () => {
    const guard = new OptionalJwtAuthGuard();

    expect(
      guard.canActivate(contextWith({ authorization: 'Bearer forged' })),
    ).toBe(false);
    expect(parentCanActivate).toHaveBeenCalledTimes(1);
  });
});
