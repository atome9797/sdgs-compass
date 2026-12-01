"use client";

// 메시지(스카우트 수신): 열면 읽음 처리, 수락/보류로 답해요. 1:1 채팅은 Phase 2.
// 맨 위에는 퀘스트 응모의 확인 메시지(이 기기에 남긴 것, lib/questNotices.ts) — 응모했는지 여기서 다시 확인해요.
import { Fragment, useMemo, useState } from "react";
import { selectInbox, type InboxItemVM } from "@sdgs-compass/core/selectors";
import { tint } from "@sdgs-compass/core/theme";
import { BrandLogo } from "@/components/BrandLogo";
import { Banner, Button, ButtonLink, Empty, ScreenHead, Tag } from "@/components/ui";
import { type QuestNotice, formatSubmittedAt } from "@/lib/questNotices";
import { ROUTES, buildHref } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { useQuestNotices } from "@/lib/useQuestNotices";

/** 운영팀의 확인 메시지: 「ひとことクエスト #01 の応募を受け付けました」 — 언제 · 어떤 한마디로 응모했는지 */
function NoticeItem({ notice, open, onToggle }: { notice: QuestNotice; open: boolean; onToggle: () => void }) {
  const { t, locale } = useSession();
  const date = formatSubmittedAt(notice.submittedAt, locale);
  return (
    <li className="card inbox-item" data-testid="quest-notice">
      <button type="button" className="inbox-item__head" aria-expanded={open} aria-controls={`notice-${notice.id}`} onClick={onToggle}>
        <BrandLogo className="inbox-item__logo" />
        <span className="grow">
          <span className="inbox-item__title">{t("inbox.notice.title")}</span>
          <br />
          <span className="inbox-item__meta">
            {t("inbox.notice.from")} · {t("inbox.notice.kind")} · {date}
          </span>
        </span>
        {notice.read ? null : <Tag tone="danger">{t("inbox.unread")}</Tag>}
      </button>
      {open ? (
        <div id={`notice-${notice.id}`} className="inbox-item__body stack stack--sm">
          <p>{t("inbox.notice.body", { date })}</p>
          <dl className="kv kv--stack">
            {[
              [t("kikakusho.inputLabel"), notice.hitokoto],
              [t("kikakusho.field.summary"), notice.summary],
            ]
              .filter(([, value]) => value !== "")
              .map(([label, value]) => (
                <Fragment key={label}>
                  <dt>{label}</dt>
                  <dd lang="ja">{value}</dd>
                </Fragment>
              ))}
          </dl>
          <p>{t("event.result")}</p>
          <ButtonLink href={buildHref(ROUTES.kikakusho)} variant="secondary" size="sm">
            {t("event.backToEvent")}
          </ButtonLink>
        </div>
      ) : null}
    </li>
  );
}

function InboxItem({ item, open, onToggle }: { item: InboxItemVM; open: boolean; onToggle: () => void }) {
  const { t, dispatch } = useSession();
  return (
    <li className="card inbox-item">
      <button type="button" className="inbox-item__head" aria-expanded={open} aria-controls={`msg-${item.id}`} onClick={onToggle}>
        <span className="inbox-item__logo" style={{ background: tint(item.companyAccent, 0.18), borderColor: tint(item.companyAccent, 0.5) }} aria-hidden="true">
          {item.companyEmoji}
        </span>
        <span className="grow">
          <span className="inbox-item__title">{item.title}</span>
          <br />
          <span className="inbox-item__meta">
            {item.kindLabel} · {item.dateLabel}
          </span>
        </span>
        {item.unread ? <Tag tone="danger">{t("inbox.unread")}</Tag> : item.statusLabel ? <Tag tone={item.status === "accepted" ? "success" : undefined}>{item.statusLabel}</Tag> : null}
      </button>
      {open ? (
        <div id={`msg-${item.id}`} className="inbox-item__body">
          <p>{item.message}</p>
          {item.canRespond ? (
            <div className="row">
              <Button className="grow" onClick={() => dispatch({ type: "respondScout", scoutId: item.id, response: "accepted" })}>
                {t("inbox.accept")}
              </Button>
              <Button className="grow" variant="secondary" onClick={() => dispatch({ type: "respondScout", scoutId: item.id, response: "declined" })}>
                {t("inbox.decline")}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function MessagesScreen() {
  const { demo, locale, t, dispatch } = useSession();
  const vm = useMemo(() => selectInbox(demo, locale), [demo, locale]);
  const { notices, markRead } = useQuestNotices();
  const [openId, setOpenId] = useState<string | null>(null);

  const toggleNotice = (notice: QuestNotice) => {
    const opening = openId !== notice.id;
    setOpenId(opening ? notice.id : null);
    if (opening && !notice.read) markRead(notice.id);
  };

  const toggle = (item: InboxItemVM) => {
    const opening = openId !== item.id;
    setOpenId(opening ? item.id : null);
    if (opening && item.unread) dispatch({ type: "markScoutRead", scoutId: item.id });
  };

  return (
    <div className="screen">
      <ScreenHead title={t("inbox.title")} />
      {vm.items.length === 0 && notices.length === 0 ? (
        <Empty>{t("inbox.empty")}</Empty>
      ) : (
        <ul className="card-list">
          {notices.map((notice) => (
            <NoticeItem key={notice.id} notice={notice} open={openId === notice.id} onToggle={() => toggleNotice(notice)} />
          ))}
          {vm.items.map((item) => (
            <InboxItem key={item.id} item={item} open={openId === item.id} onToggle={() => toggle(item)} />
          ))}
        </ul>
      )}
      <Banner tone="info" icon="💬">
        {t("inbox.phase2")}
      </Banner>
    </div>
  );
}
