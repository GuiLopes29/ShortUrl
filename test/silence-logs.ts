import { Logger } from '@nestjs/common';

// Os avisos esperados (falha de Redis, colisão de código) não poluem a saída dos testes.
Logger.overrideLogger(false);
