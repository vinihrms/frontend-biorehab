import type { Session } from "../domain/types";

const SESSION_KEY = "rehabdata.session";
export const UNAUTHORIZED_EVENT = "rehabdata:unauthorized";

export function readSession(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (
      typeof s?.token === "string" &&
      typeof s?.user?.id === "number" &&
      typeof s?.user?.isAdmin === "boolean"
    ) {
      return {
        ...s,
        user: {
          ...s.user,
          canCreateStudy: Boolean(s.user.canCreateStudy),
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function storeSession(session: Session | null) {
  if (session) {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        ...session,
        user: {
          ...session.user,
          canCreateStudy: Boolean(session.user.canCreateStudy),
        },
      }),
    );
  } else {
    sessionStorage.removeItem(SESSION_KEY);
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { field: string; message: string }[],
  ) {
    super(message);
  }
}

const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const useAuthCookie = import.meta.env.VITE_USE_AUTH_COOKIE === "true";

export async function notifyServerLogout(token?: string | null): Promise<void> {
  if (!token && !useAuthCookie) return;
  try {
    await fetch(`${base}/auth/logout`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      ...(useAuthCookie ? { credentials: "include" as const } : {}),
    });
  } catch {
    // Best-effort revocation; local session is always cleared immediately.
  }
}

export function extractFilename(disposition?: string | null): string | null {
  if (!disposition) return null;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const basicMatch = disposition.match(/filename="?([^";]+)"?/i);
  return basicMatch?.[1]?.trim() || null;
}

export async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
    public?: boolean;
    download?: boolean;
    onHeaders?: (headers: Headers) => void;
  } = {},
): Promise<T> {
  const token = options.public ? undefined : readSession()?.token;
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: options.method || "GET",
      headers: {
        ...(options.body !== undefined && !isFormData
          ? { "Content-Type": "application/json" }
          : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body:
        options.body === undefined
          ? undefined
          : isFormData
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: options.signal,
      ...(useAuthCookie ? { credentials: "include" as const } : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Não foi possível conectar. Verifique a conexão e tente novamente.",
    );
  }
  if (response.status === 401 && token && token === readSession()?.token) {
    storeSession(null);
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  options.onHeaders?.(response.headers);
  const contentType = response.headers.get("content-type") || "";
  if (
    options.download &&
    response.ok &&
    (contentType.includes("text/csv") ||
      contentType.includes(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ) ||
      !contentType.includes("application/json"))
  ) {
    return (await response.blob()) as T;
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success !== true) {
    throw new ApiError(
      response.status,
      data?.error?.code || "HTTP_ERROR",
      data?.error?.message ||
        (response.status >= 500
          ? "O serviço está indisponível. Tente novamente em instantes."
          : "Não foi possível concluir a solicitação."),
      data?.error?.details,
    );
  }
  return data.data as T;
}

export interface StudyExportRequest {
  formato: "xlsx" | "csv";
  separadorCsv?: ";" | ",";
  layout?: "long" | "wide";
  formatoMultiEscolha?: "concatenado" | "binario";
  incluirParticipantes?: boolean;
  incluirDataNascimento?: boolean;
  incluirGrupo?: boolean;
  incluirVisitas?: number[];
  incluirVariaveis?: number[];
}

export async function downloadStudy(id: number, body: StudyExportRequest) {
  let headerFilename: string | null = null;
  let sha256: string | null = null;
  const blob = await request<Blob>(`/estudos/${id}/exportar`, {
    method: "POST",
    body,
    download: true,
    onHeaders: (headers) => {
      headerFilename = extractFilename(headers.get("content-disposition"));
      sha256 = headers.get("x-export-sha256");
    },
  });
  if (!blob.size)
    throw new ApiError(
      200,
      "EMPTY_EXPORT",
      "Não há dados para exportar com essa seleção.",
    );
  const ext = body.formato === "xlsx" ? "xlsx" : "csv";
  const layout = body.layout || "long";
  const finalFilename = headerFilename || `estudo-${id}-${layout}.${ext}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = finalFilename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename: finalFilename, sha256 };
}

export async function downloadImportTemplate(
  studyId: number,
  layout: "long" | "wide" = "long",
) {
  let headerFilename: string | null = null;
  const blob = await request<Blob>(
    `/estudos/${studyId}/importacao/modelo?layout=${layout}`,
    {
      method: "GET",
      download: true,
      onHeaders: (headers) => {
        headerFilename = extractFilename(headers.get("content-disposition"));
      },
    },
  );
  const finalFilename =
    headerFilename || `modelo-importacao-estudo-${studyId}-${layout}.xlsx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = finalFilename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename: finalFilename };
}
