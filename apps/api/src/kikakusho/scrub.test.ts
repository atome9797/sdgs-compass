import { describe, expect, it } from "vitest";
import { scrubPersonalInfo } from "./scrub";

// 시험의 연락처는 모두 가상의 값이에요
describe("scrubPersonalInfo", () => {
  it("보통의 한마디는 그대로 둬요 (숫자 · 단위 · 연도도)", () => {
    const text = "学内の自販機の横に給水機を置き、マイボトルの人は1週間だけ100円引きにする（2026年）";
    expect(scrubPersonalInfo(text)).toEqual({ text, removed: [] });
  });

  it("메일 주소 · URL · @계정 · 전화번호를 가려요", () => {
    const result = scrubPersonalInfo("詳しくは taro.yamada@example.com か https://example.com/a?b=1 、@test_handle_0001 まで。電話 090-1234-5678");
    expect(result.text).toBe("詳しくは 〔メール〕 か 〔URL〕 、〔アカウント〕 まで。電話 〔電話番号〕");
    expect(result.removed).toEqual(["email", "url", "account", "phone"]);
  });

  it("전각 문자로 쓴 계정 · 전화번호도 가려요", () => {
    expect(scrubPersonalInfo("＠test_handle_0002 に聞いて").text).toBe("〔アカウント〕 に聞いて");
    expect(scrubPersonalInfo("０３－１２３４－５６７８").text).toBe("〔電話番号〕");
    expect(scrubPersonalInfo("+81 90 1234 5678").text).toBe("〔電話番号〕");
  });

  it("전화번호처럼 보여도 자릿수가 맞지 않으면 그대로 둬요", () => {
    expect(scrubPersonalInfo("0-100-200 の順に並べる").text).toBe("0-100-200 の順に並べる");
    expect(scrubPersonalInfo("ゴミ袋を0.5枚に減らす").removed).toEqual([]);
  });

  it("메일의 @ 는 계정으로 두 번 가리지 않아요", () => {
    expect(scrubPersonalInfo("a@example.jp").text).toBe("〔メール〕");
  });
});
