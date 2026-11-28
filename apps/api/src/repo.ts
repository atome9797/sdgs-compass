// 서버가 데이터를 읽는 창구. 운영에서는 PostgreSQL(pgRepo.ts), 시험에서는 메모리(아래 createMemoryRepo)를 써요.
import type { Challenge } from "@sdgs-compass/core/domain";

export interface ListOptions {
  readonly limit: number;
  readonly offset: number;
}

export interface ChallengePage {
  readonly items: Challenge[];
  /** 이 뒤에 더 있는지 */
  readonly hasMore: boolean;
}

export interface ApiRepo {
  /** DB 에 닿는지 확인해요. 닿지 않으면 던져요 */
  ping(): Promise<void>;
  /** 공개된 과제(모집 중 → 심사 중 → 종료 순, 같은 상태 안에서는 마감이 가까운 순) */
  listChallenges(options: ListOptions): Promise<ChallengePage>;
  /** 공개된 과제 하나. 없거나 공개되지 않았으면 null */
  getChallenge(id: string): Promise<Challenge | null>;
}

const STATUS_ORDER: Readonly<Record<Challenge["status"], number>> = { open: 0, judging: 1, closed: 2 };

/** 시험용: 이미 공개된 과제 목록을 메모리에 두고 pgRepo 와 같은 순서로 돌려줘요 */
export function createMemoryRepo(challenges: readonly Challenge[], options: { healthy?: boolean } = {}): ApiRepo {
  const sorted = [...challenges].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.closesOn.localeCompare(b.closesOn) || a.id.localeCompare(b.id));
  return {
    async ping() {
      if (options.healthy === false) throw new Error("memory repo is marked unhealthy");
    },
    async listChallenges({ limit, offset }) {
      return { items: sorted.slice(offset, offset + limit), hasMore: sorted.length > offset + limit };
    },
    async getChallenge(id) {
      return sorted.find((challenge) => challenge.id === id) ?? null;
    },
  };
}
