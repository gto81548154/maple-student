import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { WordSearch } from "../../../src/screens/home/WordSearch.jsx";
import { renderVocaTab } from "../../../src/screens/voca/VocaTab.jsx";
import Notebook from "../../../src/screens/notebook/Notebook.jsx";

function Test() {
  const [tab, show] = useState("home");
  const [task, setTask] = useState(null);
  const props = { studentId: "demo", student: {id:"demo"}, progressTree: {}, studentVideos: [], examRanges: {}, examDdays: {} };
  const open = (to, opts) => { setTask(opts?.vocaTask || null); show(to); };
  return <>
    {["home","voca","pdf","hw"].map(t => <button key={t} id={t} onClick={()=>open(t)} style={{padding:12}}>{t}</button>)}
    {tab === "home" && <WordSearch {...props} goTab={open}/>}
    {(tab === "voca" || tab === "hw") && <div style={{paddingInline:16}}>{renderVocaTab({
      ...props, vocaHwBusyRef: {}, vocaOpenTask: task, setVocaOpenTask: setTask,
      vocaHwTask: tab === "hw" ? { book:"wm_sn26", lecs:[1], date:"2026-12-17" } : null,
      setVocaHwTask: () => {}
    })}</div>}
    {tab === "pdf" && <Notebook auth={{student:"demo"}} assignment={{id:"sample",title:"낱말"}} close={()=>open("home")}/>}
  </>;
}

createRoot(document.getElementById("root")).render(<Test/>);
