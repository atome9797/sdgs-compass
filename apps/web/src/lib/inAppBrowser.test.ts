import { describe, expect, it } from "vitest";
import { androidChromeIntent, detectInAppBrowser, externalOpenHref, withExternalBrowserParam, withoutExternalBrowserParam } from "./inAppBrowser";

const UA = {
  instagramIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 334.0.4.32.98 (iPhone14,5; iOS 17_5; ja_JP; ja; scale=3.00; 1170x2532; 606286041)",
  instagramAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.6422.165 Mobile Safari/537.36 Instagram 334.0.0.42.95 Android (34/14; 480dpi; 1080x2340; samsung; SM-S918B; dm3q; qcom; ja_JP; 606286034)",
  lineIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0",
  lineAndroid:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A.240505.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.6422.165 Mobile Safari/537.36 Line/14.9.1/IAB",
  facebookIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/468.0.0.45.108;FBBV/600000000]",
  otherWebview: "Mozilla/5.0 (Linux; Android 13; SO-51C Build/64.1.C.0.123; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36",
  safari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  chromeAndroid: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36",
  chromeDesktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
};

const EVENT = "https://atome9797.github.io/sdgs-compass/kikakusho/";

describe("앱 안 브라우저 알아보기", () => {
  it("LINE · Instagram · Facebook · 안드로이드 WebView 는 알아봐요", () => {
    expect(detectInAppBrowser(UA.instagramIos)).toBe("instagram");
    expect(detectInAppBrowser(UA.instagramAndroid)).toBe("instagram");
    expect(detectInAppBrowser(UA.lineIos)).toBe("line");
    expect(detectInAppBrowser(UA.lineAndroid)).toBe("line");
    expect(detectInAppBrowser(UA.facebookIos)).toBe("facebook");
    expect(detectInAppBrowser(UA.otherWebview)).toBe("webview");
  });

  it("Safari · Chrome 은 그대로 (안내하지 않아요)", () => {
    expect(detectInAppBrowser(UA.safari)).toBeNull();
    expect(detectInAppBrowser(UA.chromeAndroid)).toBeNull();
    expect(detectInAppBrowser(UA.chromeDesktop)).toBeNull();
    expect(detectInAppBrowser("")).toBeNull();
    expect(detectInAppBrowser(undefined)).toBeNull();
  });
});

describe("브라우저로 여는 주소", () => {
  it("LINE 은 openExternalBrowser=1 을 붙이고, 복사할 주소에서는 빼요", () => {
    expect(withExternalBrowserParam(EVENT)).toBe(`${EVENT}?openExternalBrowser=1`);
    expect(withExternalBrowserParam(`${EVENT}?lang=ja`)).toBe(`${EVENT}?lang=ja&openExternalBrowser=1`);
    expect(withoutExternalBrowserParam(`${EVENT}?openExternalBrowser=1`)).toBe(EVENT);
    expect(withoutExternalBrowserParam(`${EVENT}?lang=ja&openExternalBrowser=1`)).toBe(`${EVENT}?lang=ja`);
  });

  it("안드로이드는 Chrome 으로 여는 intent 주소", () => {
    expect(androidChromeIntent(`${EVENT}write/`)).toBe(
      `intent://atome9797.github.io/sdgs-compass/kikakusho/write/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`${EVENT}write/`)};end`,
    );
  });

  it("어느 단추를 보여 줄지: LINE → 바깥 브라우저, 안드로이드 → Chrome, iOS 의 Instagram → 없음(복사 안내)", () => {
    expect(externalOpenHref("line", EVENT, UA.lineIos)).toBe(`${EVENT}?openExternalBrowser=1`);
    expect(externalOpenHref("instagram", EVENT, UA.instagramAndroid)).toMatch(/^intent:\/\//);
    expect(externalOpenHref("instagram", EVENT, UA.instagramIos)).toBeNull();
    expect(externalOpenHref("facebook", EVENT, UA.facebookIos)).toBeNull();
  });
});
