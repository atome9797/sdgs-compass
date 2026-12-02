// 기획서의 한 칸을 그려요: 한마디에서 읽은 문장 + AI 가 보탠 문장(문장마다 「AIが足した案」 표시).
// 본인이 확인 화면에서 고친 칸은 보탠 문장이 따로 없고, 남겨 둔 「（AIが足した案）」가 글 안에 있어요 → 같은 표시로 바꿔 그려요.
// 응모자의 확인 · 응모 완료 화면(KikakushoScreen)과 기업용 화면(CompanyKikakushoScreen)이 같이 써요.
import { Fragment } from "react";
import { KIKAKUSHO_ADDED_MARK, type KikakushoFieldView } from "@sdgs-compass/core/kikakusho";

export function KikakushoFieldText({ field, addedLabel }: { field: KikakushoFieldView; addedLabel: string }) {
  const parts = field.text.split(KIKAKUSHO_ADDED_MARK);
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={`text-${index}`}>
          {part}
          {index < parts.length - 1 ? <span className="tag tag--warning kikakusho-mark">{addedLabel}</span> : null}
        </Fragment>
      ))}
      {field.added.map((sentence, index) => (
        <span key={`${index}-${sentence}`} className="kikakusho-added">
          {sentence}
          <span className="tag tag--warning">{addedLabel}</span>
        </span>
      ))}
    </>
  );
}
