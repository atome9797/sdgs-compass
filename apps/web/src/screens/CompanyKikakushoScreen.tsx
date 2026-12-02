"use client";

// 기업용 「企画書と根拠レポート」(/b2b/kikakusho/, 실데이터): 접속 코드로 운영 서버의 기업용 주소(GET /v1/company/kikakusho)를 불러요.
// - 목록: 퀘스트로 모인 대상(ok) 기획서를 새것부터, 근거의 강도 · 조사 상태와 함께
// - 상세(?id=): 기획서 6칸 + AI(Claude + 웹 검색)가 쓴 근거 보고서 · 출처
// 응모자의 이름 · 메일은 서버가 보내지 않아요(「応募者 A1B2C3」 표시만). 응모자 화면에는 이 보고서가 나오지 않아요.
// 보고서의 글은 HTML 로 넣지 않고 블록(제목 · 항목 · 문단 · 출처 번호)으로만 그려요. 출처 링크는 새 탭(noopener · noreferrer).
// 접속 코드는 이 탭에서만 기억해요 (lib/companyCode.ts).
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  COMPANY_PAGE_SIZE,
  COMPANY_TIMEOUT_MS,
  RESEARCH_STATUS_KEYS,
  RESEARCH_STATUS_NOTE_KEYS,
  RESEARCH_STRENGTH_KEYS,
  companyFailureMessage,
  fetchCompanyEntry,
  fetchCompanyList,
  normalizeAccessCode,
  parseReport,
  type CompanyEntryItem,
  type CompanyEntryView,
  type CompanyFailure,
  type CompanyList,
  type CompanyOutcome,
  type ReportInline,
  type ResearchSourceView,
  type ResearchStatus,
  type ResearchStrength,
} from "@sdgs-compass/core/companyKikakusho";
import { KIKAKUSHO_FIELD_KEYS, KIKAKUSHO_FIELD_LABEL_KEYS, hasAddedMark } from "@sdgs-compass/core/kikakusho";
import type { TFunction } from "@sdgs-compass/core/messages";
import { KikakushoFieldText } from "@/components/KikakushoFieldText";
import { Banner, Button, Empty, Field, ScreenHead, Tag } from "@/components/ui";
import { clearCompanyCode, formatJst, loadCompanyCode, saveCompanyCode } from "@/lib/companyCode";
import { browserSessionStorage } from "@/lib/googleLogin";
import { fetchWithSignal, webApiBaseUrl } from "@/lib/kikakushoApi";
import { buildHref, companyKikakushoHref, ROUTES } from "@/lib/routes";
import { useSession } from "@/lib/session";

type Load<T> = { readonly kind: "loading" } | { readonly kind: "ok"; readonly value: T } | { readonly kind: "error"; readonly failure: CompanyFailure };

const STRENGTH_TONE: Readonly<Record<ResearchStrength, "success" | "info" | "warning">> = { strong: "success", medium: "info", weak: "warning" };

/** 시간 제한을 걸어 한 번 불러요. 화면을 떠나면(signal) 결과를 버려요 */
async function withTimeout<T>(signal: AbortSignal, run: (fetchSignal: AbortSignal) => Promise<CompanyOutcome<T>>): Promise<CompanyOutcome<T> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), COMPANY_TIMEOUT_MS);
  const stop = () => controller.abort();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const outcome = await run(controller.signal);
    return signal.aborted ? null : outcome;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

function StatusTags({ status, strength, t }: { status: ResearchStatus; strength: ResearchStrength | null; t: TFunction }) {
  if (status === "done") return strength ? <Tag tone={STRENGTH_TONE[strength]}>{t(RESEARCH_STRENGTH_KEYS[strength])}</Tag> : <Tag tone="success">{t(RESEARCH_STATUS_KEYS.done)}</Tag>;
  const tone = status === "running" ? "info" : status === "failed" ? "danger" : undefined;
  return <Tag tone={tone}>{t(RESEARCH_STATUS_KEYS[status])}</Tag>;
}

function ErrorBanner({ failure, t }: { failure: CompanyFailure; t: TFunction }) {
  const message = companyFailureMessage(failure);
  return <Banner tone={failure.kind === "not_found" ? "warning" : "danger"}>{t(message.key, message.params)}</Banner>;
}

function CodeForm({ error, onCode, t }: { error: string | null; onCode: (code: string) => void; t: TFunction }) {
  const [draft, setDraft] = useState("");
  const [empty, setEmpty] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeAccessCode(draft);
    if (code === null) {
      setEmpty(true);
      return;
    }
    onCode(code);
  };
  return (
    <form className="card card--pad stack" onSubmit={submit} noValidate>
      <Field label={t("company.codeLabel")} hint={t("company.codeHint")} error={empty ? t("company.codeEmpty") : error}>
        {(props) => (
          <input
            {...props}
            className="input"
            type="password"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setEmpty(false);
            }}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        )}
      </Field>
      <Button type="submit" block>
        {t("company.codeSubmit")}
      </Button>
    </form>
  );
}

function EntryCard({ item, t }: { item: CompanyEntryItem; t: TFunction }) {
  return (
    <li className="card card--pad stack stack--sm company-item">
      <div className="row row--between small muted">
        <span>{t("company.entrant", { id: item.entrant })}</span>
        <span>{t("company.received", { date: formatJst(item.createdAt) })}</span>
      </div>
      <Link href={companyKikakushoHref(item.id)} className="company-item__title" lang="ja">
        {item.summary || item.hitokoto}
      </Link>
      {item.summary ? (
        <p className="small muted" lang="ja">
          {t("company.hitokotoLabel")}：{item.hitokoto}
        </p>
      ) : null}
      <div className="row row--between">
        <StatusTags status={item.status} strength={item.strength} t={t} />
        <Link href={companyKikakushoHref(item.id)} className="link-more">
          {t("company.open")} ›
        </Link>
      </div>
    </li>
  );
}

function EntryList({ code, onCodeRejected, t }: { code: string; onCodeRejected: () => void; t: TFunction }) {
  const [load, setLoad] = useState<Load<CompanyList>>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [more, setMore] = useState<"idle" | "loading" | CompanyFailure>("idle");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const outcome = await withTimeout(controller.signal, (signal) => fetchCompanyList(webApiBaseUrl(), code, fetchWithSignal(signal)));
      if (outcome === null) return;
      if (!outcome.ok && outcome.failure.kind === "code") {
        onCodeRejected();
        return;
      }
      setLoad(outcome.ok ? { kind: "ok", value: outcome.value } : { kind: "error", failure: outcome.failure });
    })();
    return () => controller.abort();
  }, [code, reload, onCodeRejected]);

  const refresh = () => {
    setLoad({ kind: "loading" });
    setMore("idle");
    setReload((n) => n + 1);
  };

  const loadMore = async () => {
    if (load.kind !== "ok") return;
    setMore("loading");
    const controller = new AbortController();
    const outcome = await withTimeout(controller.signal, (signal) =>
      fetchCompanyList(webApiBaseUrl(), code, fetchWithSignal(signal), { offset: load.value.items.length, limit: COMPANY_PAGE_SIZE }),
    );
    if (outcome === null) return;
    if (!outcome.ok) {
      if (outcome.failure.kind === "code") onCodeRejected();
      setMore(outcome.failure);
      return;
    }
    // 그 사이에 새 기획서가 들어와 밀린 것은 빼요
    const seen = new Set(load.value.items.map((item) => item.id));
    setLoad({ kind: "ok", value: { ...outcome.value, items: [...load.value.items, ...outcome.value.items.filter((item) => !seen.has(item.id))] } });
    setMore("idle");
  };

  if (load.kind === "loading") return <p className="muted">{t("company.loading")}</p>;
  if (load.kind === "error") {
    return (
      <div className="stack">
        <ErrorBanner failure={load.failure} t={t} />
        <Button variant="secondary" onClick={refresh}>
          {t("company.reload")}
        </Button>
      </div>
    );
  }
  const list = load.value;
  return (
    <div className="stack">
      <div className="row row--between">
        <p className="strong">{t("company.counts", { entries: list.counts.entries, researched: list.counts.researched })}</p>
        <button type="button" className="link-more" onClick={refresh}>
          {t("company.reload")}
        </button>
      </div>
      {list.items.length === 0 ? (
        <Empty>{t("company.empty")}</Empty>
      ) : (
        <ul className="card-list">
          {list.items.map((item) => (
            <EntryCard key={item.id} item={item} t={t} />
          ))}
        </ul>
      )}
      {typeof more === "object" ? <ErrorBanner failure={more} t={t} /> : null}
      {list.hasMore ? (
        <Button variant="secondary" block onClick={loadMore} disabled={more === "loading"} aria-busy={more === "loading" || undefined}>
          {more === "loading" ? t("company.loading") : t("company.more")}
        </Button>
      ) : null}
    </div>
  );
}

function Inlines({ inlines, t }: { inlines: readonly ReportInline[]; t: TFunction }) {
  return (
    <>
      {inlines.map((inline, index) =>
        inline.type === "text" ? (
          <Fragment key={index}>{inline.text}</Fragment>
        ) : (
          <sup key={index} className="company-cite">
            <a href={`#source-${inline.n}`} aria-label={`${t("company.sources")} ${inline.n}`}>
              [{inline.n}]
            </a>
          </sup>
        ),
      )}
    </>
  );
}

/** 보고서: 제목 · 항목(이웃한 것은 한 목록) · 문단. 강도 줄은 위의 표시로 대신해요 */
function Report({ report, sources, hasStrength, t }: { report: string; sources: readonly ResearchSourceView[]; hasStrength: boolean; t: TFunction }) {
  const blocks = parseReport(
    report,
    sources.map((source) => source.n),
    { dropStrengthLine: hasStrength },
  );
  const out: ReactNode[] = [];
  let items: ReactNode[] = [];
  const flush = (key: string) => {
    if (items.length === 0) return;
    out.push(<ul key={key}>{items}</ul>);
    items = [];
  };
  blocks.forEach((block, index) => {
    if (block.type === "item") {
      items.push(
        <li key={index}>
          <Inlines inlines={block.inlines} t={t} />
        </li>,
      );
      return;
    }
    flush(`list-${index}`);
    out.push(
      block.type === "heading" ? (
        <h3 key={index}>
          <Inlines inlines={block.inlines} t={t} />
        </h3>
      ) : (
        <p key={index}>
          <Inlines inlines={block.inlines} t={t} />
        </p>
      ),
    );
  });
  flush("list-end");
  return (
    <div className="company-report" lang="ja">
      {out}
    </div>
  );
}

function EntryDetail({ code, id, onCodeRejected, t, showLangNote }: { code: string; id: string; onCodeRejected: () => void; t: TFunction; showLangNote: boolean }) {
  const [load, setLoad] = useState<Load<CompanyEntryView>>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const outcome = await withTimeout(controller.signal, (signal) => fetchCompanyEntry(webApiBaseUrl(), code, id, fetchWithSignal(signal)));
      if (outcome === null) return;
      if (!outcome.ok && outcome.failure.kind === "code") {
        onCodeRejected();
        return;
      }
      setLoad(outcome.ok ? { kind: "ok", value: outcome.value } : { kind: "error", failure: outcome.failure });
    })();
    return () => controller.abort();
  }, [code, id, onCodeRejected]);

  if (load.kind === "loading") return <p className="muted">{t("company.loading")}</p>;
  if (load.kind === "error") return <ErrorBanner failure={load.failure} t={t} />;
  const entry = load.value;
  const hasAdded = hasAddedMark(entry.fields);

  return (
    <div className="stack">
      <div className="row row--between small muted">
        <span>{t("company.entrant", { id: entry.entrant })}</span>
        <span>{t("company.received", { date: formatJst(entry.createdAt) })}</span>
      </div>

      <section className="card card--pad stack" aria-labelledby="company-kikakusho-title">
        <h2 id="company-kikakusho-title" className="section__title">
          {t("company.kikakushoTitle")}
        </h2>
        <dl className="kv kv--stack kikakusho-fields">
          <dt>{t("company.themeLabel")}</dt>
          <dd lang="ja">{entry.theme}</dd>
          <dt>{t("company.hitokotoLabel")}</dt>
          <dd lang="ja">{entry.hitokoto}</dd>
          {KIKAKUSHO_FIELD_KEYS.map((key) => (
            <Fragment key={key}>
              <dt className="kikakusho-field__label">
                {t(KIKAKUSHO_FIELD_LABEL_KEYS[key])}
                {/* 응모자가 확인 화면에서 AI 의 초안을 직접 고친 칸 */}
                {entry.edited.includes(key) ? <Tag tone="success">{t("company.edited")}</Tag> : null}
              </dt>
              <dd lang="ja">
                <KikakushoFieldText field={entry.fields[key]} addedLabel={t("kikakusho.added")} />
              </dd>
            </Fragment>
          ))}
        </dl>
        {entry.edited.length > 0 ? <p className="small muted">{t("company.editedNote")}</p> : null}
        {hasAdded ? <p className="small muted">{t("company.addedNote")}</p> : null}
      </section>

      <section className="card card--pad stack" aria-labelledby="company-report-title">
        <div className="row row--between">
          <h2 id="company-report-title" className="section__title">
            {t("company.reportTitle")}
          </h2>
          <StatusTags status={entry.status} strength={entry.strength} t={t} />
        </div>
        {entry.status === "done" && entry.report ? (
          <>
            <Banner tone="info">{t("company.reportNote")}</Banner>
            {showLangNote ? <p className="small muted">{t("company.reportLangNote")}</p> : null}
            <Report report={entry.report} sources={entry.sources} hasStrength={entry.strength !== null} t={t} />
            {entry.strength ? <p className="small muted">{t("company.strengthNote")}</p> : null}
            {entry.sources.length > 0 ? (
              <div className="stack stack--sm">
                <h3 className="strong">{t("company.sources")}</h3>
                <ul className="company-sources">
                  {entry.sources.map((source) => (
                    <li key={source.n} id={`source-${source.n}`}>
                      <span className="company-sources__n">[{source.n}]</span>
                      <a href={source.url} target="_blank" rel="noopener noreferrer">
                        {source.title}
                      </a>
                      <span className="small muted"> {source.host}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="small muted">
              {t("company.searches", { count: entry.searches })} · {t("company.finishedAt", { date: formatJst(entry.finishedAt) })}
            </p>
          </>
        ) : (
          <p className="small muted">{t(RESEARCH_STATUS_NOTE_KEYS[entry.status === "done" ? "failed" : entry.status])}</p>
        )}
      </section>
    </div>
  );
}

export function CompanyKikakushoScreen() {
  const { locale, t } = useSession();
  const id = useSearchParams().get("id");
  const [code, setCode] = useState<string | null>(() => loadCompanyCode(browserSessionStorage()));
  const [rejected, setRejected] = useState(false);

  const acceptCode = (next: string) => {
    saveCompanyCode(browserSessionStorage(), next);
    setRejected(false);
    setCode(next);
  };
  const forget = () => {
    clearCompanyCode(browserSessionStorage());
    setRejected(false);
    setCode(null);
  };
  // 서버가 코드를 받지 않았어요 (바뀌었거나 틀림): 지우고 다시 물어봐요
  const onCodeRejected = useCallback(() => {
    clearCompanyCode(browserSessionStorage());
    setRejected(true);
    setCode(null);
  }, []);

  return (
    <div className="screen">
      <ScreenHead
        title={t("company.title")}
        back={id ? companyKikakushoHref() : buildHref(ROUTES.b2b)}
        backLabel={id ? t("company.backToList") : t("common.back")}
        side={<Tag tone="info">{t("company.badge")}</Tag>}
      />
      {id ? null : <p className="muted">{t("company.lead")}</p>}
      {code === null ? (
        <CodeForm error={rejected ? t("company.error.code") : null} onCode={acceptCode} t={t} />
      ) : (
        <>
          {id ? (
            <EntryDetail key={`${code}:${id}`} code={code} id={id} onCodeRejected={onCodeRejected} t={t} showLangNote={locale === "ko"} />
          ) : (
            <EntryList key={code} code={code} onCodeRejected={onCodeRejected} t={t} />
          )}
          <div className="row row--between small">
            {id ? (
              <Link href={companyKikakushoHref()} className="link-more">
                ‹ {t("company.backToList")}
              </Link>
            ) : (
              <span />
            )}
            <button type="button" className="link-more company-logout" onClick={forget}>
              {t("company.logout")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
