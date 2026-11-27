import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { UpdateMeDto } from './dto/update-me.dto';

export const BCRYPT_ROUNDS = 12;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  findById(id: number): Promise<User | null> {
    return this.usersRepository.findOne({ where: { id } });
  }

  /** Única consulta que traz o hash da senha, usada só na autenticação. */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }

  async create(data: {
    name: string;
    email: string;
    password: string;
  }): Promise<User> {
    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const user = this.usersRepository.create({
      name: data.name,
      email: data.email,
      passwordHash,
    });
    const saved = await this.usersRepository.save(user);
    return this.getById(saved.id);
  }

  async getById(id: number): Promise<User> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateMe(userId: number, dto: UpdateMeDto): Promise<User> {
    if (dto.name === undefined && dto.newPassword === undefined) {
      throw new BadRequestException('Nothing to update');
    }

    const changes: Partial<User> = {};
    if (dto.name !== undefined) changes.name = dto.name;

    if (dto.newPassword !== undefined) {
      const current = await this.usersRepository
        .createQueryBuilder('user')
        .addSelect('user.passwordHash')
        .where('user.id = :id', { id: userId })
        .getOne();
      const ok =
        current &&
        dto.currentPassword !== undefined &&
        (await bcrypt.compare(dto.currentPassword, current.passwordHash));
      if (!ok) throw new UnauthorizedException('Current password is invalid');
      changes.passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    }

    await this.usersRepository.update({ id: userId }, changes);
    return this.getById(userId);
  }

  async remove(userId: number): Promise<void> {
    // Os links do usuário são apagados junto (ON DELETE CASCADE).
    await this.usersRepository.delete({ id: userId });
  }
}
