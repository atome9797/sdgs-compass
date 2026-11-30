// 화면 주소 모음과 순수 함수들(경로 만들기·basePath·경로 가드). 브라우저 없이 테스트해요.
// 정적 내보내기(GitHub Pages)를 위해 동적 경로([id])를 쓰지 않아요. 상세 화면은 쿼리(?id=)로 구분하고, 주소는 항상 슬래시로 끝나요.
import type { Role } from "@sdgs-compass/core/domain";
import { isSdgId, type SdgId } from "@sdgs-compass/core/sdg";
import type { ApplicantFilter, DashboardSection } from "@sdgs-compass/core/selectors";

export const ROUTES = {
  root: "/",
  home: "/home",
  search: "/search",
  challenge: "/challenge",
  submit: "/challenge/submit",
  impact: "/impact",
  certificate: "/certificate",
  /** 학생용 신청 요약(#22): 기간을 골라 활동·증명서를 A4 한 장으로 (인쇄·PDF) */
  impactSummary: "/impact/summary",
  /** 「受け取った賞金」(데모): 받은 상금(기업이 직접 지급)과 운영사 특별상의 기록 · 받은 상금의 기업 평가 */
  wallet: "/wallet",
  share: "/share",
  /** 「ひとことクエスト #01」 이벤트 소개 (홈의 바다 배너 · 앱의 단추가 여는 곳): 주최 · 이벤트 · 경품 · 참여 방법 → 「ひとことを書く」 */
  kikakusho: "/kikakusho",
  /** 한마디 → 기획서 (AI · 試験版): Google 로그인 후 운영 서버의 공개 주소(POST /v1/kikakusho)를 불러요 */
  kikakushoWrite: "/kikakusho/write",
  messages: "/messages",
  /** SNS 피드(F-503·F-504): 학생용 목록과 자랑 글 쓰기 */
  feed: "/feed",
  feedNew: "/feed/new",
  settings: "/settings",
  b2b: "/b2b",
  b2bNew: "/b2b/new",
  b2bApplicants: "/b2b/applicants",
  b2bTalent: "/b2b/talent",
  b2bEsg: "/b2b/esg",
  /** 기업용 피드 목록과 홍보 글 쓰기 */
  b2bFeed: "/b2b/feed",
  b2bFeedNew: "/b2b/feed/new",
  b2bSettings: "/b2b/settings",
  /** 기업용 「企画書と根拠レポート」(실데이터 · 접속 코드): 퀘스트로 모인 기획서 목록과 상세(?id=) — AI 가 웹 검색으로 모은 근거 보고서 */
  b2bKikakusho: "/b2b/kikakusho",
  /** 기업의 연구 의뢰: 목록(성과 확인·완료)과 새 의뢰(?proposal= 로 아이디어를 골라 둔 채 열어요) */
  b2bResearch: "/b2b/research",
  b2bResearchNew: "/b2b/research/new",
  /** 기업 네트워크(신뢰 기업끼리의 업무 의뢰): 첫 화면(?tab=find|open|mine &category= &sort= &q=) · 기업 프로필(?id=) · 새 의뢰(?to= 또는 ?mode=open) · 의뢰 상세(?id=) */
  b2bNetwork: "/b2b/network",
  b2bNetworkCompany: "/b2b/network/company",
  b2bNetworkNew: "/b2b/network/new",
  b2bNetworkRequest: "/b2b/network/request",
  /** 연구자(대학원생, 웹 데모의 세 번째 역할): 의뢰 찾기(?field=) · 내 연구 · 의뢰 상세(?id=) · 설정 */
  lab: "/lab",
  labMine: "/lab/mine",
  labRequest: "/lab/request",
  labSettings: "/lab/settings",
  /** 운영자 화면(웹 전용 데모, 설계는 docs/admin.md): 이용 현황 · SNS 지표 · 수지·자금 */
  admin: "/admin",
  adminSns: "/admin/sns",
  adminFinance: "/admin/finance",
} as const;
export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

export type QueryValue = string | number | null | undefined;
export type Query = Readonly<Record<string, QueryValue>>;

/** "/b2b/?x=1#y" → "/b2b", "/" → "/" (쿼리·해시를 떼고 끝 슬래시를 통일해서 비교하기 쉽게) */
export function normalizePath(path: string): string {
  const clean = path.split(/[?#]/)[0] ?? "";
  const withLead = clean.startsWith("/") ? clean : `/${clean}`;
  const trimmed = withLead.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/** NEXT_PUBLIC_BASE_PATH 를 "" 또는 "/sdgs-compass" 모양으로 (앞 슬래시 하나, 뒤 슬래시 없음) */
export function normalizeBasePath(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim().replace(/^\/+|\/+$/g, "");
  return trimmed === "" ? "" : `/${trimmed}`;
}

/** 현재 빌드의 basePath. NEXT_PUBLIC_ 값은 빌드할 때 코드에 박혀요(반드시 이 모양 그대로 읽어야 해요). */
export function currentBasePath(): string {
  return normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);
}

/**
 * SNS 에서 바로 들어오는 이벤트 주소(소개 · 한마디 쓰기). 처음 온 사람도 언어 · 역할 고르기 없이 열려요
 * (Gate: 브라우저 언어 · 학생으로 시작 — 나중에 설정에서 바꿔요). pathname 은 basePath 가 빠진 값이에요.
 */
export function isEventEntryPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "");
  return path === ROUTES.kikakusho || path === ROUTES.kikakushoWrite;
}

/** 경로 앞의 basePath 를 떼요 ("/sdgs-compass/home/" → "/home/"). basePath 로 시작하지 않으면 그대로 */
export function stripBasePath(pathname: string, basePath: string): string {
  const base = normalizeBasePath(basePath);
  if (base === "") return pathname;
  if (pathname === base) return "/";
  return pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
}

/**
 * next/link·router 에 넘기는 앱 안 주소: 슬래시로 끝나고 쿼리가 붙어요 ("/challenge/?id=ch-plastic").
 * basePath 는 Next 가 알아서 붙여 주니 여기서는 붙이지 않아요.
 */
export function buildHref(path: RoutePath, query?: Query): string {
  const base = path === "/" ? "/" : `${path}/`;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === null || value === undefined || value === "") continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length === 0 ? base : `${base}?${parts.join("&")}`;
}

/** Next 가 손대지 않는 "원본 주소"(manifest 아이콘, <img>, 직접 만든 <a>)에는 basePath 를 직접 붙여요 */
export function withBase(path: string, basePath: string = currentBasePath()): string {
  const base = normalizeBasePath(basePath);
  const lead = path.startsWith("/") ? path : `/${path}`;
  return `${base}${lead}`;
}

export const challengeHref = (id: string): string => buildHref(ROUTES.challenge, { id });
export const submitHref = (id: string): string => buildHref(ROUTES.submit, { id });
/** 최종 제출 뒤 수령증 화면 (다시 열어도 같은 화면이 나와요) */
export const receiptHref = (id: string): string => buildHref(ROUTES.submit, { id, receipt: 1 });
export const certificateHref = (id?: string): string => buildHref(ROUTES.certificate, { id });
/** 마이 임팩트. just = 방금 기획서를 낸 과제 id — 수령증의 「マイImpactを見る」로 오면 「応募中の課題」에서 그 과제를 강조해요(#28) */
export const impactHref = (just?: string | null): string => buildHref(ROUTES.impact, { just });
/** 신청 요약 주소 (기간 프리셋: all · year · half — 기본값이면 쿼리를 붙이지 않아요) */
export const impactSummaryHref = (period?: string | null): string => buildHref(ROUTES.impactSummary, { period: period === "all" ? null : period });
/**
 * 응모자·심사 주소. id = 과제 id 또는 "all"(모든 과제, #33), status = 상태 필터 — 둘 다 주소에 남아서 새로고침해도 그대로예요.
 * 상태가 전체(all)면 쿼리를 붙이지 않아요.
 */
export const applicantsHref = (id?: string | null, status?: ApplicantFilter | null): string =>
  buildHref(ROUTES.b2bApplicants, { id, status: status === "all" ? null : status });
/** 대시보드 안의 칸 앵커 (#33: 숫자 카드 「募集中の課題」 → 課題の管理, 「寄付累計」 → お支払いと寄付) */
export const DASHBOARD_ANCHORS: Record<DashboardSection, string> = { challenges: "b2b-challenges", fees: "b2b-fees" };
export function searchHref(opts: { q?: string; sdgIds?: readonly SdgId[] } = {}): string {
  return buildHref(ROUTES.search, { q: opts.q, sdg: opts.sdgIds && opts.sdgIds.length > 0 ? opts.sdgIds.join(",") : undefined });
}
/** 피드 주소 (학생 /feed/, 기업 /b2b/feed/). posted = 방금 올린 글의 id — 피드가 "올렸어요" 안내를 보여 주고 그 글을 강조해요 */
export const feedHref = (role: Role, posted?: string | null): string => buildHref(role === "b2b" ? ROUTES.b2bFeed : ROUTES.feed, { posted });
/** 글쓰기 주소: 학생은 올릴 실적(activity), 기업은 연결할 챌린지(challenge)를 미리 골라 둔 채로 열어요 */
export const postNewHref = (role: Role, presetId?: string | null): string =>
  role === "b2b" ? buildHref(ROUTES.b2bFeedNew, { challenge: presetId }) : buildHref(ROUTES.feedNew, { activity: presetId });
/** 카드뉴스 화면 (실적 하나를 미리 골라 두고 열 수 있어요) */
export const shareHref = (activityId?: string | null): string => buildHref(ROUTES.share, { activity: activityId });

/** 연구 의뢰 주소: 연구자의 의뢰 상세, 의뢰 찾기(분야 필터 — 전체면 쿼리 없음), 기업의 목록(posted = 방금 낸 의뢰를 강조)·새 의뢰(아이디어를 골라 둔 채) */
export const labRequestHref = (id: string): string => buildHref(ROUTES.labRequest, { id });
export const labHref = (field?: string | null): string => buildHref(ROUTES.lab, { field: field === "all" ? null : field });
export const b2bResearchHref = (posted?: string | null): string => buildHref(ROUTES.b2bResearch, { posted });
/** 기업용 「企画書と根拠レポート」: id 가 있으면 그 기획서의 상세 */
export const companyKikakushoHref = (id?: string | null): string => buildHref(ROUTES.b2bKikakusho, { id });
export const researchNewHref = (proposalId?: string | null): string => buildHref(ROUTES.b2bResearchNew, { proposal: proposalId });
export const networkHref = (opts: { tab?: string | null; category?: string | null; sort?: string | null; q?: string | null } = {}): string =>
  buildHref(ROUTES.b2bNetwork, { tab: opts.tab === "find" ? null : opts.tab, category: opts.category, sort: opts.sort === "rating" ? null : opts.sort, q: opts.q ? opts.q : null });
export const networkCompanyHref = (id: string): string => buildHref(ROUTES.b2bNetworkCompany, { id });
export const networkNewHref = (opts: { to?: string | null; mode?: "open" | null } = {}): string => buildHref(ROUTES.b2bNetworkNew, { to: opts.to, mode: opts.mode });
export const workRequestHref = (id: string): string => buildHref(ROUTES.b2bNetworkRequest, { id });

/** "14,12,abc,99,14" → [14, 12] (숫자가 아니거나 1~17 밖이거나 겹치면 버려요) */
export function parseSdgParam(raw: string | null | undefined): SdgId[] {
  const ids: SdgId[] = [];
  for (const part of (raw ?? "").split(",")) {
    const n = Number(part.trim());
    if (isSdgId(n) && !ids.includes(n)) ids.push(n);
  }
  return ids;
}

// ───────── 역할별 영역과 경로 가드 ─────────

export type Area = "b2c" | "b2b" | "lab" | "admin" | "neutral";

/** 역할마다 들어갈 수 있는 영역 (학생 = 학생 화면, 기업 = /b2b/*, 연구자 = /lab/*) */
const AREA_OF_ROLE: Record<Role, Area> = { b2c: "b2c", b2b: "b2b", researcher: "lab" };

const B2C_PATHS: readonly string[] = [ROUTES.home, ROUTES.search, ROUTES.challenge, ROUTES.submit, ROUTES.impact, ROUTES.impactSummary, ROUTES.wallet, ROUTES.certificate, ROUTES.share, ROUTES.messages, ROUTES.feed, ROUTES.feedNew, ROUTES.settings];

/** 운영자 화면의 주소들. /admin/* 전체가 아니라 실제로 있는 화면만 — 없는 주소(/admin/nope/)가 게이트를 비껴가지 않게 정확히 같을 때만 운영자 화면이에요 */
export const ADMIN_PATHS: readonly string[] = [ROUTES.admin, ROUTES.adminSns, ROUTES.adminFinance];

/** 운영자 화면인가요? (쿼리·끝 슬래시는 무시, basePath 가 붙어 있어도 돼요) */
export function isAdminPath(pathname: string, basePath = ""): boolean {
  return ADMIN_PATHS.includes(normalizePath(stripBasePath(pathname, basePath)));
}

export function areaOf(path: string): Area {
  const p = normalizePath(path);
  if (p === ROUTES.b2b || p.startsWith(`${ROUTES.b2b}/`)) return "b2b";
  if (p === ROUTES.lab || p.startsWith(`${ROUTES.lab}/`)) return "lab";
  if (ADMIN_PATHS.includes(p)) return "admin";
  return B2C_PATHS.includes(p) ? "b2c" : "neutral";
}

export const homeFor = (role: Role): string => buildHref(role === "b2b" ? ROUTES.b2b : role === "researcher" ? ROUTES.lab : ROUTES.home);

/**
 * 지금 주소(usePathname 값)와 역할로 "옮겨야 할 주소"를 정해요. 옮길 필요가 없으면 null.
 * b2c ⇒ 학생 화면만, b2b ⇒ /b2b/* 만, researcher ⇒ /lab/* 만. 루트(/)는 역할의 홈으로. 역할을 아직 안 골랐으면 게이트가 화면을 가리므로 그대로 둬요.
 * 운영자 화면(/admin/*)은 어느 역할이든 그대로 열려요 — 운영자는 학생도 기업도 아니라서 옮기지 않아요.
 * pathname 은 basePath 가 빠진 값(Next 의 usePathname)이어도, 붙은 값이어도 돼요.
 */
export function guardRedirect(pathname: string, role: Role | null, basePath = ""): string | null {
  if (role === null) return null;
  const path = normalizePath(stripBasePath(pathname, basePath));
  if (path === "/") return homeFor(role);
  const area = areaOf(path);
  if ((area === "b2c" || area === "b2b" || area === "lab") && area !== AREA_OF_ROLE[role]) return homeFor(role);
  return null;
}
