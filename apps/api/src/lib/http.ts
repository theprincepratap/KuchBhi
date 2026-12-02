/**
 * fetch with a timeout, retries (network errors, 429, 5xx) with exponential backoff that
 * honours Retry-After, and JSON parsing. Every provider uses this.
 */
export class HttpError extends Error {
  constructor(
    public status: number,
    public url: string,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export interface HttpOptions {
  method?: 'GET' | 'POST' | 'HEAD';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
  /** Injected in tests. */
  fetchImpl?: typeof fetch;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Strip query strings with secrets (api_key, apikey) from URLs in errors and logs. */
export const redactUrl = (url: string) => url.replace(/([?&](?:api_?key|token)=)[^&]+/gi, '$1***');

export async function http(url: string, opts: HttpOptions = {}): Promise<Response> {
  const { timeoutMs = 10_000, retries = 2, fetchImpl = fetch } = opts;
  let attempt = 0;
  for (;;) {
    try {
      const res = await fetchImpl(url, {
        method: opts.method ?? 'GET',
        headers: { 'user-agent': 'KuchBhi/0.1 (private media server)', ...opts.headers },
        body: opts.body,
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep(
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter, 10) * 1000
            : backoff(attempt),
        );
        attempt++;
        continue;
      }
      return res;
    } catch (err) {
      if (attempt >= retries) {
        const reason =
          (err as Error).name === 'TimeoutError'
            ? `timed out after ${timeoutMs}ms`
            : (err as Error).message;
        throw new HttpError(0, redactUrl(url), `Request failed (${reason})`);
      }
      await sleep(backoff(attempt));
      attempt++;
    }
  }
}

export async function httpJson<T>(url: string, opts: HttpOptions = {}): Promise<T> {
  const res = await http(url, {
    ...opts,
    headers: { accept: 'application/json', ...opts.headers },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new HttpError(res.status, redactUrl(url), `HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

function backoff(attempt: number) {
  return 300 * 2 ** attempt + Math.random() * 200;
}
