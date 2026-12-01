import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHART_COLORS, COLORS, FONT_SIZE, GAME_COLORS, MAP_COLORS, MARK_COLORS, OCEAN_COLORS, PHONE_WIDTH, RADIUS, SCROLL_COLORS, SPACE } from "@sdgs-compass/core/theme";
import { MAP_GRID } from "@sdgs-compass/core/adventureMap";
import { SLIDE_MS } from "../lib/carousel";
import { BAR_CELLS } from "../lib/kikakushoLoading";

// globals.css 의 :root 값이 core 의 theme.ts(웹·모바일 공용 디자인 토큰)와 같은지 확인해요.
function readCss(file = "globals.css"): string {
  for (const candidate of [path.join(process.cwd(), "src/app", file), path.join(process.cwd(), "apps/web/src/app", file)]) {
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  throw new Error(`${file} 를 찾을 수 없어요`);
}

/** ":root { ... }" 블록의 "--이름: 값;" 들 (주석 제외) */
function rootVars(css: string): Map<string, string> {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const block = /:root\s*\{([\s\S]*?)\n\}/.exec(withoutComments);
  if (!block) throw new Error(":root 블록이 없어요");
  const vars = new Map<string, string>();
  for (const m of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars.set(m[1], m[2].trim());
  return vars;
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const norm = (value: string) => value.replace(/\s+/g, "").toLowerCase();

describe("globals.css 와 theme.ts 의 토큰", () => {
  const css = readCss();
  const vars = rootVars(css);

  it("이벤트 바다 색(--ocean-*)이 core 의 OCEAN_COLORS 와 같아요", () => {
    for (const [key, value] of Object.entries(OCEAN_COLORS)) {
      expect(norm(vars.get(`--ocean-${kebab(key)}`) ?? ""), key).toBe(norm(value));
    }
  });

  it("색 토큰이 같아요", () => {
    for (const [key, value] of Object.entries(COLORS)) {
      expect(vars.has(`--${kebab(key)}`)).toBe(true);
      expect(norm(vars.get(`--${kebab(key)}`) ?? "")).toBe(norm(value));
    }
  });

  it("SDGs 실천 마크의 별 색(--mark-star · --mark-star-soft)이 core 의 MARK_COLORS 와 같아요 (#35)", () => {
    expect(norm(vars.get("--mark-star") ?? "")).toBe(norm(MARK_COLORS.star));
    expect(norm(vars.get("--mark-star-soft") ?? "")).toBe(norm(MARK_COLORS.starSoft));
  });

  it("게임 테마의 색(--game-*)이 core 의 GAME_COLORS 와 같아요 (#37)", () => {
    for (const [key, value] of Object.entries(GAME_COLORS)) expect(norm(vars.get(`--game-${kebab(key)}`) ?? ""), key).toBe(norm(value));
  });

  it("전투 화면(#38 · #41): 명령 · 「しらべる」의 선택지 · 스킬 단추는 누르는 곳 44px, 캔버스는 칸이 번지지 않게(pixelated)", () => {
    expect(css).toMatch(/\.battle-cmd\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(css).toMatch(/\.choice\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(css).toMatch(/\.battle-skill\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(css).toMatch(/\.battle__canvas\s*\{[^}]*image-rendering:\s*pixelated/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.battle-msg__next/);
  });

  it("첫 화면의 협력 단체 배너: 점 · 멈춤 단추 · 링크는 누르는 곳 44px, 미끄러지는 시간은 lib/carousel 과 같고, 움직임 줄이기면 미끄러지지 않아요", () => {
    expect(css).toMatch(/\.partner-swiper__dot\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(css).toMatch(/\.partner-swiper__toggle\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(css).toMatch(/\.partner-slide__cta\s*\{[^}]*min-height:\s*var\(--tap\)/);
    const slide = /\.partner-swiper__track--animate\s*\{\s*transition:\s*transform\s+([\d.]+)s/.exec(css);
    expect(Number(slide?.[1]) * 1000).toBe(SLIDE_MS);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.partner-swiper__track--animate\s*\{\s*transition:\s*none/);
  });

  it("메시지 창(#41): 낼 것 목록의 줄바꿈이 보이고(pre-line), 이름표는 창 위에 겹쳐요", () => {
    expect(css).toMatch(/\.battle-msg\s*\{[^}]*white-space:\s*pre-line/);
    expect(css).toMatch(/\.talk__name\s*\{[^}]*position:\s*absolute/);
  });

  it("퀘스트 의뢰서(#39)의 먹 · 도장 색(--scroll-ink · --scroll-seal)이 core 의 SCROLL_COLORS 와 같아요 (앱과 같은 색)", () => {
    expect(norm(vars.get("--scroll-ink") ?? "")).toBe(norm(SCROLL_COLORS.ink));
    expect(norm(vars.get("--scroll-seal") ?? "")).toBe(norm(SCROLL_COLORS.seal));
  });

  it("퀘스트 의뢰서(#39): 종이 전체가 상세로 가는 링크이고, 북마크 · 마크 단추는 그 위에서 따로 눌려요", () => {
    expect(css).toMatch(/\.scroll__link::after\s*\{[^}]*inset:\s*0[^}]*z-index:\s*1/);
    expect(css).toMatch(/\.scroll__mark\s*\{[^}]*z-index:\s*2/);
    expect(css).toMatch(/\.bookmark\s*\{[^}]*z-index:\s*2[^}]*min-width:\s*var\(--tap\)/);
    // 도장 · 두루마리는 누름을 가로채지 않아요
    for (const sel of ["\\.seal", "\\.scroll__cleared"]) expect(css).toMatch(new RegExp(`${sel}\\s*\\{[^}]*pointer-events:\\s*none`));
    expect(css).toMatch(/\.scroll::before, \.scroll::after\s*\{[^}]*pointer-events:\s*none/);
  });

  it("모든 화면의 바탕 = 모험 지도(#57 · #59): --map-* 가 core 의 MAP_COLORS 와 같고, 셸 · 시작 화면 · 운영 화면이 양피지 + MAP_GRID 칸 모눈이에요", () => {
    for (const [key, value] of Object.entries(MAP_COLORS)) expect(norm(vars.get(`--map-${kebab(key)}`) ?? ""), key).toBe(norm(value));
    expect(norm(vars.get("--map-grid-image") ?? "")).toContain("var(--map-grid)1px");
    const paper = `[^}]*background-color:\\s*var\\(--map-paper\\)[^}]*background-image:\\s*var\\(--map-grid-image\\)[^}]*background-size:\\s*${MAP_GRID}px ${MAP_GRID}px`;
    expect(css).toMatch(new RegExp(`\\.phone, \\.b2b-shell, \\.gate, \\.splash\\s*\\{${paper}`));
    expect(readCss("admin.css")).toMatch(new RegExp(`\\.adm\\s*\\{${paper}`));
    // 홈에만 있는 장식(나침반 · 항로 · ×)은 글자 아래에서 누름을 가로채지 않아요
    expect(css).toMatch(/\.screen--map\s*\{[^}]*isolation:\s*isolate/);
    expect(css).toMatch(/\.map-decor\s*\{[^}]*z-index:\s*-1[^}]*image-rendering:\s*pixelated[^}]*pointer-events:\s*none/);
    expect(css).toMatch(/\.screen--map \.greeting__name\s*\{[^}]*color:\s*var\(--map-ink\)/);
  });

  it("의뢰 창의 「クエストを受ける」는 누르는 곳 44px 이에요 (#37)", () => {
    expect(css).toMatch(/\.rpg-window__choice\s*\{[^}]*min-height:\s*var\(--tap\)/);
  });

  it("마크 단추(.cmark)는 누르는 곳 44px · 인쇄해도 별 색이 남아요 (#35)", () => {
    expect(css).toMatch(/\.cmark\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(css).toMatch(/@media print\s*\{[\s\S]*\.stars[^{]*\{[^}]*print-color-adjust:\s*exact/);
  });

  it("모서리 둥글기·간격·글자 크기·휴대폰 폭이 같아요", () => {
    for (const [key, value] of Object.entries(RADIUS)) expect(vars.get(`--radius-${key}`)).toBe(`${value}px`);
    for (const [key, value] of Object.entries(SPACE)) expect(vars.get(`--space-${key}`)).toBe(`${value}px`);
    for (const [key, value] of Object.entries(FONT_SIZE)) expect(vars.get(`--fs-${key}`)).toBe(`${value}px`);
    expect(vars.get("--phone-width")).toBe(`${PHONE_WIDTH}px`);
  });

  it("누르는 곳의 최소 크기는 44px 이고, 키보드 포커스 표시가 있어요", () => {
    expect(vars.get("--tap")).toBe("44px");
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--primary\)/);
    for (const selector of [".btn--sm", ".chip", ".seg__btn", ".role-pill", ".tab"]) {
      const rule = new RegExp(`${selector.replace(".", "\\.")}\\s*\\{[^}]*min-height:\\s*(var\\(--tap\\)|[5-9]\\d+px)`).exec(css);
      expect(rule).not.toBeNull();
    }
  });

  it("한마디 → 기획서의 기다림(KikakushoLoading): 막대의 칸 수가 lib 와 같고, 로그인 자리는 단추 크기(44px), 움직임 줄이기면 흔들림 · 반짝임을 꺼요", () => {
    const grid = /\.writing__bar\s*\{[^}]*grid-template-columns:\s*repeat\((\d+),/.exec(css);
    expect(Number(grid?.[1])).toBe(BAR_CELLS);
    expect(css).toMatch(/\.login-loading__pill\s*\{[^}]*min-height:\s*var\(--tap\)/);
    expect(css).toMatch(/\.writing__emblem\s*\{[^}]*image-rendering|\.brand-logo\s*\{[^}]*image-rendering:\s*pixelated/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.writing__emblem[^}]*animation:\s*none/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.login-loading__pill::after\s*\{\s*display:\s*none/);
    // 응모 완료 화면의 「応募完了！」도 움직임 줄이기면 튀어나오지 않아요
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.submitted__title\s*\{\s*animation:\s*none/);
  });

  it("Tailwind 같은 외부 CSS 를 끌어오지 않아요", () => {
    expect(css).not.toMatch(/@import|@tailwind|@apply/);
  });

  it("운영자 화면 그래프 색(--adm-c1~c4)이 core 의 CHART_COLORS 와 같은 순서·값이에요", () => {
    const admin = readCss("admin.css").replace(/\/\*[\s\S]*?\*\//g, "");
    CHART_COLORS.forEach((hex, i) => {
      const m = new RegExp(`--adm-c${i + 1}:\\s*([^;]+);`).exec(admin);
      expect(norm(m?.[1] ?? "")).toBe(norm(hex));
    });
  });

  it("예전 색(쨍한 파랑·분홍)이 남아 있지 않아요", () => {
    for (const file of ["globals.css", "admin.css"]) {
      const text = readCss(file).toLowerCase();
      for (const old of ["#1d6fb8", "#154e84", "#d9468a", "29, 111, 184", "#0f3f6c", "#a62c69", "#fce7f1"]) expect(text.includes(old), `${file}: ${old}`).toBe(false);
    }
  });
});
