import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @ApiProperty({ example: 'Maria Silva' })
  @IsString()
  @Transform(trim)
  @Length(2, 120)
  name: string;

  @ApiProperty({ example: 'maria@exemplo.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'senha-bem-segura', minLength: 8 })
  @IsString()
  @MinLength(8)
  // bcrypt só considera os primeiros 72 bytes da senha.
  @MaxLength(72)
  password: string;
}
