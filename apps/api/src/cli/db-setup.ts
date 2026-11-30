// DATABASE_URL 의 DB 를 준비하는 명령이에요 (본 표가 이미 있으면 퀘스트 응모 기록 표만 확인해요).
//
//   npm run db:setup -w @sdgs-compass/api
//
// Render 에서는 빌드 명령이 DB_AUTO_SETUP=1 일 때만 이 명령을 불러요 (docs/production.md 의 「무료로 배포하기」).
// 표를 만들어야 해서 쓰기 권한이 있는 DB 사용자로 접속해요. Neon 은 직접 연결 주소(-pooler 가 없는 주소)를 써요.
// 접속 주소는 화면에 찍지 않아요 (비밀번호가 들어 있어요).
import { readFileSync } from "node:fs";
import pg from "pg";
import { setupDatabase } from "../dbSetup";

const SCHEMA = new URL("../../../../db/schema.sql", import.meta.url);
const SEED = new URL("../../../../db/seed.sql", import.meta.url);
const QUEST = new URL("../../../../db/quest.sql", import.meta.url);

async function main(): Promise<number> {
  const url = (process.env.DATABASE_URL ?? "").trim();
  if (!/^postgres(ql)?:\/\//.test(url)) {
    console.error("DATABASE_URL 이 없거나 postgres:// 주소가 아니에요");
    return 1;
  }

  const client = new pg.Client({ connectionString: url, application_name: "sdgs-compass-setup", connectionTimeoutMillis: 30_000 });
  try {
    await client.connect();
    const result = await setupDatabase(client, { schema: readFileSync(SCHEMA, "utf8"), seed: readFileSync(SEED, "utf8"), quest: readFileSync(QUEST, "utf8") });
    console.log(
      result === "created"
        ? "DB 를 준비했어요: db/schema.sql · db/seed.sql · db/quest.sql 을 올렸어요"
        : "DB 는 이미 준비돼 있어요: 퀘스트 응모 기록 표(db/quest.sql)만 확인했어요",
    );
    return 0;
  } catch (error) {
    // 오류 문장에는 접속 주소가 들어가지 않아요 (이름과 메시지만)
    console.error(`DB 준비에 실패했어요: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    return 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main().then((code) => {
  process.exitCode = code;
});
