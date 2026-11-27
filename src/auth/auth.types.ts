/** Conteúdo do JWT. */
export interface JwtPayload {
  sub: number;
  email: string;
}

/** Usuário autenticado anexado em request.user pelos guards. */
export interface AuthUser {
  id: number;
  email: string;
}
