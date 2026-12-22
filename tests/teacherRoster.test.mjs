import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const { outputFiles } = await build({ entryPoints:["src/domain/teacher.jsx"], bundle:true, format:"esm", write:false });
const { computeTeacherDayRoster:roll, buildTeacherDayBrief:brief } =
  await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const day="2026-12-25", s={id:1,name:"학생",schedule:{FRI:"5:00"}}, holiday={[day]:"크리스마스"};
const mk={studentId:"1",date:day,time:"3:00"};
const flags={[day]:{1:true}};
test("기본 휴원과 지정 등원, 이동 전 날짜를 구별하고 요약에도 반영",()=>{
  assert.equal(roll([s],[],day,holiday).length,0);
  assert.equal(roll([s],[],day,{[day]:""})[0].kind,"정규");
  const visit=roll([s],[],day,holiday,flags);
  assert.equal(visit[0].kind,"휴원일 등원");
  assert(brief(visit,day).alerts.some(a=>a.text==="휴원일 등원"));
  assert.equal(roll([s],[{...mk,isHidden:true}],day,holiday,flags).length,0);
  assert.equal(roll([s],[mk],day,holiday,{[day]:{1:false}}).length,0);
  assert.equal(roll([s],[mk],day,holiday)[0].kind,"보강");
});
test("시간 변경과 보강 중복, 직보 및 등록 전·정지·삭제·결원",()=>{
  const change={...mk,isOverride:true,time:"7:00"};
  assert.equal(roll([s],[change],day)[0].time,"7:00");
  assert.equal(roll([s],[mk,change],day)[0].time,"3:00");
  assert.equal(roll([s],[{...mk,isJikbo:true}],day,holiday)[0].kind,"직전보충");
  for(const v of [{startDate:"2027-01-01"},{paused:true},{deletedAt:1},{name:"결원"}])
    assert.equal(roll([{...s,...v}],[mk],day,holiday).length,0);
});
test("날짜 수업·요일 변경 예약·임시 시간표·방학 시간표 우선순위",()=>{
  const changed={...s,scheduleChange:{date:day,schedule:{FRI:"6:00"}}};
  const temp={...changed,tempSchedules:[{startDate:day,endDate:day,schedule:{FRI:"8:00"}}]};
  const vac={...temp,vacationSchedule:{startDate:day,endDate:day,schedule:{FRI:"2:00"}}};
  const at=student=>roll([student],[],day)[0]?.time;
  assert.equal(at(changed),"6:00");
  assert.equal(at(temp),"8:00");
  assert.equal(at(vac),"2:00");
  assert.equal(at({...vac,lessonMode:"dates",lessonDates:{[day]:{time:"4:00"}}}),"4:00");
});
