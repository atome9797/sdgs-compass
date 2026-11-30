import { describe, expect, it } from "vitest";
import { MESSAGES } from "@sdgs-compass/core/messages";
import { activeTabId, ADMIN_TABS, B2B_TABS, B2C_TABS, LAB_TABS, tabsFor } from "./nav";
import { ALL_CHALLENGES, APPLICANT_FILTERS, KPI_TARGETS, parseApplicantFilter } from "@sdgs-compass/core/selectors";
import {
  ADMIN_PATHS, areaOf, applicantsHref, b2bResearchHref, companyKikakushoHref, networkCompanyHref, networkHref, networkNewHref, workRequestHref, buildHref, certificateHref, challengeHref, DASHBOARD_ANCHORS, feedHref, guardRedirect, homeFor, impactHref, impactSummaryHref, isAdminPath, isEventEntryPath, labHref,
  labRequestHref, normalizeBasePath, normalizePath, parseSdgParam, postNewHref, receiptHref, researchNewHref, ROUTES, searchHref, shareHref, stripBasePath, submitHref, withBase,
} from "./routes";

describe("대시보드 숫자 카드 → 응모자 화면의 필터 (#33)", () => {
  it("모든 과제(all)와 상태 필터가 주소에 남아요 — 전체(all)는 쿼리를 붙이지 않아요", () => {
    expect(applicantsHref(ALL_CHALLENGES, "submitted")).toBe("/b2b/applicants/?id=all&status=submitted");
    expect(applicantsHref(ALL_CHALLENGES, "adopted")).toBe("/b2b/applicants/?id=all&status=adopted");
    expect(applicantsHref(ALL_CHALLENGES, "all")).toBe("/b2b/applicants/?id=all");
    expect(applicantsHref("ch-plastic", "reviewed")).toBe("/b2b/applicants/?id=ch-plastic&status=reviewed");
    expect(applicantsHref(null, null)).toBe("/b2b/applicants/");
    expect(areaOf(applicantsHref(ALL_CHALLENGES, "submitted"))).toBe("b2b");
  });

  it("주소의 status 를 다시 읽으면 같은 필터예요 (새로고침해도 유지)", () => {
    for (const filter of APPLICANT_FILTERS) {
      const href = applicantsHref(ALL_CHALLENGES, filter);
      const status = new URL(`https://example.com${href}`).searchParams.get("status");
      expect(parseApplicantFilter(status)).toBe(filter);
    }
  });

  it("카드가 가는 곳: 응모자 화면(필터) 셋, 대시보드 안의 칸(앵커) 둘", () => {
    const hrefs = Object.values(KPI_TARGETS).map((target) => (target.kind === "applicants" ? applicantsHref(ALL_CHALLENGES, target.filter) : `#${DASHBOARD_ANCHORS[target.section]}`));
    expect(hrefs).toEqual(["#b2b-challenges", "/b2b/applicants/?id=all", "/b2b/applicants/?id=all&status=submitted", "/b2b/applicants/?id=all&status=adopted", "#b2b-fees"]);
  });
});

describe("신청 요약 (#22)", () => {
  it("주소: 기본 기간(전체)은 쿼리 없이, 나머지는 ?period=", () => {
    expect(ROUTES.impactSummary).toBe("/impact/summary");
    expect(impactSummaryHref()).toBe("/impact/summary/");
    expect(impactSummaryHref("all")).toBe("/impact/summary/");
    expect(impactSummaryHref("year")).toBe("/impact/summary/?period=year");
    expect(impactSummaryHref("half")).toBe("/impact/summary/?period=half");
  });

  it("마이 임팩트 주소: 방금 낸 과제(just)가 있으면 쿼리로 붙여요 (#28)", () => {
    expect(impactHref()).toBe("/impact/");
    expect(impactHref(null)).toBe("/impact/");
    expect(impactHref("ch-plastic")).toBe("/impact/?just=ch-plastic");
    expect(areaOf("/impact/")).toBe("b2c");
  });

  it("학생 화면이에요: 기업은 기업 홈으로 돌려보내고, 하단 탭은 Impact 가 켜져요", () => {
    expect(areaOf("/impact/summary/")).toBe("b2c");
    expect(guardRedirect("/impact/summary/", "b2c")).toBeNull();
    expect(guardRedirect("/impact/summary/?period=year", "b2b")).toBe("/b2b/");
    expect(guardRedirect("/sdgs-compass/impact/summary/", "b2b", "/sdgs-compass")).toBe("/b2b/");
    expect(activeTabId(B2C_TABS, "/impact/summary/")).toBe("impact");
    expect(activeTabId(B2C_TABS, "/sdgs-compass/impact/summary/", "/sdgs-compass")).toBe("impact");
  });
});

describe("リワード残高 (#25)", () => {
  it("학생 화면 /wallet/: 기업은 기업 홈으로 돌려보내고, 하단 탭은 Impact 가 켜져요", () => {
    expect(ROUTES.wallet).toBe("/wallet");
    expect(buildHref(ROUTES.wallet)).toBe("/wallet/");
    expect(areaOf("/wallet/")).toBe("b2c");
    expect(guardRedirect("/wallet/", "b2c")).toBeNull();
    expect(guardRedirect("/wallet/", "b2b")).toBe("/b2b/");
    expect(guardRedirect("/sdgs-compass/wallet/", "b2b", "/sdgs-compass")).toBe("/b2b/");
    expect(activeTabId(B2C_TABS, "/wallet/")).toBe("impact");
  });
});

describe("기업용 「企画書と根拠レポート」(실데이터)", () => {
  it("주소는 /b2b/kikakusho/ (상세는 ?id=) 이고, 기업 영역 · 대시보드 탭이에요", () => {
    expect(companyKikakushoHref()).toBe("/b2b/kikakusho/");
    expect(companyKikakushoHref("0a000000-0000-4000-8000-000000000001")).toBe("/b2b/kikakusho/?id=0a000000-0000-4000-8000-000000000001");
    expect(areaOf(companyKikakushoHref("x"))).toBe("b2b");
    expect(guardRedirect("/b2b/kikakusho/", "b2b")).toBeNull();
    expect(guardRedirect("/b2b/kikakusho/", "b2c")).toBe("/home/");
  });
});

describe("연구 의뢰 · 연구자(세 번째 역할) 화면", () => {
  it("주소: 연구자는 /lab/*, 기업의 연구 의뢰는 /b2b/research/* — 상세·필터·게재 표시·아이디어는 쿼리로", () => {
    expect(labHref()).toBe("/lab/");
    expect(labHref("all")).toBe("/lab/");
    expect(labHref("data")).toBe("/lab/?field=data");
    expect(labRequestHref("rr-1")).toBe("/lab/request/?id=rr-1");
    expect(buildHref(ROUTES.labMine)).toBe("/lab/mine/");
    expect(buildHref(ROUTES.labSettings)).toBe("/lab/settings/");
    expect(b2bResearchHref()).toBe("/b2b/research/");
    expect(b2bResearchHref("rr100")).toBe("/b2b/research/?posted=rr100");
    expect(networkHref()).toBe("/b2b/network/");
    expect(networkHref({ tab: "find", sort: "rating", q: "" })).toBe("/b2b/network/");
    expect(networkHref({ tab: "mine" })).toBe("/b2b/network/?tab=mine");
    expect(networkHref({ category: "prototype", sort: "deals", q: "静岡" })).toBe(`/b2b/network/?category=prototype&sort=deals&q=${encodeURIComponent("静岡")}`);
    expect(networkCompanyHref("co-sakura")).toBe("/b2b/network/company/?id=co-sakura");
    expect(networkNewHref({ to: "co-sakura" })).toBe("/b2b/network/new/?to=co-sakura");
    expect(networkNewHref({ mode: "open" })).toBe("/b2b/network/new/?mode=open");
    expect(workRequestHref("wr-2")).toBe("/b2b/network/request/?id=wr-2");
    expect(researchNewHref()).toBe("/b2b/research/new/");
    expect(researchNewHref("pb-1")).toBe("/b2b/research/new/?proposal=pb-1");
  });

  it("영역: /lab/* 는 연구자 영역, /b2b/research/* 는 기업 영역", () => {
    for (const path of ["/lab/", "/lab", "/lab/mine/", "/lab/request/?id=rr-1", "/lab/settings/"]) expect(areaOf(path), path).toBe("lab");
    expect(areaOf("/lab/nope/")).toBe("lab");
    expect(areaOf("/labx/")).toBe("neutral");
    expect(areaOf("/b2b/research/")).toBe("b2b");
    expect(areaOf("/b2b/research/new/")).toBe("b2b");
  });

  it("연구자는 /lab/* 만 — 학생·기업 화면으로 가면 /lab/ 으로, 루트도 /lab/ 으로", () => {
    expect(homeFor("researcher")).toBe("/lab/");
    expect(guardRedirect("/", "researcher")).toBe("/lab/");
    expect(guardRedirect("/lab/", "researcher")).toBeNull();
    expect(guardRedirect("/lab/request/?id=rr-2", "researcher")).toBeNull();
    expect(guardRedirect("/lab/settings/", "researcher")).toBeNull();
    expect(guardRedirect("/home/", "researcher")).toBe("/lab/");
    expect(guardRedirect("/settings/", "researcher")).toBe("/lab/");
    expect(guardRedirect("/b2b/", "researcher")).toBe("/lab/");
    expect(guardRedirect("/b2b/research/", "researcher")).toBe("/lab/");
    expect(guardRedirect("/sdgs-compass/home/", "researcher", "/sdgs-compass")).toBe("/lab/");
    expect(guardRedirect("/admin/", "researcher")).toBeNull();
    expect(guardRedirect("/nope/", "researcher")).toBeNull();
  });

  it("학생·기업은 연구자 화면에 들어가지 않아요", () => {
    expect(guardRedirect("/lab/", "b2c")).toBe("/home/");
    expect(guardRedirect("/lab/request/?id=rr-1", "b2c")).toBe("/home/");
    expect(guardRedirect("/lab/", "b2b")).toBe("/b2b/");
    expect(guardRedirect("/lab/mine/", "b2b")).toBe("/b2b/");
    expect(guardRedirect("/b2b/research/", "b2b")).toBeNull();
    expect(guardRedirect("/b2b/research/new/?proposal=pb-1", "b2b")).toBeNull();
    expect(guardRedirect("/b2b/research/", "b2c")).toBe("/home/");
    expect(guardRedirect("/b2b/network/request/?id=wr-2", "b2b")).toBeNull();
    expect(guardRedirect("/b2b/network/", "researcher")).toBe("/lab/");
  });

  it("연구자 탭: 의뢰 찾기(상세 포함) · 내 연구 · 설정 / 기업 탭의 「研究」는 목록과 새 의뢰에서 켜져요", () => {
    const routes: readonly string[] = Object.values(ROUTES);
    expect(LAB_TABS.map((t) => t.id)).toEqual(["find", "mine", "settings"]);
    for (const tab of LAB_TABS) {
      expect(routes).toContain(tab.path);
      expect(MESSAGES[tab.labelKey]).toBeDefined();
      for (const p of tab.match) expect(areaOf(p), p).toBe("lab");
    }
    expect(tabsFor("researcher")).toBe(LAB_TABS);
    expect(activeTabId(LAB_TABS, "/lab/")).toBe("find");
    expect(activeTabId(LAB_TABS, "/lab/request/")).toBe("find");
    expect(activeTabId(LAB_TABS, "/lab/mine/")).toBe("mine");
    expect(activeTabId(LAB_TABS, "/lab/settings/")).toBe("settings");
    expect(activeTabId(LAB_TABS, "/sdgs-compass/lab/mine/", "/sdgs-compass")).toBe("mine");
    expect(activeTabId(B2B_TABS, "/b2b/research/")).toBe("requests");
    expect(activeTabId(B2B_TABS, "/b2b/research/new/")).toBe("requests");
    // 기업 네트워크도 같은 「依頼」 탭이에요
    for (const path of ["/b2b/network/", "/b2b/network/company/", "/b2b/network/new/", "/b2b/network/request/"]) expect(activeTabId(B2B_TABS, path), path).toBe("requests");
  });
});

describe("buildHref", () => {
  it("항상 슬래시로 끝나는 앱 안 주소를 만들어요", () => {
    expect(buildHref(ROUTES.root)).toBe("/");
    expect(buildHref(ROUTES.home)).toBe("/home/");
    expect(buildHref(ROUTES.b2bTalent)).toBe("/b2b/talent/");
  });

  it("상세 화면은 동적 경로가 아니라 쿼리(?id=)를 써요", () => {
    expect(challengeHref("ch-plastic")).toBe("/challenge/?id=ch-plastic");
    expect(submitHref("ch-plastic")).toBe("/challenge/submit/?id=ch-plastic");
    expect(receiptHref("ch-plastic")).toBe("/challenge/submit/?id=ch-plastic&receipt=1");
    expect(certificateHref("SC-C-0001")).toBe("/certificate/?id=SC-C-0001");
    expect(applicantsHref("ch-bottle")).toBe("/b2b/applicants/?id=ch-bottle");
    for (const href of [challengeHref("a"), submitHref("a"), certificateHref("a"), applicantsHref("a")]) expect(href).not.toContain("[");
  });

  it("비어 있거나 없는 값은 빼고, 글자는 인코딩해요", () => {
    expect(certificateHref()).toBe("/certificate/");
    expect(buildHref(ROUTES.search, { q: "", sdg: undefined, x: null })).toBe("/search/");
    expect(buildHref(ROUTES.search, { q: "海 & 空" })).toBe("/search/?q=%E6%B5%B7%20%26%20%E7%A9%BA");
    expect(buildHref(ROUTES.search, { n: 0 })).toBe("/search/?n=0");
  });

  it("검색 주소에는 SDG 번호 목록이 들어가요", () => {
    expect(searchHref()).toBe("/search/");
    expect(searchHref({ sdgIds: [14] })).toBe("/search/?sdg=14");
    expect(searchHref({ q: "海", sdgIds: [14, 12] })).toBe("/search/?q=%E6%B5%B7&sdg=14%2C12");
  });

  it("피드 주소: 역할마다 다른 경로에, 막 올린 글(posted)과 미리 고른 실적·챌린지는 쿼리로 넘겨요", () => {
    expect(feedHref("b2c")).toBe("/feed/");
    expect(feedHref("b2b")).toBe("/b2b/feed/");
    expect(feedHref("b2c", "po100")).toBe("/feed/?posted=po100");
    expect(feedHref("b2b", "po100")).toBe("/b2b/feed/?posted=po100");
    expect(feedHref("b2c", null)).toBe("/feed/");
    expect(postNewHref("b2c")).toBe("/feed/new/");
    expect(postNewHref("b2b")).toBe("/b2b/feed/new/");
    expect(postNewHref("b2c", "h-5b")).toBe("/feed/new/?activity=h-5b");
    expect(postNewHref("b2b", "ch-bottle")).toBe("/b2b/feed/new/?challenge=ch-bottle");
    expect(postNewHref("b2c", null)).toBe("/feed/new/");
    expect(shareHref()).toBe("/share/");
    expect(shareHref("h-5b")).toBe("/share/?activity=h-5b");
    expect(shareHref(null)).toBe("/share/");
  });
});

describe("parseSdgParam", () => {
  it("1~17 의 정수만 받고, 겹치는 값과 이상한 값은 버려요", () => {
    expect(parseSdgParam("14,12,abc,99,14,0,17,1.5, 3 ")).toEqual([14, 12, 17, 3]);
    expect(parseSdgParam("")).toEqual([]);
    expect(parseSdgParam(null)).toEqual([]);
    expect(parseSdgParam(undefined)).toEqual([]);
  });
});

describe("basePath", () => {
  it("normalizeBasePath: 앞 슬래시 하나, 뒤 슬래시 없음", () => {
    expect(normalizeBasePath("")).toBe("");
    expect(normalizeBasePath(undefined)).toBe("");
    expect(normalizeBasePath(null)).toBe("");
    expect(normalizeBasePath("/")).toBe("");
    expect(normalizeBasePath("sdgs-compass")).toBe("/sdgs-compass");
    expect(normalizeBasePath("/sdgs-compass/")).toBe("/sdgs-compass");
    expect(normalizeBasePath(" //a/b// ")).toBe("/a/b");
  });

  it("withBase: Next 가 손대지 않는 원본 주소에 basePath 를 붙여요", () => {
    expect(withBase("/icons/icon-192.png", "/sdgs-compass")).toBe("/sdgs-compass/icons/icon-192.png");
    expect(withBase("icons/icon-192.png", "sdgs-compass/")).toBe("/sdgs-compass/icons/icon-192.png");
    expect(withBase("/icons/icon-192.png", "")).toBe("/icons/icon-192.png");
    expect(withBase("/", "/sdgs-compass")).toBe("/sdgs-compass/");
  });

  it("stripBasePath: 경로 앞의 basePath 만 떼요", () => {
    expect(stripBasePath("/sdgs-compass/home/", "/sdgs-compass")).toBe("/home/");
    expect(stripBasePath("/sdgs-compass", "/sdgs-compass")).toBe("/");
    expect(stripBasePath("/sdgs-compass/", "/sdgs-compass")).toBe("/");
    expect(stripBasePath("/sdgs-compassX/home/", "/sdgs-compass")).toBe("/sdgs-compassX/home/");
    expect(stripBasePath("/home/", "/sdgs-compass")).toBe("/home/");
    expect(stripBasePath("/home/", "")).toBe("/home/");
  });

  it("normalizePath: 쿼리·해시·끝 슬래시를 정리해요", () => {
    expect(normalizePath("/b2b/")).toBe("/b2b");
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("")).toBe("/");
    expect(normalizePath("/home/?x=1#y")).toBe("/home");
    expect(normalizePath("home")).toBe("/home");
  });
});

describe("areaOf / guardRedirect", () => {
  it("경로가 학생 영역인지 기업 영역인지 구분해요", () => {
    expect(areaOf("/home/")).toBe("b2c");
    expect(areaOf("/challenge/submit/")).toBe("b2c");
    expect(areaOf("/settings")).toBe("b2c");
    expect(areaOf("/b2b/")).toBe("b2b");
    expect(areaOf("/b2b/talent/")).toBe("b2b");
    expect(areaOf("/feed/")).toBe("b2c");
    expect(areaOf("/feed/new/")).toBe("b2c");
    expect(areaOf("/b2b/feed/")).toBe("b2b");
    expect(areaOf("/b2b/feed/new/")).toBe("b2b");
    expect(areaOf("/")).toBe("neutral");
    expect(areaOf("/nope/")).toBe("neutral");
    expect(areaOf("/b2bx/")).toBe("neutral");
  });

  it("역할을 아직 안 골랐으면 옮기지 않아요 (게이트가 화면을 가려요)", () => {
    for (const path of ["/", "/home/", "/b2b/", "/nope/"]) expect(guardRedirect(path, null)).toBeNull();
  });

  it("b2c 는 학생 화면만 — 기업 화면으로 가면 홈으로, 루트도 홈으로", () => {
    expect(guardRedirect("/", "b2c")).toBe("/home/");
    expect(guardRedirect("/home/", "b2c")).toBeNull();
    expect(guardRedirect("/challenge/", "b2c")).toBeNull();
    expect(guardRedirect("/b2b/", "b2c")).toBe("/home/");
    expect(guardRedirect("/b2b/talent/", "b2c")).toBe("/home/");
    expect(guardRedirect("/feed/", "b2c")).toBeNull();
    expect(guardRedirect("/feed/new/", "b2c")).toBeNull();
    expect(guardRedirect("/b2b/feed/", "b2c")).toBe("/home/");
    expect(guardRedirect("/b2b/feed/new/", "b2c")).toBe("/home/");
    expect(guardRedirect("/nope/", "b2c")).toBeNull();
  });

  it("b2b 는 /b2b/* 만 — 학생 화면으로 가면 기업 대시보드로", () => {
    expect(guardRedirect("/", "b2b")).toBe("/b2b/");
    expect(guardRedirect("/home/", "b2b")).toBe("/b2b/");
    expect(guardRedirect("/settings/", "b2b")).toBe("/b2b/");
    expect(guardRedirect("/b2b/", "b2b")).toBeNull();
    expect(guardRedirect("/b2b/esg/", "b2b")).toBeNull();
    expect(guardRedirect("/b2b/settings/", "b2b")).toBeNull();
    expect(guardRedirect("/b2b/feed/", "b2b")).toBeNull();
    expect(guardRedirect("/b2b/feed/new/", "b2b")).toBeNull();
    expect(guardRedirect("/feed/", "b2b")).toBe("/b2b/");
    expect(guardRedirect("/feed/new/", "b2b")).toBe("/b2b/");
    expect(homeFor("b2c")).toBe("/home/");
    expect(homeFor("b2b")).toBe("/b2b/");
  });

  it("운영자 화면(/admin/*)은 학생·기업 영역이 아니라 운영자 영역이에요", () => {
    expect(areaOf("/admin/")).toBe("admin");
    expect(areaOf("/admin")).toBe("admin");
    expect(areaOf("/admin/sns/")).toBe("admin");
    expect(areaOf("/admin/finance/")).toBe("admin");
    // 없는 주소는 운영자 화면이 아니에요 (404 가 게이트를 비껴가면 안 돼요)
    expect(areaOf("/admin/nope/")).toBe("neutral");
    expect(areaOf("/adminx/")).toBe("neutral");
    expect(areaOf("/b2b/admin/")).toBe("b2b");
  });

  it("isAdminPath: 정확히 운영자 화면일 때만 (쿼리·끝 슬래시·basePath 는 무시)", () => {
    expect(ADMIN_PATHS).toEqual(["/admin", "/admin/sns", "/admin/finance"]);
    expect(isAdminPath("/admin/")).toBe(true);
    expect(isAdminPath("/admin/sns/")).toBe(true);
    expect(isAdminPath("/admin/finance/")).toBe(true);
    expect(isAdminPath("/admin/sns/?x=1#y")).toBe(true);
    expect(isAdminPath("/sdgs-compass/admin/", "/sdgs-compass")).toBe(true);
    expect(isAdminPath("/sdgs-compass/admin/sns/", "/sdgs-compass")).toBe(true);
    expect(isAdminPath("/admin/nope/")).toBe(false);
    expect(isAdminPath("/admin/sns/extra/")).toBe(false);
    expect(isAdminPath("/admin/finance/extra/")).toBe(false);
    expect(isAdminPath("/administrator/")).toBe(false);
    expect(isAdminPath("/")).toBe(false);
    expect(isAdminPath("/home/")).toBe(false);
    expect(isAdminPath("/b2b/")).toBe(false);
    // basePath 를 알려 주지 않고 붙은 채로 넘기면 운영자 화면으로 보지 않아요 (usePathname 은 이미 뺀 값이에요)
    expect(isAdminPath("/sdgs-compass/admin/")).toBe(false);
  });

  it("운영자 화면은 어느 역할이든 옮기지 않아요 (역할을 아직 안 골랐을 때도)", () => {
    for (const path of ["/admin/", "/admin/sns/", "/admin/finance/"]) {
      expect(guardRedirect(path, "b2c"), `b2c ${path}`).toBeNull();
      expect(guardRedirect(path, "b2b"), `b2b ${path}`).toBeNull();
      expect(guardRedirect(path, null), `null ${path}`).toBeNull();
    }
    expect(guardRedirect("/sdgs-compass/admin/sns/", "b2b", "/sdgs-compass")).toBeNull();
  });

  it("basePath 가 붙은 경로도, 빠진 경로(usePathname)도 같게 다뤄요", () => {
    expect(guardRedirect("/sdgs-compass/", "b2c", "/sdgs-compass")).toBe("/home/");
    expect(guardRedirect("/sdgs-compass/home/", "b2b", "/sdgs-compass")).toBe("/b2b/");
    expect(guardRedirect("/sdgs-compass/b2b/", "b2b", "/sdgs-compass")).toBeNull();
    expect(guardRedirect("/home/", "b2b", "/sdgs-compass")).toBe("/b2b/");
  });
});

describe("탭 정의", () => {
  it("모든 탭은 실제 경로와 사전에 있는 문구를 가리켜요", () => {
    const routes: readonly string[] = Object.values(ROUTES);
    for (const tab of [...B2C_TABS, ...B2B_TABS]) {
      expect(routes).toContain(tab.path);
      expect(MESSAGES[tab.labelKey]).toBeDefined();
      if (tab.tabLabelKey) expect(MESSAGES[tab.tabLabelKey]).toBeDefined();
      for (const p of tab.match) expect(routes).toContain(p);
    }
    // 피드는 두 번째 탭이에요 (6개 — 390px 폭에 들어가도록 짧은 이름을 써요)
    expect(B2C_TABS.map((t) => t.id)).toEqual(["home", "feed", "search", "impact", "messages", "settings"]);
    // 기업 탭은 7개 — 연구 의뢰(研究)가 응모자 다음이에요(하단 탭에서는 짧은 이름)
    expect(B2B_TABS.map((t) => t.id)).toEqual(["dashboard", "feed", "applicants", "requests", "talent", "esg", "settings"]);
    expect(tabsFor("b2c")).toBe(B2C_TABS);
    expect(tabsFor("b2b")).toBe(B2B_TABS);
  });

  it("운영자 탭도 실제 경로와 사전에 있는 문구를 가리켜요", () => {
    const routes: readonly string[] = Object.values(ROUTES);
    expect(ADMIN_TABS.map((t) => t.id)).toEqual(["usage", "sns", "finance"]);
    for (const tab of ADMIN_TABS) {
      expect(routes).toContain(tab.path);
      expect(MESSAGES[tab.labelKey]).toBeDefined();
      for (const p of tab.match) expect(ADMIN_PATHS).toContain(p);
    }
    // 운영자 화면의 주소는 모두 탭이 하나씩 맡아요
    expect(ADMIN_TABS.map((t) => t.path)).toEqual([...ADMIN_PATHS]);
  });

  it("지금 주소에 맞는 탭을 켜요", () => {
    expect(activeTabId(ADMIN_TABS, "/admin/")).toBe("usage");
    expect(activeTabId(ADMIN_TABS, "/admin/sns/")).toBe("sns");
    expect(activeTabId(ADMIN_TABS, "/admin/finance/")).toBe("finance");
    expect(activeTabId(ADMIN_TABS, "/sdgs-compass/admin/sns/", "/sdgs-compass")).toBe("sns");
    expect(activeTabId(ADMIN_TABS, "/home/")).toBeNull();
    expect(activeTabId(B2C_TABS, "/home/")).toBe("home");
    expect(activeTabId(B2C_TABS, "/challenge/")).toBe("home");
    expect(activeTabId(B2C_TABS, "/challenge/submit/")).toBe("home");
    expect(activeTabId(B2C_TABS, "/search/")).toBe("search");
    expect(activeTabId(B2C_TABS, "/feed/")).toBe("feed");
    expect(activeTabId(B2C_TABS, "/feed/new/")).toBe("feed");
    expect(activeTabId(B2C_TABS, "/certificate/")).toBe("impact");
    expect(activeTabId(B2C_TABS, "/share/")).toBe("impact");
    expect(activeTabId(B2C_TABS, "/nope/")).toBeNull();
    expect(activeTabId(B2B_TABS, "/b2b/")).toBe("dashboard");
    expect(activeTabId(B2B_TABS, "/b2b/new/")).toBe("dashboard");
    expect(activeTabId(B2B_TABS, "/b2b/feed/")).toBe("feed");
    expect(activeTabId(B2B_TABS, "/b2b/feed/new/")).toBe("feed");
    expect(activeTabId(B2B_TABS, "/sdgs-compass/b2b/feed/", "/sdgs-compass")).toBe("feed");
    expect(activeTabId(B2B_TABS, "/b2b/applicants/")).toBe("applicants");
    expect(activeTabId(B2B_TABS, "/b2b/settings/")).toBe("settings");
    expect(activeTabId(B2B_TABS, "/sdgs-compass/b2b/talent/", "/sdgs-compass")).toBe("talent");
  });
});

describe("이벤트 입구 (SNS 링크)", () => {
  it("소개 · 한마디 쓰기는 언어 · 역할 고르기 없이 열려요", () => {
    expect(isEventEntryPath("/kikakusho")).toBe(true);
    expect(isEventEntryPath("/kikakusho/")).toBe(true);
    expect(isEventEntryPath("/kikakusho/write/")).toBe(true);
    expect(isEventEntryPath("/")).toBe(false);
    expect(isEventEntryPath("/home/")).toBe(false);
    expect(isEventEntryPath("/b2b/kikakusho/")).toBe(false);
  });
});
