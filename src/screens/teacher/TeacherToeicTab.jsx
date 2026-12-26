import { ToeicSaveStatus } from "../toeic/ToeicSaveStatus.jsx";
import { TAP, UI } from "../../theme/tokens.jsx";
import { OwnerToeicLc } from "../toeic/OwnerToeicLc.jsx";
import { OwnerToeicP5 } from "../toeic/OwnerToeicP5.jsx";
import { OwnerToeicPanel } from "../toeic/OwnerToeicPanel.jsx";

// [122차수] 원장 토익 탭 그리기. TeacherHome.jsx에서 그대로 옮김.
export function renderTeacherToeicTab(C) {
  const { setToeicMode, setToeicPick, toeic, toeicMode, toeicPick } = C;
  return (
          <div>
            <ToeicSaveStatus toeic={toeic} calm={toeicMode !== "lc"} />
            <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              {/* [249차수] 짧게 푸는 것이 먼저 — LC 5문제 · 파트5 5문제 · 회차 통째로 */}
              {[{ key: "lc", label: "LC 5문제" }, { key: "p5", label: "파트5 5문제" }, { key: "tests", label: "회차" }].map(m => (
                <button key={m.key} onClick={() => setToeicMode(m.key)} style={{minHeight: TAP, 
                  flex: 1, padding: "10px 4px", whiteSpace: "nowrap", borderRadius: 10, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 800,
                  border: `1px solid ${toeicMode === m.key ? UI.navy : UI.line}`, background: toeicMode === m.key ? UI.navy : "#fff", color: toeicMode === m.key ? "#fff" : UI.sub,
                }}>{m.label}</button>
              ))}
            </div>
            {toeicMode === "lc" ? <OwnerToeicLc />
              : toeicMode === "p5"
              ? <OwnerToeicP5 toeic={toeic} />
              : <OwnerToeicPanel toeic={toeic} pickId={toeicPick} onPicked={() => setToeicPick("")} />}
          </div>
  );
}
