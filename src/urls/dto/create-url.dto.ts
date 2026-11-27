import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const URL_VALIDATION = {
  // Só http(s): bloqueia javascript:, data:, file: etc. (a versão anterior aceitava qualquer texto).
  protocols: ['http', 'https'],
  require_protocol: true,
  require_tld: true,
};

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateUrlDto {
  @ApiProperty({ example: 'https://www.exemplo.com.br/uma/pagina/bem/longa' })
  @Transform(trim)
  @IsUrl(URL_VALIDATION)
  @MaxLength(2048)
  url: string;

  @ApiPropertyOptional({
    example: 'promo-natal',
    description: '4 a 32 caracteres: letras, números, _ e -',
  })
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{4,32}$/, {
    message: 'alias must have 4-32 characters: letters, numbers, _ or -',
  })
  alias?: string;

  @ApiPropertyOptional({ example: 30, minimum: 1, maximum: 3650 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  expiresInDays?: number;
}
