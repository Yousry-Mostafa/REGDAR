import type { DefaultJobOptions, WorkerOptions } from 'bullmq';

export const BASE_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 4,
  backoff: {
    type: 'exponential',
    delay: 5000,
  },
  removeOnComplete: { age: 86400, count: 1000 },
  removeOnFail: { age: 604800 },
};

export const BASE_WORKER_OPTIONS: Partial<WorkerOptions> = {
  concurrency: 3,
};
