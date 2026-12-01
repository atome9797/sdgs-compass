"use client";

// 한마디 → 기획서(/kikakusho/write/)에서 기다리는 동안의 표시 — 작은 글자 대신 눈에 띄게.
// - WritingDialog: AI 가 기획서를 쓰는 동안 게임의 「Now Loading」 화면처럼 — 의뢰 창 모양(#37) · 칸칸이 차는 막대 · 하나씩 켜지는 단계 · TIPS.
//   브라우저의 <dialog>(showModal) 라서 뒤의 화면은 누를 수 없고, Esc 로 닫히지 않아요(요청은 그대로 가요). 답이 오면 「完了！」.
// - LoginLoading: Google 로그인 단추가 나올 자리에, 단추 크기의 반짝이는 칸 + 돌아가는 나침반 + 지금 하는 일.
// 계산은 lib/kikakushoLoading.ts. 움직임 줄이기(prefers-reduced-motion)면 흔들림 · 반짝임을 끄고, 막대와 글자만 바뀌어요.
import { useEffect, useRef, useState } from "react";
import { compassOnly } from "@sdgs-compass/core/brand";
import type { TFunction } from "@sdgs-compass/core/messages";
import { pngDataUri } from "@sdgs-compass/core/png";
import { BAR_CELLS, SLOW_MS, WRITING_STEP_KEYS, WRITING_TIP_KEYS, filledCells, tipIndex, writingProgress, writingStep } from "@/lib/kikakushoLoading";

const COMPASS_URI = pngDataUri(compassOnly(), 2);
/** 막대 · 단계를 다시 그리는 간격 */
const TICK_MS = 250;

/** 픽셀 나침반 (바탕 없음) — 로딩 화면 · 로그인 자리 · 응모 완료 화면 */
export function Compass({ className }: { className: string }) {
  return <span className={`brand-logo ${className}`} aria-hidden="true" style={{ backgroundImage: `url("${COMPASS_URI}")` }} />;
}

export function WritingDialog({ finished, t }: { finished: boolean; t: TFunction }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  // 열 때마다 다른 TIPS 부터
  const [tipOffset] = useState(() => Math.floor(Math.random() * WRITING_TIP_KEYS.length));

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (finished) return;
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, [finished]);

  const elapsed = now - start;
  const progress = writingProgress(elapsed, finished);
  const cells = filledCells(progress);
  const step = writingStep(progress);
  const total = WRITING_STEP_KEYS.length;
  const tip = WRITING_TIP_KEYS[tipIndex(elapsed, tipOffset, WRITING_TIP_KEYS.length)];
  const stepLabel = finished ? t("kikakusho.writing.done") : t(WRITING_STEP_KEYS[step]);

  return (
    <dialog
      ref={ref}
      className="writing"
      aria-labelledby="writing-title"
      data-finished={finished || undefined}
      data-testid="writing-dialog"
      // 기다리는 중에는 닫히지 않아요 (답이 오면 저절로 닫혀요)
      onCancel={(event) => event.preventDefault()}
    >
      <div className="rpg-window writing__window">
        <Compass className="writing__emblem" />
        {finished ? null : (
          <p className="writing__kicker" aria-hidden="true">
            {t("kikakusho.writing.kicker")}
            <span className="writing__dots" />
          </p>
        )}
        <h2 id="writing-title" className="writing__title">
          {finished ? t("kikakusho.writing.done") : t("kikakusho.writing.title")}
        </h2>

        <div
          className="writing__bar"
          role="progressbar"
          aria-labelledby="writing-title"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          aria-valuetext={t("kikakusho.writing.progress", { step: finished ? total : step + 1, total, label: stepLabel })}
        >
          {Array.from({ length: BAR_CELLS }, (_, index) => (
            <span key={index} className="writing__cell" data-on={index < cells || undefined} data-head={(!finished && index === cells - 1) || undefined} />
          ))}
        </div>

        <ol className="writing__steps">
          {WRITING_STEP_KEYS.map((key, index) => {
            const state = finished || index < step ? "done" : index === step ? "now" : "next";
            return (
              <li key={key} data-state={state}>
                <span className="writing__mark" aria-hidden="true">
                  {state === "done" ? "✓" : state === "now" ? "▶" : "・"}
                </span>
                <span>{t(key)}</span>
              </li>
            );
          })}
        </ol>

        {/* 읽어 주는 도구에는 단계가 바뀔 때만 알려요 (TIPS 는 알리지 않아요) */}
        <p className="sr-only" role="status">
          {stepLabel}
        </p>

        <div className="writing__tips" aria-hidden="true">
          <span className="writing__tips-label">{t("kikakusho.writing.tipLabel")}</span>
          <p key={tip} className="writing__tip">
            {t(tip)}
          </p>
        </div>

        {finished ? null : <p className="writing__note">{elapsed >= SLOW_MS ? t("kikakusho.writing.slow") : t("kikakusho.writing.estimate")}</p>}
      </div>
    </dialog>
  );
}

/** Google 로그인 단추가 나올 자리의 표시 (단추와 같은 크기) */
export function LoginLoading({ label, note }: { label: string; note?: string | null }) {
  return (
    <div className="login-loading" role="status" data-testid="login-loading">
      <span className="login-loading__pill">
        <Compass className="login-loading__icon" />
        <span className="login-loading__label">{label}</span>
      </span>
      {note ? <span className="login-loading__note">{note}</span> : null}
    </div>
  );
}
