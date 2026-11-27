import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { DataSource } from 'typeorm';
import { CLICKS_QUEUE, ClickJobData } from './clicks.constants';

/** Dia UTC (YYYY-MM-DD) do clique. */
export function clickDay(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/**
 * Worker da fila de cliques: tira a escrita do caminho do redirecionamento.
 * As duas escritas vão na mesma transação, então uma nova tentativa (attempts: 3)
 * nunca conta o clique pela metade.
 */
@Processor(CLICKS_QUEUE)
export class ClicksProcessor extends WorkerHost {
  constructor(private readonly dataSource: DataSource) {
    super();
  }

  async process(job: Job<ClickJobData>): Promise<void> {
    const { urlId, at } = job.data;
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        'UPDATE "urls" SET "clicks" = "clicks" + 1 WHERE "id" = $1',
        [urlId],
      );
      await manager.query(
        `INSERT INTO "url_daily_clicks" ("url_id", "day", "count") VALUES ($1, $2, 1)
         ON CONFLICT ("url_id", "day") DO UPDATE SET "count" = "url_daily_clicks"."count" + 1`,
        [urlId, clickDay(at)],
      );
    });
  }
}
