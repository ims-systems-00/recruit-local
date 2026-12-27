import { beforeEach, describe, expect, it, vi } from "vitest";
import { enqueueApplicationRanking } from "../../src/queue/applicationRankingQueue";

const { added, processors, rankApplication } = vi.hoisted(() => ({
  added: [] as { name: string; data: unknown; opts: Record<string, unknown> }[],
  processors: [] as ((job: { data: unknown }) => unknown)[],
  rankApplication: vi.fn(async () => ({ skipped: "mocked" })),
}));

vi.mock("../../src/.config/ioredis", () => ({ redisConnection: { options: {} }, redisOptions: {}, REDIS_KEY_PREFIX: "rl:" }));
vi.mock("bullmq", () => {
  class Queue {
    add(name: string, data: unknown, opts: Record<string, unknown>) {
      added.push({ name, data, opts });
    }
  }
  class Worker {
    constructor(_name: string, processor: (job: { data: unknown }) => unknown) {
      processors.push(processor);
    }
    on() {}
  }
  class QueueEvents {
    on() {}
  }
  return { Queue, Worker, QueueEvents, Job: class {} };
});
vi.mock("../../src/v1/modules/application/ranking/ranking.service", () => ({ rankApplication }));

const APPLICATION_ID = "64c000000000000000000001";
const runJob = (data: unknown) => processors[0]({ data });

describe("application ranking queue", () => {
  beforeEach(() => {
    added.length = 0;
    rankApplication.mockClear();
  });

  it("queues a new application with its rank seeded", async () => {
    await enqueueApplicationRanking(APPLICATION_ID, { charge: true });

    expect(added[0].data).toEqual({ applicationId: APPLICATION_ID, charge: true, seedRank: true });
  });

  it("queues a late assessment without seeding the rank", async () => {
    await enqueueApplicationRanking(APPLICATION_ID, { charge: true, seedRank: false });

    expect(added[0].data).toMatchObject({ seedRank: false });
  });

  it("dedupes by application", async () => {
    await enqueueApplicationRanking(APPLICATION_ID, { charge: true });

    expect(added[0].opts).toMatchObject({ deduplication: { id: `application-ranking:${APPLICATION_ID}` } });
  });

  it("ignores an invalid id", async () => {
    await enqueueApplicationRanking("nope", { charge: true });

    expect(added).toHaveLength(0);
  });

  it("passes seedRank through to ranking", async () => {
    await runJob({ applicationId: APPLICATION_ID, charge: true, seedRank: false });

    expect(rankApplication).toHaveBeenCalledWith(APPLICATION_ID, { seedRank: false, charge: true });
  });

  it("seeds the rank for jobs queued before seedRank existed", async () => {
    await runJob({ applicationId: APPLICATION_ID, charge: true });

    expect(rankApplication).toHaveBeenCalledWith(APPLICATION_ID, { seedRank: true, charge: true });
  });
});
