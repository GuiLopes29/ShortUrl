import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateMeDto {
  @ApiPropertyOptional({ example: 'Maria Souza' })
  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @Length(2, 120)
  name?: string;

  @ApiPropertyOptional({ example: 'nova-senha-segura', minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  // bcrypt só considera os primeiros 72 bytes da senha.
  @MaxLength(72)
  newPassword?: string;

  @ApiPropertyOptional({
    description: 'Obrigatória quando newPassword é enviada.',
  })
  @ValidateIf((dto: UpdateMeDto) => dto.newPassword !== undefined)
  @IsString()
  currentPassword?: string;
}
