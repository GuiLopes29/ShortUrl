import { ApiProperty } from '@nestjs/swagger';

/** Só documenta o corpo no Swagger: quem valida é o LocalAuthGuard. */
export class LoginDto {
  @ApiProperty({ example: 'maria@exemplo.com' })
  email: string;

  @ApiProperty({ example: 'senha-bem-segura' })
  password: string;
}

export class TokenResponseDto {
  @ApiProperty()
  accessToken: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType: 'Bearer';

  @ApiProperty({ example: '1h' })
  expiresIn: string;
}
