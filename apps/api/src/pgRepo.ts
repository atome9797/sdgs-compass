// PostgreSQL(db/schema.sql)에서 읽어요. 값은 모두 자리표($1 …)로 넘겨요 — SQL 문장에 값을 이어 붙이지 않아요.
import { type ChallengeRow, PUBLIC_CHALLENGE_STATUSES, type TranslationRow, indexTranslations, rowToChallenge } from "./challenges";
import type { ApiRepo } from "./repo";

/** pg 의 Pool · Client 가 모두 맞는 가장 작은 모양 (시험에서는 트랜잭션을 연 Client 를 넘겨요) */
export interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
}

// 공개 조건: 과제가 공개 상태(open · judging · closed)이고, 낸 기업이 승인된 기업일 것.
// 날짜는 일본 시간(JST) 기준으로 잘라요 — 앱의 마감 표시와 같은 날이 되게 (스키마의 jst_date 와 같은 기준).
const SELECT_CHALLENGE = `
SELECT c.id::text                                                         AS id,
       c.company_id::text                                                 AS company_id,
       c.title, c.summary, c.background, c.mission,
       c.source_lang::text                                                AS source_lang,
       c.status::text                                                     AS status,
       c.participation::text                                              AS participation,
       c.impact_points::int                                               AS impact_points,
       c.cover_hue::int                                                   AS cover_hue,
       c.skill_name,
       to_char(c.opens_at  AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD')       AS opens_on,
       to_char(c.closes_at AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD')       AS closes_on,
       COALESCE((SELECT array_agg(s.sdg_id::int ORDER BY s.position)    FROM challenge_sdgs s         WHERE s.challenge_id = c.id), '{}') AS sdg_ids,
       COALESCE((SELECT array_agg(k.skill_code ORDER BY k.skill_code)   FROM challenge_skills k       WHERE k.challenge_id = c.id), '{}') AS skills,
       COALESCE((SELECT array_agg(d.body ORDER BY d.position)           FROM challenge_deliverables d WHERE d.challenge_id = c.id), '{}') AS deliverables,
       COALESCE((SELECT array_agg(r.kind::text ORDER BY r.kind)         FROM challenge_rewards r      WHERE r.challenge_id = c.id), '{}') AS rewards,
       COALESCE((SELECT r.amount_yen FROM challenge_rewards r WHERE r.challenge_id = c.id AND r.kind = 'prize'), 0)::int                  AS prize_yen,
       (SELECT count(*) FROM proposals p WHERE p.challenge_id = c.id)::int AS applicants
  FROM challenges c
  JOIN companies co ON co.id = c.company_id AND co.status = 'approved'
 WHERE c.status = ANY($1::challenge_status[])`;

const LIST_CHALLENGES = `${SELECT_CHALLENGE}
 ORDER BY array_position($1::challenge_status[], c.status), c.closes_at, c.id
 LIMIT $2 OFFSET $3`;

const GET_CHALLENGE = `${SELECT_CHALLENGE}
   AND c.id = $2::uuid`;

const SELECT_TRANSLATIONS = `
SELECT entity_id::text AS entity_id, field, locale::text AS locale, body
  FROM content_translations
 WHERE entity = 'challenge' AND entity_id = ANY($1::uuid[])`;

export function createPgRepo(db: Queryable): ApiRepo {
  const statuses = [...PUBLIC_CHALLENGE_STATUSES];

  async function withTranslations(rows: ChallengeRow[]) {
    if (rows.length === 0) return [];
    const result = await db.query(SELECT_TRANSLATIONS, [rows.map((row) => row.id)]);
    const index = indexTranslations(result.rows as TranslationRow[]);
    return rows.map((row) => rowToChallenge(row, index));
  }

  return {
    async ping() {
      await db.query("SELECT 1");
    },
    async listChallenges({ limit, offset }) {
      // 한 줄 더 읽어서 "더 있는지"를 알아내요 (전체 수를 세는 질의를 따로 하지 않아요)
      const result = await db.query(LIST_CHALLENGES, [statuses, limit + 1, offset]);
      const rows = result.rows as ChallengeRow[];
      return { items: await withTranslations(rows.slice(0, limit)), hasMore: rows.length > limit };
    },
    async getChallenge(id) {
      const result = await db.query(GET_CHALLENGE, [statuses, id]);
      const [challenge] = await withTranslations(result.rows as ChallengeRow[]);
      return challenge ?? null;
    },
  };
}
