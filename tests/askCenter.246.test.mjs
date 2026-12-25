import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

// 앱 전체에서 바깥 여백을 0으로 지우기 때문에, 확인 창은 가운데 자리를 스스로 적어야 한다.
test("마더텅 확인 창은 화면 가운데에 뜬다",()=>{
  assert.match(read("index.html"),/\*\s*\{[^}]*margin:\s*0/);
  assert.match(read("src/screens/books/books.css"),/\.ms-ask\{[^}]*margin:auto/);
});
