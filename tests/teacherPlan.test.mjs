import test from "node:test";
import assert from "node:assert/strict";
import {staffItems,teacherWordTask} from "../src/screens/teacher/teacherPlan.mjs";
test("선별할 단원 수와 저장된 단어 수를 반영한다",()=>{
  const hw={mode:"pick",range:[2,3,4,5],pickGoal:10,picked:{1:10,2:10}};
  const task=teacherWordTask(hw);
  assert.equal(task.total,40);assert.equal(task.left,30);assert.equal(task.done,false);
  assert.equal(teacherWordTask({...hw,pickGoal:7,range:[5]}).total,7);
  const short=teacherWordTask({...hw,picked:{2:10,3:10,4:10,5:4},pickDone:true});
  assert.equal(short.total,34);assert.equal(short.done,true);assert.equal(short.left,0);
});
test("숙제가 없을 때, 선별 완료일 때와 단어 시험을 구별한다",()=>{
  assert.equal(teacherWordTask(),null);
  assert.equal(teacherWordTask({mode:"pick",range:[]}),null);
  assert.equal(teacherWordTask({mode:"pick",range:[1],picked:{1:5}}).done,true);
  assert.equal(teacherWordTask({mode:"test",range:[2],done:{at:"today"}}).done,true);
  assert.equal(teacherWordTask({mode:"test",range:[2]}).done,false);
});
test("일반 할 일은 매일과 오늘만 세고 다음 근무로 넘긴 일은 빼 둔다",()=>{
  assert.deepEqual(staffItems(null),[]);
  assert.deepEqual(staffItems({sections:{always:[{id:3}],today:[{id:2}],prev:[{id:4}]}}),
    [{id:3,sec:"always"},{id:2,sec:"today"}]);
});
