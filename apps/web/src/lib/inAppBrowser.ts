// SNS 앱(LINE · Instagram · X · Facebook · TikTok …) 안의 브라우저(WebView)에서는 Google 로그인이 막혀요.
// Google 의 OAuth 정책이라 「403 disallowed_useragent」 가 나와요 — 이벤트 링크는 SNS 에서 많이 열려서,
// 이런 브라우저를 알아보고 「Safari · Chrome 으로 다시 열기」를 안내해요 (components/InAppBrowserNotice.tsx).
export type InAppBrowser = "line" | "instagram" | "facebook" | "tiktok" | "x" | "webview";

export function detectInAppBrowser(userAgent: string | null | undefined): InAppBrowser | null {
  const ua = userAgent ?? "";
  if (/\bLine\/\d/.test(ua)) return "line";
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/.test(ua)) return "facebook";
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return "tiktok";
  // X(Twitter): 안드로이드는 「TwitterAndroid」, 예전 iOS 는 「Twitter for iPhone」 가 붙어요
  if (/Twitter/i.test(ua)) return "x";
  // 그 밖의 안드로이드 앱 안 브라우저(WebView)는 「; wv)」 가 붙어요
  if (/Android/.test(ua) && /; wv\)/.test(ua)) return "webview";
  // iPhone · iPad 의 앱 안 브라우저(WKWebView)에는 「Safari/」 가 없어요 (Safari · Chrome · Firefox · Edge 에는 있어요).
  // X 의 새 링크 보기(2025-10~, 앱의 이름표 없음)가 여기에 걸려요. iPad 의 앱 안 브라우저는 Mac 모양(Macintosh)으로 와요.
  // 홈 화면에 추가한 웹 앱도 여기에 걸려서, 그때도 Safari 로 다시 열라는 안내가 나와요
  if (/iPhone|iPad|iPod|Macintosh/.test(ua) && /AppleWebKit/.test(ua) && !/Safari\//.test(ua)) return "webview";
  return null;
}

const EXTERNAL_PARAM = "openExternalBrowser";

/** 주소에서 LINE 의 openExternalBrowser 를 빼요 (복사해서 다른 브라우저에 붙일 주소) */
export function withoutExternalBrowserParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(EXTERNAL_PARAM);
  return url.toString();
}

/** LINE 안에서 이 주소를 열면 기기의 기본 브라우저(Safari · Chrome)로 열려요 */
export function withExternalBrowserParam(href: string): string {
  const url = new URL(href);
  url.searchParams.set(EXTERNAL_PARAM, "1");
  return url.toString();
}

/** 안드로이드: 앱 안 브라우저에서 Chrome 으로 여는 주소. Chrome 이 없으면 같은 주소를 그 자리에서 다시 열어요 */
export function androidChromeIntent(href: string): string {
  const url = new URL(href);
  const scheme = url.protocol.replace(/:$/, "");
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.toString())};end`;
}

/**
 * 「ブラウザで開く」 단추의 주소. LINE 은 openExternalBrowser, 안드로이드는 Chrome intent.
 * iOS 의 Instagram 등은 밖으로 여는 주소가 없어서 null → 「…」 메뉴 안내와 링크 복사만 보여 줘요.
 */
export function externalOpenHref(kind: InAppBrowser, href: string, userAgent: string): string | null {
  if (kind === "line") return withExternalBrowserParam(href);
  if (/Android/.test(userAgent)) return androidChromeIntent(href);
  return null;
}
