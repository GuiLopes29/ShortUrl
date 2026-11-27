export const CLICKS_QUEUE = 'clicks';
export const CLICK_JOB = 'click';

export interface ClickJobData {
  urlId: number;
  /** Momento do clique, em epoch ms. */
  at: number;
}

export const CLICK_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 1000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
};
