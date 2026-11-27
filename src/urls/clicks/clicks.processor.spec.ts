import { Job } from 'bullmq';
import { DataSource, EntityManager } from 'typeorm';
import { ClickJobData } from './clicks.constants';
import { clickDay, ClicksProcessor } from './clicks.processor';

describe('ClicksProcessor', () => {
  it('increments the total and the daily counter in one transaction', async () => {
    const manager = { query: jest.fn().mockResolvedValue([]) };
    const dataSource = {
      transaction: jest.fn((work: (m: EntityManager) => Promise<void>) =>
        work(manager as unknown as EntityManager),
      ),
    };
    const processor = new ClicksProcessor(dataSource as unknown as DataSource);
    const at = Date.UTC(2026, 10, 27, 23, 59, 0);

    await processor.process({ data: { urlId: 3, at } } as Job<ClickJobData>);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(manager.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('"clicks" + 1'),
      [3],
    );
    expect(manager.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('ON CONFLICT'),
      [3, '2026-11-27'],
    );
  });

  it('groups clicks by UTC day', () => {
    expect(clickDay(Date.UTC(2026, 11, 31, 23, 0, 0))).toBe('2026-12-31');
    expect(clickDay(Date.UTC(2027, 0, 1, 0, 0, 1))).toBe('2027-01-01');
  });
});
