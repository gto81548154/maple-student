import {test} from "node:test";
import assert from "node:assert/strict";
import {limitDraft,mergeMessages} from "../src/rooms/chat/logic.mjs";
test("겹쳐 받은 글을 한 번만, 시간순으로 최근 300개까지 보여 준다",()=>{
  const messages=Array.from({length:301},(_,i)=>({id:String(i),at:String(i).padStart(4,"0")}));
  assert.deepEqual(mergeMessages(messages.slice(0,299),messages.slice(290).reverse()),messages.slice(1));
  assert.equal(limitDraft("😀".repeat(501)),"😀".repeat(500));
});
