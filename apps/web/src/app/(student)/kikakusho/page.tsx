import { eventShareMetadata } from "@/lib/eventShare";
import { EventScreen } from "@/screens/EventScreen";

// 링크 미리보기(LINE · X): lib/eventShare.ts
export const metadata = eventShareMetadata();

export default function Page() {
  return <EventScreen />;
}
