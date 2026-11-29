# ShortUrl

[![CI](https://github.com/GuiLopes29/ShortUrl/actions/workflows/ci.yml/badge.svg)](https://github.com/GuiLopes29/ShortUrl/actions/workflows/ci.yml)

API de encurtamento de URLs em **NestJS 11 + TypeScript**, com **PostgreSQL**, **Redis** e **BullMQ**.

O foco é o que importa num encurtador de verdade:
- um redirecionamento rápido, que não depende do banco a cada clique;
- a contagem de cliques fora do caminho do usuário;
- segurança nas contas e nos links.

## O que ela faz

- Encurta links com ou sem login. Com login, o link é seu e você pode editar, apagar e ver as estatísticas.
- Aceita um alias personalizado (`/promo-natal`) e validade configurável (padrão de 120 dias).
- Redireciona com `302`. Link apagado responde `404`; link vencido responde `410 Gone`.
- Mostra estatísticas de cliques: o total e os últimos 30 dias, dia a dia.
- Documentação interativa (Swagger) em `/docs` e health check em `/api/health`.

## Arquitetura do redirecionamento

```
GET /:code
   │
   ├─► Redis (cache-aside) ── acerto ──► 302 ─┐
   │        │ falta                            │
   │        ▼                                  │
   └─► PostgreSQL ──► grava no cache ──► 302 ─┤
                                               ▼
                          fila "clicks" (BullMQ, sem bloquear a resposta)
                                               ▼
                    worker: total + contagem diária na mesma transação
```

- **Cache-aside no Redis:** o link fica no cache até a própria expiração, no máximo 1 h.
- **Cache negativo:** um código que não existe fica marcado por 60 s, o que protege o banco de varreduras.
- **Falha do Redis não derruba o redirecionamento:** a leitura cai direto no Postgres.
- **Cliques em fila:** o redirecionamento não espera a escrita no banco.
  - O worker tenta de novo até 3 vezes, com backoff exponencial.
  - As duas escritas ficam numa transação, então uma nova tentativa nunca conta o clique pela metade.
- **Invalidação:** editar ou apagar um link limpa o cache na hora.

## Decisões técnicas

| Tema | Decisão |
|---|---|
| Códigos | Base62, 7 caracteres, gerados com `crypto.randomInt` (≈ 3,5 trilhões de combinações). Uma colisão é detectada pelo índice único e o código é gerado de novo (até 5 vezes). |
| Links apagados | Exclusão lógica. O código continua reservado, então um link antigo nunca passa a apontar para outro lugar. |
| Posse | O link de outra pessoa responde `404`, não `403`: a API não confirma que o código existe. |
| Senhas | bcrypt com custo 12. O hash nunca é lido nem serializado fora do login. Um e-mail inexistente também passa pelo bcrypt, para o tempo de resposta não revelar quais e-mails estão cadastrados. |
| Entrada | `ValidationPipe` com `whitelist` e `forbidNonWhitelisted`. URL só `http`/`https`, até 2048 caracteres. Não aceita link para o próprio encurtador. |
| Abuso | Limite por IP: 100/min no geral, 5/min no login, 10/min no cadastro e 20/min na criação de links. |
| Banco | Schema só por migration (`synchronize` desligado). SSL com verificação de certificado quando ligado. |
| Configuração | Variáveis de ambiente validadas com Joi na subida: sem `JWT_SECRET` de pelo menos 32 caracteres, a API não sobe. |
| Cabeçalhos | `helmet` e `Cache-Control: no-store` no redirecionamento, para cada visita ser contada. |

## Endpoints

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/api/auth/register` | público | Cria a conta |
| POST | `/api/auth/login` | público | Devolve o JWT |
| GET / PATCH / DELETE | `/api/users/me` | logado | A própria conta (nome, senha, exclusão) |
| POST | `/api/urls` | público ou logado | Encurta (`url`, `alias?`, `expiresInDays?`) |
| GET | `/api/urls?page=&limit=` | logado | Meus links, paginados |
| GET | `/api/urls/:code/stats` | dono | Total de cliques e os últimos 30 dias |
| PATCH | `/api/urls/:code` | dono | Troca o destino e/ou a validade |
| DELETE | `/api/urls/:code` | dono | Apaga o link |
| GET | `/` | público | Página para encurtar links (HTML estático da pasta `public/`) |
| GET | `/:code` | público | Redireciona |
| GET | `/api/health` | público | Status do Postgres e do Redis |

## Como rodar

**Com Docker (tudo junto):**

```bash
docker compose up --build
# Página: http://localhost:3000 · Swagger: http://localhost:3000/docs
```

**Sem Docker para a API** (precisa de um Postgres e um Redis acessíveis):

```bash
cp .env.example .env   # preencha JWT_SECRET e as URLs
yarn install
yarn migration:run
yarn start:dev
```

## Deploy (Render + Neon, grátis)

**O que roda onde:**

- API (Docker): Render, web service no plano free.
- Redis (cache e fila de cliques): Render Key Value, plano free, só acesso interno.
- Postgres: Neon, plano free.

O `render.yaml` na raiz descreve a API e o Redis. O Postgres é criado à mão no Neon.

**Passo a passo:**

1. No Neon, crie um projeto na região **AWS US East (N. Virginia)**, a mesma do Render, e copie a connection string (`postgresql://...?sslmode=require&channel_binding=require`). Troque `sslmode=require` por `sslmode=verify-full`: o comportamento é o mesmo (o certificado é validado), mas some o aviso que o `pg` escreve no log.
2. No Render, clique em **New > Blueprint** e aponte para este repositório (branch `main`).
3. Quando o Render pedir, preencha:
   - `DATABASE_URL`: a connection string do Neon.
   - `PUBLIC_BASE_URL`: a URL pública da API, ex. `https://shorturl-api.onrender.com`.
4. Aguarde o build. As migrations rodam sozinhas na subida (`DB_MIGRATIONS_RUN=true`). Teste em `/api/health` e em `/docs`.
5. Domínio próprio (opcional): em **Settings > Custom Domains** do serviço, adicione um subdomínio (ex. `s.seudominio.com`) e crie o CNAME que o Render indicar no seu DNS. Depois atualize `PUBLIC_BASE_URL` para o novo endereço.

O `JWT_SECRET` é gerado pelo Blueprint, e o `REDIS_URL` vem do Key Value criado junto.

**Limitações do plano grátis:**

- O serviço dorme após um tempo sem requisições. A primeira chamada depois disso demora para acordar a API.
- O Key Value free não tem persistência. Se reiniciar, o cache e os cliques ainda na fila podem se perder. Tudo bem: o banco é a fonte da verdade.
- Os limites exatos dos planos mudam. Confira nas páginas de preço do Render e do Neon.

## Testes

```bash
yarn test       # unitários: não precisam de banco nem de Redis
yarn test:e2e   # e2e: precisa de Postgres e Redis (DATABASE_URL e REDIS_URL)
yarn lint && yarn typecheck
```

- **Unitários:**
  - serviço de links: colisão de código, cache com acerto, falta e negativo, `410`, posse e estatísticas;
  - cache: TTL e falha do Redis;
  - autenticação: senha errada e proteção de tempo;
  - guards, worker e validação do ambiente;
  - camada HTTP com Express 5, para conferir prefixo, validação e cabeçalhos;
  - montagem do `AppModule` inteiro.
- **E2E:** o fluxo completo contra Postgres e Redis reais, incluindo:
  - token forjado recusado;
  - usuário que não apaga link alheio;
  - cache invalidado ao editar;
  - link vencido respondendo `410`;
  - `429` no login.
- **CI (GitHub Actions):** a cada push roda lint, tipos, unitários com cobertura e build. Num job separado, roda o e2e com Postgres 16 e Redis 7 como serviços.

## O que mudou na versão 3

As versões de 2024 (até a `v2.0.0`) funcionavam, mas tinham falhas que esta revisão corrigiu:

- **Login sem conferir a senha:** o token era emitido para o e-mail e o id enviados no corpo. Agora o `LocalAuthGuard` valida as credenciais.
- **JWT sem verificação na criação de links:** o token só era decodificado, então dava para criar links em nome de outra pessoa. Agora a assinatura é validada.
- **Rotas de usuário abertas:** qualquer pessoa logada listava, editava e apagava qualquer usuário, e a listagem devolvia os hashes de senha. Agora cada um só acessa `/api/users/me`.
- **Links apagados e vencidos continuavam redirecionando.**
- **Sem índice único no código** e sem tratamento de colisão.
- **Todo erro virava `500`.** Agora cada erro tem o status certo (`400`, `401`, `404`, `409`, `410`, `429`).
- **Validação de entrada:** a URL aceitava qualquer texto, inclusive `javascript:`.
- **Migrations:** não havia, com `synchronize` desligado, então não havia como criar o banco.
- **Validade:** qualquer alteração reiniciava a validade de 120 dias.
- **Configuração:** o segredo do JWT era lido antes do `.env` carregar, e o SSL tinha `rejectUnauthorized: false` fixo.

Também entraram:
- NestJS 11 e Express 5;
- cache em Redis e fila de cliques com BullMQ;
- estatísticas diárias;
- limite de requisições;
- health check;
- Docker multi-stage com usuário sem root;
- CI.

## Licença

MIT
