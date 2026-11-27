import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity({ name: 'urls' })
export class Url {
  @PrimaryGeneratedColumn()
  id: number;

  /** Único inclusive entre links apagados: um código antigo nunca passa a apontar para outro lugar. */
  @Column({ length: 32, unique: true })
  code: string;

  @Column({ name: 'original_url', type: 'text' })
  originalUrl: string;

  @Column({ type: 'int', default: 0 })
  clicks: number;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  /** Exclusão lógica: o TypeORM já ignora estas linhas nas consultas normais. */
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @Column({ name: 'owner_id', type: 'int', nullable: true })
  ownerId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner?: User | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
