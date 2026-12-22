import { useCallback, useEffect, useRef, useState } from "react";
import { teacherLinkDead, teacherUrl } from "../../core/auth.jsx";
import { applyServerAppSettings } from "../../data/holidays.jsx";

// [122차수] 선생님 홈 자료 불러오기(첫 불러오기·자동 새로고침·[다시 받아오기]) — TeacherHome.jsx에서 그대로 옮김.
export function useTeacherData(D) {
  const { setDateStr, setHome, setLoading, setRoster } = D;
  // [선별 78차수] 선생님 홈만 다시 받아온다 — 단어를 고르고 나면 "몇 칸 골랐는지"가 바로 바뀌어야 한다
  const reloadHome = useCallback(async () => {
    try {
      const r = await fetch(teacherUrl("/teacher/home"), { cache: "no-store" });
      if (r.status === 403) { teacherLinkDead(); return; }
      const d = await r.json().catch(() => null);
      if (d && d.success) { applyServerAppSettings(d.settings); setHome(d); }   // [137차수] 앱 설정(공휴일)을 먼저 반영
    } catch (e) { /* 실패하면 다음에 다시 — 화면은 그대로 둔다 */ }
  }, []);
  // [96차수 09-05] 선생님 홈도 다시 받아온다 — 예전엔 처음 열 때 딱 한 번만 받아서, 앱을 켜 둔 채 다음 날 다시 열면
  //   "오늘 할일"·출근 안내가 어제 것 그대로였다(학생 화면엔 화면 켤 때 새로 받는 장치가 있는데 여기엔 없었음).
  //   ① 화면을 다시 켤 때 — 마지막으로 받은 지 1분이 넘었으면 조용히 다시 받는다
  //   ② 머리글 ↻ 단추 — 직접 다시 받는다
  //   다시 받을 때 실패하면 이전 일정임을 알리고 성공한 뒤에 안내를 지운다. 서버의 "오늘"이 바뀌었으면(날짜가 넘어감) 학생 탭 날짜도 오늘로 옮긴다.
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const activeLoad = useRef(null);
  const lastLoadAtRef = useRef(0);
  const deadRef = useRef(false);
  const lastTodayRef = useRef("");
  const loadAll = useCallback(async ({ initial = false, manual = false } = {}) => {
    if (activeLoad.current && !initial) return;
    const ctrl = new AbortController();
    activeLoad.current = ctrl;
    const timeout = setTimeout(() => ctrl.abort(), 20000);
    if (manual) setRefreshing(true);
    try {
      const [rh, rs] = await Promise.all([
        fetch(teacherUrl("/teacher/home"), { cache: "no-store", signal:ctrl.signal }),
        fetch(teacherUrl("/teacher/students"), { cache: "no-store", signal:ctrl.signal }),
      ]);
      if (deadRef.current || activeLoad.current !== ctrl) return;
      if (rh.status === 403 || rs.status === 403) { teacherLinkDead(); return; }
      const dh = await rh.json().catch(() => null);
      const dsx = await rs.json().catch(() => null);
      if (deadRef.current || activeLoad.current !== ctrl) return;
      if (!rh.ok || !rs.ok || !dh?.success || !dsx?.success || !Array.isArray(dsx.students)) {
        const busy = [rh.status, rs.status].some(code => code === 503 || code === 429);
        setLoadError(busy ? "학원 서버가 잠시 바쁩니다." : "일정과 학생 정보를 모두 받지 못했습니다.");
        return;
      }
      lastLoadAtRef.current = Date.now();
      setLoadError("");
      applyServerAppSettings(dh.settings);
      setHome(dh);
      setRoster(dsx);
      if (dh && dh.success && dh.today) {
        if (initial || dh.today !== lastTodayRef.current) setDateStr(dh.today);
        lastTodayRef.current = dh.today;
      }
    } catch (e) {
      if (!deadRef.current && activeLoad.current === ctrl)
        setLoadError("일정을 불러오지 못했습니다. 연결을 확인해 주세요.");
    } finally {
      clearTimeout(timeout);
      if (activeLoad.current === ctrl) {
        activeLoad.current = null;
        if (!deadRef.current) { setLoading(false); setRefreshing(false); }
      }
    }
  }, []);
  useEffect(() => {
    deadRef.current = false;
    loadAll({ initial: true });
    const onVis = () => {
      if (document.hidden) return;
      if (Date.now() - lastLoadAtRef.current < 60000) return;   // 방금 받았으면 안 받는다
      loadAll();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => { deadRef.current = true; activeLoad.current?.abort(); activeLoad.current = null; document.removeEventListener("visibilitychange", onVis); };
  }, [loadAll]);
  return { loadAll, refreshing, reloadHome, loadError };
}
