import { useState } from "react";
import { lectureBooks } from "../../domain/bookDrawer.mjs";
import { collectTaskVideoIds } from "../../domain/videoMatch.jsx";
import { UI, TAP } from "../../theme/tokens.jsx";
import { TrackedYoutubePlayer } from "../video/TrackedYoutubePlayer.jsx";

function Cover({urls}) {
  const [index, next] = useState(0);
  return <span aria-hidden="true" className="drawer-cover">
    {urls[index] ? <img key={urls[index]} alt="" loading="lazy" decoding="async"
      referrerPolicy="no-referrer" src={urls[index]} onError={() => next(index + 1)}/> : "강의"}
  </span>;
}

export function renderVideosTab(C) {
  const { allTaskItems, lastVideoSaveStatus, pendingVideoCount, selectedVideoBook, setSelectedVideoBook, studentVideos, toggleVideo, videosFeaturedId, viewingVideo } = C;
          const groups = lectureBooks(studentVideos, C.drawer);
          const all = selectedVideoBook === "__all__";
          const chosen = groups.get(selectedVideoBook);
          const visibleVideos = all ? studentVideos : chosen?.videos;
          const choose = key => {
            if (viewingVideo) toggleVideo(viewingVideo); // 기존 닫기 경로로 시청 기록 저장
            setSelectedVideoBook(key);
            window.scrollTo({ top:0, behavior:"auto" });
          };
          // ─── 대표 강의 = 홈과 같은 규칙(buildVideoPickerV2: 오늘 숙제 "수강" 강의 → 없으면 최근 본 강의) ───
          // [108차수] 대표 강의 = 탭에 들어올 때 고정한 영상(videosFeaturedId). 시청 기록이 바뀌어도 여기서는 다시 계산하지 않는다.
          const taskIds = collectTaskVideoIds(allTaskItems, studentVideos);   // "오늘 숙제" 배지는 실제 매칭에만
          const featured = !visibleVideos && videosFeaturedId ? (studentVideos.find(v => v.id === videosFeaturedId) || null) : null;
          const featuredKind = featured ? (taskIds.has(featured.id) ? "task" : "resume") : "";
          const featuredOpen = !!featured && viewingVideo?.id === featured.id;
          const playerFor = (v) => (
            v.type === "playlist" && v.playlistUrl ? (
              <div style={{ borderRadius: 10, overflow: "hidden", aspectRatio: "16/9", background: "#000" }}><TrackedYoutubePlayer video={v} /></div>
            ) : v.url && v.url.includes("youtu") ? (
              <div style={{ borderRadius: 10, overflow: "hidden", aspectRatio: "16/9", background: "#000" }}><TrackedYoutubePlayer video={v} /></div>
            ) : (
              <div style={{ background: "#f5f5f5", borderRadius: 10, aspectRatio: "16/9", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <a href={v.url} target="_blank" rel="noreferrer" style={{ background: "#ff0033", color: "#fff", padding: "10px 24px", minHeight: TAP, display: "inline-flex", alignItems: "center", boxSizing: "border-box", borderRadius: 10, textDecoration: "none", fontSize: 14, fontWeight: 600 }}>▶ 영상 보기</a>
              </div>
            )
          );
          const card = { background: UI.card, border: `1px solid ${UI.line}`, borderRadius: 16, overflow: "hidden" };
          const saveBox = (pendingVideoCount > 0 || lastVideoSaveStatus) ? (
            <div role="status" style={{ marginTop: 12, padding: "10px 12px", borderRadius: 10, background: pendingVideoCount > 0 ? "#fff7ed" : UI.okBg, border: pendingVideoCount > 0 ? "1px solid #fed7aa" : "1px solid #BFE5CE", color: pendingVideoCount > 0 ? "#c2410c" : UI.okFg, fontSize: 12.5, fontWeight: 700, lineHeight: 1.5 }}>
              {pendingVideoCount > 0 ? `영상 기록 저장 대기 ${pendingVideoCount}개 · 인터넷 연결 후 자동 재전송됩니다.` : lastVideoSaveStatus}
            </div>
          ) : null;
          return (
          <div>
            {!visibleVideos ? <>
              <div className="drawer-head">
                강의 서랍 <small>{groups.size}권</small>
                <button className="drawer-link" type="button" onClick={() => choose("__all__")}>전체 강의 {studentVideos.length}개</button>
              </div>
              <div className="drawer-grid" aria-label="교재별 강의">
                {Array.from(groups.values(), group => {
                  const task = group.videos.some(v => taskIds.has(v.id));
                  const hint = task ? "오늘 숙제" : group.videos.includes(featured) ? "이전에 본 강의" : "";
                  return <button type="button" key={group.key} className="drawer-card" onClick={() => choose(group.key)}>
                    <Cover key={group.urls.join("|")} urls={group.urls}/>
                    <span className="drawer-copy">
                      <b>{group.name}</b>
                      <small>{group.stage && group.stage + " · "}강의 {group.videos.length}개
                        {hint && <span className="drawer-tip"> · {hint}</span>}
                      </small>
                    </span>
                    <span className="drawer-next" aria-hidden="true">›</span>
                  </button>;
                })}
              </div>
            </> : <>
              <button type="button" className="drawer-link" onClick={() => choose(null)}>‹ 강의 서랍</button>
              <div className="drawer-head" style={{overflowWrap:"anywhere"}}>{chosen?.name || "전체 강의"} <small>{visibleVideos.length}개</small></div>
            </>}

            {/* 대표 강의 카드 */}
            {featured && (
              <div id={"video-card-" + featured.id} style={{ ...card, marginTop: 12, border: featuredOpen ? `2px solid ${UI.blue}` : card.border }}>
                <div style={{ padding: "14px 16px 0", display: "flex", alignItems: "center", gap: 8 }}>
                  {featuredKind === "task"
                    ? <span style={{ fontSize: 12, fontWeight: 800, padding: "5px 10px", borderRadius: 8, background: UI.blue, color: "#fff" }}>오늘 숙제</span>
                    : <span style={{ fontSize: 12, fontWeight: 800, padding: "5px 10px", borderRadius: 8, background: UI.blueBg, color: UI.blue }}>이전에 보던 강의</span>}
                  {featured.subject && <span style={{ marginLeft: "auto", fontSize: 12.5, color: UI.sub, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{featured.subject}</span>}
                </div>
                <div style={{ padding: "10px 16px 0", fontSize: 19, fontWeight: 800, color: UI.text, lineHeight: 1.35, letterSpacing: -0.3, wordBreak: "keep-all", overflowWrap: "anywhere" }}>{featured.title || "강의"}</div>
                <div style={{ padding: "12px 16px 0" }}>
                  {featuredOpen ? playerFor(featured) : (
                    <button type="button" onClick={() => toggleVideo(featured)} aria-label={`${featured.title || "강의"} 열기`}
                      style={{ minHeight: TAP, width: "100%", aspectRatio: "16/9", borderRadius: 12, border: "none", background: UI.navy, color: "#fff", cursor: "pointer", fontFamily: "inherit", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
                      <span aria-hidden="true" style={{ width: 58, height: 58, borderRadius: "50%", background: "rgba(255,255,255,0.18)", border: "2px solid rgba(255,255,255,0.7)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24 }}>▶</span>
                      <span style={{ fontSize: 14.5, fontWeight: 800 }}>{featured.type === "playlist" ? "재생목록 열기" : "강의 열기"}</span>
                    </button>
                  )}
                </div>
                <div style={{ padding: "10px 16px 14px", fontSize: 12.5, color: UI.sub, textAlign: "center" }}>
                  {featuredOpen ? "플레이어의 재생 버튼을 누르면 실제 재생시간만 기록돼요" : "열어서 재생 버튼을 누르면 시청 시간이 기록돼요"}
                </div>
              </div>
            )}
            {saveBox}

            {visibleVideos && <>
            <div style={card}>
              {visibleVideos.map((v, i) => {
                const isOpen = viewingVideo?.id === v.id;
                const isTask = taskIds.has(v.id);
                const isPl = v.type === "playlist";
                return (
                  <div key={v.id} id={"video-card-" + v.id} style={{ borderTop: i ? "1px solid #EEF1F5" : "none", background: isOpen ? "#F7FAFF" : "transparent" }}>
                    <button type="button" aria-expanded={isOpen}
                      onClick={() => toggleVideo(v)}
                      style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", minHeight: 64, boxSizing: "border-box", border: "none", background: "transparent", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
                      <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 12, flexShrink: 0, background: isOpen ? UI.navy : UI.blueBg, color: isOpen ? "#fff" : UI.navy, display: "flex", alignItems: "center", justifyContent: "center", fontSize: isPl ? 20 : 16 }}>{isPl ? "📋" : "▶"}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 15.5, fontWeight: 700, color: UI.text, lineHeight: 1.4, wordBreak: "keep-all", overflowWrap: "anywhere" }}>{v.title}</span>
                          {isTask && <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 7px", borderRadius: 6, background: UI.blueBg, color: UI.blue, border: `1px solid #C5DCF6`, whiteSpace: "nowrap" }}>오늘 숙제</span>}
                        </span>
                        <span style={{ display: "block", fontSize: 12.5, color: UI.sub, marginTop: 3 }}>
                          {isPl ? "재생목록 전체 보기 · 교재의 강의를 순서대로 확인해요" : (v.subject || "")}
                        </span>
                      </span>
                      <span aria-hidden="true" style={{ color: isOpen ? UI.blue : "#B4BCC9", fontSize: 18, flexShrink: 0, transform: isOpen ? "rotate(90deg)" : "none", transition: "transform .15s" }}>›</span>
                    </button>
                    {isOpen && (
                      <div style={{ padding: "0 14px 14px" }}>{playerFor(v)}</div>
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ fontSize: 12.5, color: UI.dim, marginTop: 10, textAlign: "center" }}>강의를 누른 뒤 재생 버튼을 눌러야 실제 재생시간이 기록됩니다.</div>
            </>}
          </div>
          );
}
