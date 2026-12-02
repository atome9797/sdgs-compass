"use client";

// 한마디 → 기획서 (AI · 試験版, /kikakusho/write/ — 이벤트 소개 /kikakusho/ 의 「ひとことを書く」에서 와요): Google 로 로그인하고 한마디를 쓴 뒤 「企画書にする」를 누르면, 운영 서버가 Claude 로 6칸 기획서를 만들어요.
// 따로 입력하는 것은 없어요 — 이름은 Google 계정의 프로필 이름 그대로, 메일은 입상 연락에만 써요. 만든 기획서는 퀘스트 응모로 남아요.
// 규칙(6칸 모양 · 테마 고정)과 횟수 한도는 서버가 지키고(docs/ai-kikakusho.md), 이 화면은 로그인 · 보내기 · 그리기만 해요.
// 로그인(ID 토큰)은 이 탭에서만 기억해요. 결과(기획서)는 브라우저에 저장하지 않아요.
// 대상인 기획서는 먼저 확인 화면(「企画書ができました」)에서 읽고, 「この内容で応募する」를 눌러야 응모가 돼요(서버가 그때 남겨요). 「ひとことを書き直す」면 쓰는 칸으로 돌아가요.
// 응모를 마치면(대상 · 기록됨 · 응모 기간 안) 「応募完了！」 화면 → 「完了」 단추로 홈. 확인 메시지(시각 · 한마디 · ③)는 이 기기의 「メッセージ」에 남겨요(lib/questNotices.ts).
import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  HITOKOTO_MAX,
  KIKAKUSHO_FALLBACK_THEME,
  KIKAKUSHO_FIELD_KEYS,
  KIKAKUSHO_FIELD_LABEL_KEYS,
  KIKAKUSHO_RESULT_KEYS,
  KIKAKUSHO_STATUS_TIMEOUT_MS,
  KIKAKUSHO_TIMEOUT_MS,
  checkHitokoto,
  confirmKikakusho,
  failureMessage,
  fetchKikakushoStatus,
  hitokotoLength,
  requestKikakusho,
  type KikakushoStatus,
  type KikakushoView,
} from "@sdgs-compass/core/kikakusho";
import type { Locale } from "@sdgs-compass/core/i18n";
import type { TFunction } from "@sdgs-compass/core/messages";
import { QUEST_EVENT, eventPhase } from "@sdgs-compass/core/questEvent";
import { Banner, Button, ButtonLink, Counter, Field, ScreenHead, Tag } from "@/components/ui";
import { InAppBrowserNotice } from "@/components/InAppBrowserNotice";
import { Compass, LoginLoading, WritingDialog } from "@/components/KikakushoLoading";
import { browserClipboardEnv, copyText } from "@/lib/clipboard";
import { browserSessionStorage, clearLogin, decodeIdToken, isFresh, loadGoogleIdentity, loadLogin, saveLogin, type GoogleLogin } from "@/lib/googleLogin";
import { fetchWithSignal, webApiBaseUrl } from "@/lib/kikakushoApi";
import { FINISH_MS } from "@/lib/kikakushoLoading";
import { formatSubmittedAt } from "@/lib/questNotices";
import { useQuestNotices } from "@/lib/useQuestNotices";
import { buildHref, ROUTES } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { useReducedMotion } from "@/lib/useReducedMotion";

/**
 * loading 의 finished = 답이 와서 「完了！」를 잠깐 보여 주는 중.
 * review = 대상인 기획서를 응모 전에 확인하는 중 (confirming = 「この内容で応募する」를 보내는 중, error = 확정에 실패한 안내).
 * done 의 submittedAt = 응모를 마쳤으면 그 시각(ISO) → 「応募完了！」 화면
 */
type Phase =
  | { kind: "idle" }
  | { kind: "loading"; finished: boolean }
  | { kind: "review"; view: KikakushoView; confirming: boolean; error: string | null }
  | { kind: "done"; view: KikakushoView; submittedAt: string | null }
  | { kind: "error"; text: string };
/** 「この内容で応募する」는 AI 를 부르지 않아서 짧게 기다려요 */
const CONFIRM_TIMEOUT_MS = 30_000;
type Notice = { tone: "success" | "danger"; text: string } | null;
/** idle = 아직 준비 중 (스크립트를 불러오는 중) */
type GisState = "idle" | "ready" | "failed";

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Google 버튼의 폭 (GIS 는 200~400px) */
function buttonWidth(element: HTMLElement): number {
  return Math.max(200, Math.min(400, Math.floor(element.offsetWidth || 320)));
}

function Questions({ questions, t }: { questions: readonly string[]; t: TFunction }) {
  if (questions.length === 0) return null;
  return (
    <div className="stack stack--sm">
      <p className="small strong">{t("kikakusho.questionsTitle")}</p>
      <ul className="kikakusho-questions" lang="ja">
        {questions.map((question) => (
          <li key={question}>{question}</li>
        ))}
      </ul>
    </div>
  );
}

function RecordedNote({ recorded, t }: { recorded: boolean; t: TFunction }) {
  return recorded ? <Banner tone="success">{t("kikakusho.recorded")}</Banner> : <Banner tone="warning">{t("kikakusho.notRecorded")}</Banner>;
}

function KikakushoResult({ view, showLangNote, hideRecorded = false, t }: { view: KikakushoView; showLangNote: boolean; hideRecorded?: boolean; t: TFunction }) {
  const [notice, setNotice] = useState<Notice>(null);
  const plainText = view.plainText;

  if (view.eligibility !== "ok") {
    return (
      <section className="card card--pad stack" aria-label={t("kikakusho.resultTitle")}>
        <Banner tone="warning">{t(KIKAKUSHO_RESULT_KEYS[view.eligibility])}</Banner>
        {view.reason ? (
          <p className="small">
            <span className="strong">{t("kikakusho.reasonLabel")}：</span>
            <span lang="ja">{view.reason}</span>
          </p>
        ) : null}
        <Questions questions={view.questions} t={t} />
        {view.masked ? <Banner tone="info">{t("kikakusho.masked")}</Banner> : null}
        <RecordedNote recorded={view.recorded} t={t} />
      </section>
    );
  }

  const copy = async () => {
    if (!plainText) return;
    const result = await copyText(plainText, browserClipboardEnv());
    setNotice(result === "failed" ? { tone: "danger", text: t("kikakusho.copyFail") } : { tone: "success", text: t("kikakusho.copied") });
  };

  return (
    <section className="card card--pad stack" aria-labelledby="kikakusho-result-title">
      <div className="row row--between">
        <h2 id="kikakusho-result-title" className="section__title">
          {t("kikakusho.resultTitle")}
        </h2>
        <Tag tone="info">{t("kikakusho.badge")}</Tag>
      </div>
      {hideRecorded ? null : <RecordedNote recorded={view.recorded} t={t} />}
      <dl className="kv kv--stack kikakusho-fields">
        {KIKAKUSHO_FIELD_KEYS.map((key) => {
          const field = view.fields[key];
          return (
            <Fragment key={key}>
              <dt>{t(KIKAKUSHO_FIELD_LABEL_KEYS[key])}</dt>
              {/* AI 가 쓴 글은 일본어예요: 한국어 화면에서도 일본어 줄바꿈 · 읽기로 */}
              <dd lang="ja">
                {field.text}
                {field.added.map((sentence, index) => (
                  <span key={`${index}-${sentence}`} className="kikakusho-added">
                    {sentence}
                    <span className="tag tag--warning">{t("kikakusho.added")}</span>
                  </span>
                ))}
              </dd>
            </Fragment>
          );
        })}
      </dl>
      {view.hasAdded ? <p className="small muted">{t("kikakusho.addedNote")}</p> : null}
      {view.needsCheck ? <Banner tone="warning">{t("kikakusho.needsCheck")}</Banner> : null}
      {view.masked ? <Banner tone="info">{t("kikakusho.masked")}</Banner> : null}
      <Questions questions={view.questions} t={t} />
      <p className="small muted">{t("kikakusho.resultNote")}</p>
      {showLangNote ? <p className="small muted">{t("kikakusho.resultLangNote")}</p> : null}
      {plainText ? (
        <Button variant="secondary" block onClick={copy}>
          {t("kikakusho.copy")}
        </Button>
      ) : null}
      <div aria-live="polite">{notice ? <Banner tone={notice.tone}>{notice.text}</Banner> : null}</div>
    </section>
  );
}

/** 응모 전의 확인 화면: 「企画書ができました」 → 내 한마디 → 기획서 → 「この内容で応募する」 · 「ひとことを書き直す」 */
function Review({
  view,
  hitokoto,
  confirming,
  error,
  locale,
  onConfirm,
  onRewrite,
  t,
}: {
  view: KikakushoView;
  hitokoto: string;
  confirming: boolean;
  error: string | null;
  locale: Locale;
  onConfirm: () => void;
  onRewrite: () => void;
  t: TFunction;
}) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  // 화면이 바뀌었으니 맨 위의 제목으로 (읽어 주는 도구도 따라가요)
  useEffect(() => headingRef.current?.focus(), []);
  return (
    <>
      <section className="card card--pad stack review" aria-labelledby="review-title" data-testid="kikakusho-review">
        <h2 id="review-title" ref={headingRef} tabIndex={-1} className="section__title focus-target">
          {t("kikakusho.review.title")}
        </h2>
        <Banner tone="info">{t("kikakusho.review.lead")}</Banner>
        <div className="review__hitokoto">
          <p className="small muted strong">{t("kikakusho.inputLabel")}</p>
          <p lang="ja">{hitokoto}</p>
        </div>
      </section>
      <KikakushoResult view={view} showLangNote={locale === "ko"} hideRecorded t={t} />
      <div className="stack stack--sm review__actions">
        <div aria-live="polite">{error ? <Banner tone="danger">{error}</Banner> : null}</div>
        <Button block onClick={onConfirm} disabled={confirming} aria-busy={confirming || undefined} data-testid="kikakusho-confirm">
          {confirming ? t("kikakusho.review.confirming") : t("kikakusho.review.confirm")}
        </Button>
        <Button variant="secondary" block onClick={onRewrite} disabled={confirming}>
          {t("kikakusho.review.rewrite")}
        </Button>
        <p className="small muted">{t("kikakusho.review.note")}</p>
      </div>
    </>
  );
}

/** 응모를 마친 화면: 「応募完了！」 창 → 「完了」(홈) → 응모한 기획서(복사) → 「書き直して、もう一度」 */
function Submitted({ view, submittedAt, locale, onRetry, t }: { view: KikakushoView; submittedAt: string; locale: Locale; onRetry: () => void; t: TFunction }) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  // 화면이 바뀌었으니 맨 위의 제목으로 (읽어 주는 도구도 따라가요)
  useEffect(() => headingRef.current?.focus(), []);
  return (
    <>
      <section className="rpg-window submitted" aria-labelledby="submitted-title" data-testid="kikakusho-submitted">
        <Compass className="submitted__emblem" />
        <h2 id="submitted-title" ref={headingRef} tabIndex={-1} className="submitted__title focus-target">
          {t("kikakusho.submitted.title")}
        </h2>
        <p className="submitted__lead">{t("kikakusho.submitted.lead")}</p>
        <p className="submitted__at">{t("kikakusho.submitted.at", { date: formatSubmittedAt(submittedAt, locale) })}</p>
        <div className="submitted__next">
          <p>{t("kikakusho.submitted.inbox")}</p>
          <Link href={buildHref(ROUTES.messages)} className="rpg-window__choice">
            {t("kikakusho.submitted.inboxLink")}
          </Link>
          <p>{t("event.result")}</p>
        </div>
        <p className="submitted__note">{t("kikakusho.submitted.deviceNote")}</p>
      </section>
      <ButtonLink href={buildHref(ROUTES.home)} block>
        {t("kikakusho.submitted.done")}
      </ButtonLink>
      <KikakushoResult view={view} showLangNote={locale === "ko"} hideRecorded t={t} />
      <Button variant="secondary" block onClick={onRetry}>
        {t("kikakusho.retry")}
      </Button>
    </>
  );
}

export function KikakushoScreen() {
  const { locale, t } = useSession();
  const reduced = useReducedMotion();
  const { add: addNotice } = useQuestNotices();
  // 응모 기간이 지났으면 맨 위에 알려요 (만들기는 그대로 돼요)
  const [closed] = useState(() => eventPhase(Date.now()) === "closed");
  const [status, setStatus] = useState<KikakushoStatus | null>(null);
  const [statusLoaded, setStatusLoaded] = useState(false);
  // 이 화면은 언어 · 역할을 고른 뒤(브라우저에서)만 그려져서, 처음부터 이 탭의 로그인을 읽어도 돼요
  const [login, setLogin] = useState<GoogleLogin | null>(() => loadLogin(browserSessionStorage(), Date.now()));
  const [gis, setGis] = useState<GisState>("idle");
  const [hitokoto, setHitokoto] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const requestRef = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  /** 「ひとことを書き直す」로 돌아왔으면 쓰는 칸에 바로 커서를 둬요 */
  const focusInputRef = useRef(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  // 버튼을 쓸 수 있는지 · 테마 · Google 클라이언트 ID 를 물어봐요
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), KIKAKUSHO_STATUS_TIMEOUT_MS);
    let unmounted = false;
    void fetchKikakushoStatus(webApiBaseUrl(), fetchWithSignal(controller.signal)).then((next) => {
      if (unmounted) return;
      setStatus(next);
      setStatusLoaded(true);
    });
    return () => {
      unmounted = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  // 화면을 떠나면 기다리던 요청을 멈춰요
  useEffect(
    () => () => {
      requestRef.current?.abort();
      requestRef.current = null;
    },
    [],
  );

  // 결과 · 오류가 나오면 그곳으로 (읽어 주는 도구도 따라가요). 다시 쓰러 돌아왔으면 쓰는 칸으로
  useEffect(() => {
    if (phase.kind === "done" || phase.kind === "error") resultRef.current?.focus();
    if (phase.kind === "idle" && focusInputRef.current) {
      focusInputRef.current = false;
      inputRef.current?.focus();
    }
  }, [phase.kind]);

  const onCredential = useCallback((credential: string | undefined) => {
    const profile = credential ? decodeIdToken(credential) : null;
    if (!credential || !profile || !isFresh(profile, Date.now())) {
      setGis("failed");
      return;
    }
    saveLogin(browserSessionStorage(), credential);
    setLogin({ token: credential, profile });
    setPhase((current) => (current.kind === "error" ? { kind: "idle" } : current));
  }, []);

  // 로그인하지 않았으면 Google 버튼을 그리고, 한 번 눌러 이어 가는 창(One Tap)도 띄워요
  const clientId = status?.enabled ? status.googleClientId : null;
  useEffect(() => {
    if (!clientId || login) return;
    let cancelled = false;
    loadGoogleIdentity()
      .then((id) => {
        if (cancelled) return;
        id.initialize({
          client_id: clientId,
          callback: (response) => onCredential(response.credential),
          auto_select: true,
          cancel_on_tap_outside: true,
          context: "use",
          use_fedcm_for_prompt: true,
          itp_support: true,
        });
        const host = googleButtonRef.current;
        if (host) {
          host.replaceChildren();
          id.renderButton(host, { type: "standard", theme: "filled_blue", size: "large", text: "continue_with", shape: "pill", logo_alignment: "left", width: buttonWidth(host), locale });
        }
        id.prompt();
        setGis("ready");
      })
      .catch(() => {
        if (!cancelled) setGis("failed");
      });
    return () => {
      cancelled = true;
      window.google?.accounts?.id?.cancel();
    };
  }, [clientId, login, locale, onCredential]);

  const logout = () => {
    clearLogin(browserSessionStorage());
    window.google?.accounts?.id?.disableAutoSelect();
    setGis("idle");
    setLogin(null);
  };

  const max = status?.maxLength ?? HITOKOTO_MAX;
  const length = hitokotoLength(hitokoto);
  const off = status?.enabled === false;
  const unreachable = statusLoaded && status === null;
  const loading = phase.kind === "loading";

  /** 응모를 마쳤으면(대상 · 기록됨 · 응모 기간 안) 이 기기의 「メッセージ」에 확인 메시지를 남기고 그 시각을 돌려줘요 — 화면을 바로 떠나도 남게 먼저 */
  const finishSubmission = (view: KikakushoView, written: string): string | null => {
    const now = Date.now();
    const submittedAt = view.eligibility === "ok" && view.recorded && eventPhase(now) === "open" ? new Date(now).toISOString() : null;
    if (submittedAt !== null) {
      addNotice({ id: `quest-${now.toString(36)}`, questId: QUEST_EVENT.id, submittedAt, hitokoto: view.hitokoto || written.trim(), summary: view.fields.summary.text });
    }
    return submittedAt;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading || off || !login) return;
    const problem = checkHitokoto(hitokoto, max);
    if (problem !== null) {
      setInputError(problem === "empty" ? t("kikakusho.error.empty") : t("kikakusho.error.tooLong", { max }));
      return;
    }
    setInputError(null);
    // 로그인이 곧 만료되면 먼저 다시 로그인해요 (AI 를 부르기 전에)
    if (!isFresh(login.profile, Date.now())) {
      logout();
      setPhase({ kind: "error", text: t("kikakusho.error.login") });
      return;
    }
    setPhase({ kind: "loading", finished: false });
    const controller = new AbortController();
    requestRef.current = controller;
    const timer = setTimeout(() => controller.abort(), KIKAKUSHO_TIMEOUT_MS);
    // 확인 화면이 있으니 preview 로 보내요: 대상인 기획서는 아직 남지 않고 초안 번호(draftId)가 와요
    const outcome = await requestKikakusho(webApiBaseUrl(), hitokoto, login.token, fetchWithSignal(controller.signal), { preview: true });
    clearTimeout(timer);
    // 화면을 떠났으면 그리지 않아요
    if (requestRef.current !== controller) return;
    if (outcome.ok) {
      const view = outcome.value;
      // 대상이고 초안 번호가 왔으면 → 확인 화면. 아니면(대상이 아님 · 옛 서버가 이미 남김) 지금처럼 결과로
      const review = view.eligibility === "ok" && view.draftId !== null;
      const submittedAt = review ? null : finishSubmission(view, hitokoto);
      // 로딩 화면에 「完了！」를 잠깐 보여 준 뒤 결과로 (움직임 줄이기면 바로)
      setPhase({ kind: "loading", finished: true });
      if (!reduced) await sleep(FINISH_MS);
      if (requestRef.current !== controller) return;
      requestRef.current = null;
      setPhase(review ? { kind: "review", view, confirming: false, error: null } : { kind: "done", view, submittedAt });
      return;
    }
    requestRef.current = null;
    if (outcome.failure.kind === "login") logout();
    const message = failureMessage(outcome.failure);
    setPhase({ kind: "error", text: t(message.key, message.params) });
  };

  // 「この内容で応募する」: 확인한 초안을 응모로 남겨요 (AI 는 다시 부르지 않아요)
  const confirm = async () => {
    if (phase.kind !== "review" || phase.confirming || !login) return;
    const { view } = phase;
    if (view.draftId === null) return;
    // 로그인이 곧 만료되면 먼저 다시 로그인해요 (쓰는 칸으로 돌아가요. 한마디는 그대로예요)
    if (!isFresh(login.profile, Date.now())) {
      logout();
      setPhase({ kind: "error", text: t("kikakusho.error.login") });
      return;
    }
    setPhase({ kind: "review", view, confirming: true, error: null });
    const controller = new AbortController();
    requestRef.current = controller;
    const timer = setTimeout(() => controller.abort(), CONFIRM_TIMEOUT_MS);
    const outcome = await confirmKikakusho(webApiBaseUrl(), view.draftId, login.token, fetchWithSignal(controller.signal));
    clearTimeout(timer);
    if (requestRef.current !== controller) return;
    requestRef.current = null;
    if (outcome.ok) {
      const recordedView: KikakushoView = { ...view, recorded: true, draftId: null };
      setPhase({ kind: "done", view: recordedView, submittedAt: finishSubmission(recordedView, hitokoto) });
      return;
    }
    const message = failureMessage(outcome.failure);
    const text = t(message.key, message.params);
    if (outcome.failure.kind === "login") {
      logout();
      setPhase({ kind: "error", text });
    } else if (outcome.failure.kind === "expired") {
      // 초안이 없어졌어요 → 쓰는 칸으로 (한마디는 그대로라 「企画書にする」만 다시 누르면 돼요)
      setPhase({ kind: "error", text });
    } else {
      // 남기지 못했거나 닿지 않았어요 → 같은 화면에서 다시 누를 수 있어요
      setPhase({ kind: "review", view, confirming: false, error: text });
    }
  };

  // 「ひとことを書き直す」: 쓰는 칸으로 돌아가요 (쓴 한마디는 그대로)
  const rewrite = () => {
    if (phase.kind === "review" && phase.confirming) return;
    focusInputRef.current = true;
    setPhase({ kind: "idle" });
  };

  const head = <ScreenHead title={t("kikakusho.title")} back={buildHref(ROUTES.kikakusho)} backLabel={t("event.backToEvent")} side={<Tag tone="info">{t("kikakusho.badge")}</Tag>} />;

  // 대상인 기획서가 나왔으면: 응모 전의 확인 화면 (쓰는 칸 대신)
  if (phase.kind === "review") {
    return (
      <div className="screen">
        {head}
        {closed ? <Banner tone="warning">{t("event.closedWriteNote")}</Banner> : null}
        <Review
          view={phase.view}
          hitokoto={phase.view.hitokoto || hitokoto.trim()}
          confirming={phase.confirming}
          error={phase.error}
          locale={locale}
          onConfirm={() => void confirm()}
          onRewrite={rewrite}
          t={t}
        />
      </div>
    );
  }

  // 응모를 마쳤으면: 「応募完了！」 화면 (쓰는 칸 대신)
  if (phase.kind === "done" && phase.submittedAt !== null) {
    return (
      <div className="screen">
        {head}
        <Submitted view={phase.view} submittedAt={phase.submittedAt} locale={locale} onRetry={() => setPhase({ kind: "idle" })} t={t} />
      </div>
    );
  }

  return (
    <div className="screen">
      {head}
      {closed ? <Banner tone="warning">{t("event.closedWriteNote")}</Banner> : null}
      <p className="muted">{t("kikakusho.lead")}</p>

      <div className="card card--pad stack stack--sm">
        <p className="small muted strong">{t("kikakusho.themeLabel")}</p>
        <p className="strong">{status?.theme ?? KIKAKUSHO_FALLBACK_THEME}</p>
      </div>

      {off ? <Banner tone="warning">{t("kikakusho.error.off")}</Banner> : null}
      {unreachable ? <Banner tone="warning">{t("kikakusho.error.network")}</Banner> : null}
      {/* SNS 앱 안의 브라우저에서는 Google 로그인이 막혀요 → 로그인 전이면 Safari · Chrome 으로 다시 열도록 */}
      {login ? null : <InAppBrowserNotice t={t} />}

      <form className="stack" onSubmit={submit} noValidate>
        <Field label={t("kikakusho.inputLabel")} hint={t("kikakusho.inputHint")} error={inputError} right={<Counter text={`${length}/${max}`} over={length > max} />}>
          {(props) => (
            <textarea
              {...props}
              ref={inputRef}
              className="textarea"
              value={hitokoto}
              onChange={(event) => setHitokoto(event.target.value)}
              placeholder={t("kikakusho.placeholder")}
              readOnly={loading}
              autoComplete="off"
            />
          )}
        </Field>

        {login ? (
          <>
            <div className="row row--between small kikakusho-account">
              <span>{t("kikakusho.loggedInAs", { name: login.profile.name })}</span>
              <button type="button" className="link-more" onClick={logout}>
                {t("kikakusho.logout")}
              </button>
            </div>
            <p className="small muted">{t("kikakusho.privacy")}</p>
            <Button type="submit" block disabled={off || loading} aria-busy={loading || undefined}>
              {loading ? t("kikakusho.loading") : t("kikakusho.submit")}
            </Button>
          </>
        ) : off || unreachable ? null : (
          <div className="card card--pad stack stack--sm kikakusho-login">
            <p className="small strong">{t("kikakusho.loginLead")}</p>
            <div ref={googleButtonRef} className="kikakusho-google" />
            {/* 단추가 나오기 전: 서버에 묻는 중 → Google 의 스크립트를 불러오는 중 */}
            {gis === "idle" ? <LoginLoading label={statusLoaded ? t("kikakusho.loginLoading") : t("kikakusho.connecting")} note={statusLoaded ? null : t("kikakusho.connectingNote")} /> : null}
            {gis === "failed" ? <Banner tone="warning">{t("kikakusho.loginUnavailable")}</Banner> : null}
            <p className="small muted">{t("kikakusho.loginPrivacy")}</p>
            <p className="small muted">{t("kikakusho.privacy")}</p>
          </div>
        )}
      </form>

      <div ref={resultRef} tabIndex={-1} className="kikakusho-result" aria-live="polite">
        {phase.kind === "error" ? <Banner tone="danger">{phase.text}</Banner> : null}
        {phase.kind === "done" ? <KikakushoResult view={phase.view} showLangNote={locale === "ko"} t={t} /> : null}
      </div>

      {/* AI 가 쓰는 동안: 게임의 「Now Loading」 화면 (뒤의 화면은 누를 수 없어요) */}
      {phase.kind === "loading" ? <WritingDialog finished={phase.finished} t={t} /> : null}
    </div>
  );
}
