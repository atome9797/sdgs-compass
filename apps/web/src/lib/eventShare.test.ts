import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KIKAKUSHO_WEB_URL } from "@sdgs-compass/core/kikakusho";
import { EVENT_OG_IMAGE_FILE, EVENT_OG_IMAGE_URL, eventShareMetadata } from "./eventShare";

function publicDir(): string {
  for (const candidate of [path.join(process.cwd(), "public"), path.join(process.cwd(), "apps/web/public")]) {
    if (existsSync(path.join(candidate, "event"))) return candidate;
  }
  throw new Error("public 폴더를 찾을 수 없어요");
}

/** JPEG 의 SOF 마커에서 가로 · 세로를 읽어요 */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  let i = 2;
  while (i < bytes.length) {
    const marker = bytes[i + 1];
    const length = bytes.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    i += 2 + length;
  }
  throw new Error("JPEG 크기를 찾지 못했어요");
}

describe("이벤트 링크의 미리보기(OGP)", () => {
  it("이미지는 배포된 곳의 절대 주소예요", () => {
    expect(EVENT_OG_IMAGE_URL).toBe("https://atome9797.github.io/sdgs-compass/event/og.jpg");
    const meta = eventShareMetadata();
    expect(meta.openGraph?.url).toBe(KIKAKUSHO_WEB_URL);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: [EVENT_OG_IMAGE_URL] });
  });

  it("이미지 파일이 public/event/ 에 1200×630 으로 있어요", () => {
    const file = path.join(publicDir(), "event", EVENT_OG_IMAGE_FILE);
    expect(existsSync(file)).toBe(true);
    expect(jpegSize(readFileSync(file))).toEqual({ width: 1200, height: 630 });
  });
});
