import { useEffect, useRef, useState } from "react";
import { buildVocabAnswerDisplay } from "../../domain/vocabAnswer.jsx";
import { ReviewBody } from "../books/MotherReview.jsx";

export function HomeDialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={ref} className="mh-dialog" data-update-hold="" aria-labelledby="mh-title"
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current)close();}}>
    <div className="mh-sheet">
      <div className="mh-head"><h2 id="mh-title">{title}</h2><button type="button" onClick={close}>닫기</button></div>
      {children}
    </div>
  </dialog>;
}

// 연습은 화면 안에서만 진행한다. 월별 시험 및 통과 기록은 기존 오답 탭에서 처리한다.
export function HomePractice({ words, openTest, label="오답 단어" }) {
  const [index, move] = useState(0);
  const [shown, reveal] = useState(false);
  const word = words[index];
  return <>
    <div aria-live="polite" className="mh-example">
      {word ? <>
        <small>{label} 연습 · {index+1} / {words.length}</small>
        <strong>{word.word || word.wordKey}</strong>
        <p>{shown ? buildVocabAnswerDisplay(word.correctAnswers) : "우리말 뜻을 떠올려 보세요."}</p>
      </> : <strong>{words.length ? "연습을 마쳤어요!" : "복습할 단어가 없어요."}</strong>}
    </div>
    {word && <button className="mh-primary" onClick={()=>{
      if(shown){move(index+1);reveal(false);} else reveal(true);
    }}>{!shown ? "뜻 확인" : index+1 === words.length ? "연습 마치기" : "다음 단어"}</button>}
    <p>연습은 점수에 반영되지 않아요. 통과 기록은 월별 오답 TEST를 봐야 남아요.</p>
    <button className="mh-outline" onClick={openTest}>월별 오답 TEST 목록 보기</button>
  </>;
}

const bookKey = b => JSON.stringify([b.areaId,b.bookId,b.omr.code,b.omr.count]);

export function HomeMother({ studentId, books }) {
  const [key, choose] = useState(() => books.length ? bookKey(books[0]) : "");
  const [reading, setReading] = useState(false);
  const book = books.find(b=>bookKey(b)===key);
  const first = reading ? 18 : 1;
  return <>
    {books.length > 1 ? <select aria-label="복습할 교재" value={book?key:""}
      onChange={e=>{choose(e.target.value);setReading(false);}}>
      {!book && <option value="">교재 선택</option>}
      {books.map(b=><option key={bookKey(b)} value={bookKey(b)}>{b.name}</option>)}
    </select> : <b>{book?.name}</b>}
    {!book ? <p>교재 배정이 바뀌었어요. 닫고 다시 열어 주세요.</p> : <>
      {book.omr.count===45 && <div className="mh-modes">
        {[false,true].map(mode=><button key={String(mode)} aria-pressed={reading===mode}
          onClick={()=>setReading(mode)}>{mode?"독해만 18~45번":"듣기 포함 1~45번"}</button>)}
      </div>}
      <p>풀었던 범위를 선택한 뒤, 추천 번호를 교재에서 다시 풀어 보세요.</p>
      <ReviewBody key={key} studentId={studentId} bookId={String(book.bookId)}
        code={book.omr.code} first={first} last={book.omr.count} rounds={book.omr.rounds}/>
    </>}
  </>;
}
