import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';

/**
 * Autenticação opcional: sem cabeçalho Authorization a requisição segue como anônima;
 * com cabeçalho, o token é validado de verdade e um token inválido dá 401.
 * (A versão anterior só decodificava o JWT sem conferir a assinatura, então qualquer
 * pessoa podia forjar um token e criar links em nome de outro usuário.)
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.headers.authorization) return true;
    return super.canActivate(context);
  }
}
