// Google 로그인(Sign in with Google): 스크립트 불러오기 · 받은 ID 토큰을 (표시용으로) 풀어 보기 · 탭이 닫힐 때까지만 기억하기.
// ID 토큰의 확인(서명 · 받는 쪽 · 만료)은 서버가 해요 — 여기서 푸는 것은 「〇〇さんとしてログイン中」를 보여 주고, 만료가 가까운지 보려는 것뿐이에요.
// 토큰은 sessionStorage 에만 둬요: 탭을 닫으면 사라져요 (빠르게 쓰고 나가는 화면이라).
// https://developers.google.com/identity/gsi/web/guides/display-button

export const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const STORAGE_KEY = "sdgs-compass:google-login:v1";
const LOAD_TIMEOUT_MS = 10_000;

/** 화면에 보여 줄 것만 */
export interface LoginProfile {
  readonly name: string;
  readonly email: string;
  /** 만료 시각 (초) */
  readonly exp: number;
}

export interface GoogleLogin {
  readonly token: string;
  readonly profile: LoginProfile;
}

/** GIS 의 google.accounts.id 중 이 화면이 쓰는 것 */
export interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: "signin" | "signup" | "use";
    use_fedcm_for_prompt?: boolean;
    itp_support?: boolean;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: { type?: "standard" | "icon"; theme?: "outline" | "filled_blue" | "filled_black"; size?: "large" | "medium" | "small"; text?: "signin_with" | "signup_with" | "continue_with" | "signin"; shape?: "rectangular" | "pill" | "circle" | "square"; logo_alignment?: "left" | "center"; width?: number; locale?: string },
  ): void;
  prompt(): void;
  disableAutoSelect(): void;
  cancel(): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleAccountsId } };
  }
}

function base64UrlDecode(part: string): string {
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** ID 토큰(JWT)의 가운데 부분을 풀어서 이름 · 메일 · 만료를 꺼내요. 모양이 틀리면 null (서명은 서버가 확인해요) */
export function decodeIdToken(token: string): LoginProfile | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return null;
  try {
    const payload: unknown = JSON.parse(base64UrlDecode(parts[1]));
    if (typeof payload !== "object" || payload === null) return null;
    const record = payload as Record<string, unknown>;
    const email = typeof record.email === "string" ? record.email : "";
    const exp = typeof record.exp === "number" ? record.exp : 0;
    if (!email.includes("@") || exp <= 0) return null;
    const rawName = typeof record.name === "string" ? record.name.trim() : "";
    return { name: rawName || email.slice(0, email.indexOf("@")), email, exp };
  } catch {
    return null;
  }
}

/** 아직 쓸 수 있는지 (만료 1분 전부터는 다시 로그인해요) */
export function isFresh(profile: LoginProfile, nowMs: number, marginSec = 60): boolean {
  return profile.exp - marginSec > nowMs / 1000;
}

/** 이 탭에서 로그인해 둔 것. 없거나 지났으면 null (지난 것은 지워요) */
export function loadLogin(storage: Pick<Storage, "getItem" | "removeItem"> | null, nowMs: number): GoogleLogin | null {
  if (!storage) return null;
  try {
    const token = storage.getItem(STORAGE_KEY);
    if (!token) return null;
    const profile = decodeIdToken(token);
    if (profile && isFresh(profile, nowMs)) return { token, profile };
    storage.removeItem(STORAGE_KEY);
  } catch {
    // 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등)는 기억하지 않아요
  }
  return null;
}

export function saveLogin(storage: Pick<Storage, "setItem"> | null, token: string): void {
  try {
    storage?.setItem(STORAGE_KEY, token);
  } catch {
    // 기억하지 못해도 이 화면에서는 그대로 써요
  }
}

export function clearLogin(storage: Pick<Storage, "removeItem"> | null): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // 무시해요
  }
}

/** 브라우저의 sessionStorage (없거나 막혀 있으면 null) */
export function browserSessionStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

let loading: Promise<GoogleAccountsId> | null = null;

/** Google 의 로그인 스크립트를 한 번만 불러요. 10초 안에 안 되면 실패 (다음에 다시 시도해요) */
export function loadGoogleIdentity(): Promise<GoogleAccountsId> {
  const ready = window.google?.accounts?.id;
  if (ready) return Promise.resolve(ready);
  if (loading) return loading;
  loading = new Promise<GoogleAccountsId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    const timer = window.setTimeout(() => fail(new Error("google identity script timed out")), LOAD_TIMEOUT_MS);
    function fail(error: Error) {
      window.clearTimeout(timer);
      script.remove();
      loading = null;
      reject(error);
    }
    script.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) {
        window.clearTimeout(timer);
        resolve(id);
      } else {
        fail(new Error("google identity script loaded without accounts.id"));
      }
    };
    script.onerror = () => fail(new Error("google identity script failed to load"));
    document.head.appendChild(script);
  });
  return loading;
}
