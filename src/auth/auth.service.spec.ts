import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { QueryFailedError } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

jest.mock('bcrypt', () => ({ compare: jest.fn() }));
const compare = bcrypt.compare as jest.Mock;

function user(overrides: Partial<User> = {}): User {
  return Object.assign(new User(), {
    id: 1,
    name: 'Maria',
    email: 'maria@exemplo.com',
    passwordHash: '$2b$12$hash',
    ...overrides,
  });
}

describe('AuthService', () => {
  let users: jest.Mocked<
    Pick<UsersService, 'findByEmailWithPassword' | 'create'>
  >;
  let jwt: jest.Mocked<Pick<JwtService, 'sign'>>;
  let service: AuthService;

  beforeEach(() => {
    compare.mockReset();
    users = { findByEmailWithPassword: jest.fn(), create: jest.fn() };
    jwt = { sign: jest.fn().mockReturnValue('signed.jwt.token') };
    service = new AuthService(
      users as unknown as UsersService,
      jwt as unknown as JwtService,
      new ConfigService({ JWT_EXPIRES_IN: '15m' }),
    );
  });

  describe('validateCredentials', () => {
    it('accepts the right password', async () => {
      users.findByEmailWithPassword.mockResolvedValue(user());
      compare.mockResolvedValue(true);

      await expect(
        service.validateCredentials(' Maria@Exemplo.com ', 'certa'),
      ).resolves.toEqual({
        id: 1,
        email: 'maria@exemplo.com',
      });
      expect(users.findByEmailWithPassword).toHaveBeenCalledWith(
        'maria@exemplo.com',
      );
    });

    it('rejects a wrong password', async () => {
      users.findByEmailWithPassword.mockResolvedValue(user());
      compare.mockResolvedValue(false);

      await expect(
        service.validateCredentials('maria@exemplo.com', 'errada'),
      ).resolves.toBeNull();
    });

    it('still runs bcrypt for an unknown email (no timing hint)', async () => {
      users.findByEmailWithPassword.mockResolvedValue(null);
      compare.mockResolvedValue(false);

      await expect(
        service.validateCredentials('ninguem@exemplo.com', 'x'),
      ).resolves.toBeNull();
      expect(compare).toHaveBeenCalledTimes(1);
    });
  });

  describe('register', () => {
    const dto = {
      name: 'Maria',
      email: 'maria@exemplo.com',
      password: 'senha-segura',
    };

    it('rejects an email already in use', async () => {
      users.findByEmailWithPassword.mockResolvedValue(user());

      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(users.create).not.toHaveBeenCalled();
    });

    it('turns a concurrent duplicate insert into 409', async () => {
      users.findByEmailWithPassword.mockResolvedValue(null);
      users.create.mockRejectedValue(
        new QueryFailedError(
          'INSERT',
          [],
          Object.assign(new Error('dup'), { code: '23505' }),
        ),
      );

      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  it('issues a bearer token with the user id as subject', () => {
    expect(service.login({ id: 1, email: 'maria@exemplo.com' })).toEqual({
      accessToken: 'signed.jwt.token',
      tokenType: 'Bearer',
      expiresIn: '15m',
    });
    expect(jwt.sign).toHaveBeenCalledWith({
      sub: 1,
      email: 'maria@exemplo.com',
    });
  });
});
