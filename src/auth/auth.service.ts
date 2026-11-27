import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { isUniqueViolation } from '../database/postgres-errors';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AuthUser, JwtPayload } from './auth.types';
import { RegisterDto } from './dto/register.dto';
import { TokenResponseDto } from './dto/login.dto';

/**
 * Hash usado quando o e-mail não existe, para o tempo de resposta ser parecido
 * com o de uma senha errada (evita descobrir e-mails cadastrados pelo tempo).
 */
const DUMMY_HASH =
  '$2b$12$.nMEhcSg6n.Lk.CUaYTkW.i/g5vQVyzytV1UXuwu0ttnTqwGdzEs.';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<User> {
    const existing = await this.usersService.findByEmailWithPassword(dto.email);
    if (existing) throw new ConflictException('Email already in use');
    try {
      return await this.usersService.create(dto);
    } catch (error) {
      // Dois cadastros simultâneos com o mesmo e-mail: o índice único decide.
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already in use');
      }
      throw error;
    }
  }

  async validateCredentials(
    email: string,
    password: string,
  ): Promise<AuthUser | null> {
    const normalized = email.trim().toLowerCase();
    const user = await this.usersService.findByEmailWithPassword(normalized);
    const matches = await bcrypt.compare(
      password,
      user?.passwordHash ?? DUMMY_HASH,
    );
    if (!user || !matches) return null;
    return { id: user.id, email: user.email };
  }

  login(user: AuthUser): TokenResponseDto {
    const payload: JwtPayload = { sub: user.id, email: user.email };
    return {
      accessToken: this.jwtService.sign(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.get<string>('JWT_EXPIRES_IN', '1h'),
    };
  }
}
