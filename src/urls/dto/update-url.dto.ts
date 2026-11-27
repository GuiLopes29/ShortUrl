import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsUrl, Max, MaxLength, Min } from 'class-validator';
import { URL_VALIDATION } from './create-url.dto';

export class UpdateUrlDto {
  @ApiPropertyOptional({ example: 'https://www.exemplo.com.br/novo-destino' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsUrl(URL_VALIDATION)
  @MaxLength(2048)
  url?: string;

  @ApiPropertyOptional({
    example: 60,
    description: 'Nova validade, contada a partir de agora.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  expiresInDays?: number;
}
