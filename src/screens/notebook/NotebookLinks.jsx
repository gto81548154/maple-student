import { lazy, Suspense, useState } from "react";

const Notebook = lazy(() => import("./Notebook.jsx"));

export function NotebookLinks({ books, auth, onBooks }) {
  const [selected,select] = useState(null);
  return <>
    {books.map(book=><div key={book.id} style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:12,padding:"10px 14px",background:"#f3f8f4"}}>
      <strong style={{flex:"1 1 15em",fontSize:15,color:"#204337"}}>{book.title}</strong>
      <button type="button" style={{minHeight:44,border:0,borderRadius:9,padding:"8px 16px",background:"#225a47",color:"white",fontWeight:700}}
        onClick={()=>select(book)}>본문노트 열기</button>
    </div>)}
    {selected && <Suspense fallback={<p role="status">수업실을 열고 있어요…</p>}>
      <Notebook onBooks={onBooks} assignment={selected} auth={auth} close={()=>select(null)}/>
    </Suspense>}
  </>;
}
