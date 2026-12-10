export function mergeMessages(previous, incoming) {
  const byId = new Map(previous.map(m => [m.id, m]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a,b) => a.at.localeCompare(b.at)).slice(-300);
}
export const dayLabel = new Intl.DateTimeFormat("ko-KR", {timeZone:"Asia/Seoul", month:"long", day:"numeric", weekday:"short"});
export const timeLabel = new Intl.DateTimeFormat("ko-KR", {timeZone:"Asia/Seoul", hour:"numeric", minute:"2-digit"});
export function limitDraft(value) { return Array.from(value).slice(0,500).join(""); }
