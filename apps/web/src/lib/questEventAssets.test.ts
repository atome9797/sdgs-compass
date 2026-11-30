import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eventAssetFiles } from "@sdgs-compass/core/questEvent";
import { eventAssetSrc } from "./questEventAssets";

function publicDir(): string {
  for (const candidate of [path.join(process.cwd(), "public"), path.join(process.cwd(), "apps/web/public")]) {
    if (existsSync(path.join(candidate, "partners"))) return candidate;
  }
  throw new Error("public 폴더를 찾을 수 없어요");
}

describe("이벤트의 경품 사진 · 회사 로고", () => {
  it("주소에 basePath 를 붙여요", () => {
    expect(eventAssetSrc("coaster.jpg", "")).toBe("/event/coaster.jpg");
    expect(eventAssetSrc("coaster.jpg", "/sdgs-compass")).toBe("/sdgs-compass/event/coaster.jpg");
  });

  it("core 의 questEvent.ts 에 적은 파일이 모두 public/event/ 에 있어요", () => {
    const dir = path.join(publicDir(), "event");
    for (const file of eventAssetFiles()) expect(existsSync(path.join(dir, file)), file).toBe(true);
  });
});
