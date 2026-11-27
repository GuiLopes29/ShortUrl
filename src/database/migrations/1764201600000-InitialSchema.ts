import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1764201600000 implements MigrationInterface {
  name = 'InitialSchema1764201600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" SERIAL PRIMARY KEY,
        "name" varchar(120) NOT NULL,
        "email" varchar(255) NOT NULL,
        "password_hash" varchar(255) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_users_email" UNIQUE ("email")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "urls" (
        "id" SERIAL PRIMARY KEY,
        "code" varchar(32) NOT NULL,
        "original_url" text NOT NULL,
        "clicks" integer NOT NULL DEFAULT 0,
        "expires_at" timestamptz NOT NULL,
        "deleted_at" timestamptz NULL,
        "owner_id" integer NULL REFERENCES "users" ("id") ON DELETE CASCADE,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_urls_code" UNIQUE ("code")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_urls_owner_created" ON "urls" ("owner_id", "created_at" DESC)`,
    );

    await queryRunner.query(`
      CREATE TABLE "url_daily_clicks" (
        "url_id" integer NOT NULL REFERENCES "urls" ("id") ON DELETE CASCADE,
        "day" date NOT NULL,
        "count" integer NOT NULL DEFAULT 0,
        PRIMARY KEY ("url_id", "day")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "url_daily_clicks"`);
    await queryRunner.query(`DROP INDEX "idx_urls_owner_created"`);
    await queryRunner.query(`DROP TABLE "urls"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
