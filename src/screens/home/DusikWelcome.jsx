import { useEffect, useRef, useState } from "react";
import "./DusikWelcome.css";

const reactionRows = ["tilt", "paws", "hop"];
const moments = ["wave", ...reactionRows, "cheer"];

export function DusikWelcome({ studentName, noticeCount, unansweredCount, onOpen }) {
  const name=String(studentName||"").trim();
  const given=/^[가-힣]{3}$/.test(name) ? name.slice(1) : "";
  const hi=given ? given+((given.charCodeAt(1)-0xac00)%28 ? "아, " : "야, ") : "";
  const target=noticeCount || !unansweredCount ? "notices" : "surveys";
  const message=noticeCount ? "공지가 "+noticeCount+"개 있어!" :
    unansweredCount ? "설문이 "+unansweredCount+"개 있어!" : "학원 소식 보러 갈까?";
  const pet = useRef(null);
  const [frame, setFrame] = useState(19);
  const [tapCount, setTapCount] = useState(0);
  const [moment, setMoment] = useState("wave");
  const reactionRow = reactionRows.indexOf(moment);
  function greet() {
    setMoment(moments[tapCount % moments.length]);
    setTapCount(n => n + 1);
  }

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const rest = () => setFrame(19);
    function look(event) {
      if (motion.matches || event.pointerType !== "mouse" || !pet.current) return;
      const box = pet.current.getBoundingClientRect();
      const x = event.clientX - box.left - box.width / 2;
      const y = event.clientY - box.top - box.height * 0.5;
      const sector = Math.round(Math.atan2(x, -y) * 8 / Math.PI);
      setFrame(Math.hypot(x, y) < box.width * 0.15 ? 0 : 1 + (sector + 16) % 16);
    }
    window.addEventListener("pointermove", look, { passive: true });
    document.documentElement.addEventListener("pointerleave", rest);
    window.addEventListener("blur", rest);
    return () => {
      window.removeEventListener("pointermove", look);
      document.documentElement.removeEventListener("pointerleave", rest);
      window.removeEventListener("blur", rest);
    };
  }, []);

  return (
    <section className="dusik-welcome" aria-label="두식이와 학원 소식">
      <div className="dusik-line">
        <button className="dusik-pet" type="button" ref={pet}
          aria-label="두식이와 인사하기" title="두식이와 인사하기" onClick={greet}>
          <span key={tapCount} className="dusik-sprite" data-moment={moment} aria-hidden="true"
            onAnimationEnd={() => setMoment("rest")}
            style={{
              backgroundPositionX: `${frame * 5}%`,
              backgroundPositionY: reactionRow >= 0 ? `${reactionRow * 50}%` : "0%",
            }} />
          <i aria-hidden="true"/><i aria-hidden="true"/>
        </button>
        <button type="button" className="dusik-copy" onClick={()=>onOpen(target)}>
          <span>
            <span className="dusik-label">
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"><path d="M4 7h6l10-4v16l-10-4H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM6 15l2 6h4l-2-6V7"/></svg>
              학원 소식
            </span>
            <strong>{hi}{message}</strong>
          </span>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m9 5 7 7-7 7"/></svg>
        </button>
      </div>
      <div className="dusik-links" role="group" aria-label="학원 소식 바로가기">
        <button type="button" onClick={() => onOpen("notices")}>공지사항</button>
        <button type="button" onClick={() => onOpen("surveys")}>설문조사{unansweredCount>0 && <em aria-label={"미응답 "+unansweredCount+"개"}>{unansweredCount>9?"9+":unansweredCount}</em>}</button>
        <button type="button" onClick={() => onOpen("reward")}>성적장학금</button>
        <button type="button" onClick={() => onOpen("referral")}>친구소개</button>
      </div>
    </section>
  );
}
