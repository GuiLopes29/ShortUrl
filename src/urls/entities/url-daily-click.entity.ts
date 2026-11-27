import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Cliques agregados por link e por dia (UTC), alimentados pelo worker da fila. */
@Entity({ name: 'url_daily_clicks' })
export class UrlDailyClick {
  @PrimaryColumn({ name: 'url_id', type: 'int' })
  urlId: number;

  /** Formato YYYY-MM-DD. */
  @PrimaryColumn({ type: 'date' })
  day: string;

  @Column({ type: 'int', default: 0 })
  count: number;
}
