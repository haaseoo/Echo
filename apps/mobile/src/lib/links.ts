/**
 * 메모 본문에서 찾는 링크 모양. 링크는 검토에서 막지 않으므로(2026-12-04),
 * 누르면 바로 열지 않고 어디로 가는지 먼저 보여 줍니다 (피싱 방지).
 */
const URL_PATTERN =
  /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|kr|io|me|ly|co|xyz|site|link|app|gg)\b\S*/gi;

/** 문장 끝 마침표·괄호는 주소에서 뺍니다. */
function trimTrailing(raw: string) {
  return raw.replace(/[.,!?)\]}'"…]+$/, '');
}

function toHref(raw: string) {
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

/** 주소를 앞(스킴) · 도메인 · 나머지로 나눠 도메인만 굵게 보여 줍니다. */
export function splitUrl(href: string) {
  const match = /^(https?:\/\/)([^/?#]+)(.*)$/i.exec(href);
  return match ? { scheme: match[1], host: match[2], rest: match[3] } : null;
}

type Part = { text: string; href?: string };

export function splitLinks(body: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const match of body.matchAll(URL_PATTERN)) {
    const raw = trimTrailing(match[0]);
    if (!raw) continue;
    const start = match.index;
    if (start > last) parts.push({ text: body.slice(last, start) });
    parts.push({ text: raw, href: toHref(raw) });
    last = start + raw.length;
  }
  if (last < body.length) parts.push({ text: body.slice(last) });
  return parts;
}
