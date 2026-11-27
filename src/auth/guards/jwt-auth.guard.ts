import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/** Exige um JWT válido (assinatura, expiração e usuário existente). */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
