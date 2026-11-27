import { Injectable } from '@nestjs/common';
import { randomInt } from 'crypto';

export const CODE_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export const CODE_LENGTH = 7;

/** Códigos aceitos na rota de redirecionamento (gerados ou escolhidos pelo usuário). */
export const CODE_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

/** Aliases que colidiriam com rotas da própria API. */
export const RESERVED_ALIASES = new Set(['api', 'docs', 'docs-json', 'health']);

/**
 * Gera códigos base62 com crypto.randomInt (sem viés de módulo e imprevisível).
 * 62^7 ≈ 3,5 trilhões de combinações; colisões raras são tratadas pelo índice único.
 */
@Injectable()
export class CodeGenerator {
  generate(length = CODE_LENGTH): string {
    let code = '';
    for (let i = 0; i < length; i++) {
      code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    }
    return code;
  }
}
