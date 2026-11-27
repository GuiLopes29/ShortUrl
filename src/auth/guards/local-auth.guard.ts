import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/** Confere e-mail e senha antes de emitir o token. */
@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {}
