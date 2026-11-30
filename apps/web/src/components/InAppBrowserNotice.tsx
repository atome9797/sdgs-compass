"use client";

// SNS 앱 안의 브라우저(LINE · Instagram …)로 이벤트를 연 사람에게: 「여기서는 Google 로그인이 막혀요 → Safari · Chrome 으로 다시 열기」.
// 알아보기 · 여는 주소는 lib/inAppBrowser.ts. 보통 브라우저에서는 아무것도 그리지 않아요.
import { useState } from "react";
import { Banner, Button } from "@/components/ui";
import { browserClipboardEnv, copyText } from "@/lib/clipboard";
import { detectInAppBrowser, externalOpenHref, withoutExternalBrowserParam } from "@/lib/inAppBrowser";
import type { useSession } from "@/lib/session";

type T = ReturnType<typeof useSession>["t"];

interface InAppEnv {
  /** 다른 브라우저에서 열 주소 (지금 화면) */
  here: string;
  /** 「ブラウザで開く」 단추의 주소 (없으면 복사만) */
  openHref: string | null;
}

function readEnv(): InAppEnv | null {
  if (typeof navigator === "undefined" || typeof window === "undefined") return null;
  const kind = detectInAppBrowser(navigator.userAgent);
  if (!kind) return null;
  const here = withoutExternalBrowserParam(window.location.href);
  return { here, openHref: externalOpenHref(kind, here, navigator.userAgent) };
}

export function InAppBrowserNotice({ t }: { t: T }) {
  // 이 화면들은 게이트를 지난 뒤(브라우저에서)만 그려져서, 처음부터 읽어도 돼요
  const [env] = useState(readEnv);
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  if (!env) return null;

  const copyLink = async () => {
    const result = await copyText(env.here, browserClipboardEnv());
    setCopy(result === "failed" ? "failed" : "done");
  };

  return (
    <Banner tone="warning" icon="🧭">
      <div className="stack stack--sm">
        <p className="strong">{t("kikakusho.inApp.title")}</p>
        <p>{t("kikakusho.inApp.body")}</p>
        <p>{t("kikakusho.inApp.howto")}</p>
        <div className="row">
          {env.openHref ? (
            <a className="btn btn--sm" href={env.openHref}>
              {t("kikakusho.inApp.open")}
            </a>
          ) : null}
          <Button size="sm" variant="secondary" onClick={() => void copyLink()}>
            {t("kikakusho.inApp.copy")}
          </Button>
        </div>
        <p aria-live="polite">{copy === "done" ? t("kikakusho.inApp.copied") : copy === "failed" ? t("kikakusho.inApp.copyFailed", { url: env.here }) : null}</p>
      </div>
    </Banner>
  );
}
