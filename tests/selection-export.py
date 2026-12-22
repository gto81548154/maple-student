"""Verify the three workbooks created by selection.browser.cjs in TEST_ROOT."""
import os, json, zipfile
from pathlib import Path
from datetime import datetime
from openpyxl import load_workbook

source = json.loads(Path(os.environ["SELECTION_SOURCE"]).read_text(encoding="utf-8-sig"))
by_id = {v["id"]: v for v in source["단어"]}
head = ("종류","단계","단어","뜻","상태","원래 단계","id","마지막으로 바꾼 사람","바꾼 시각")
names = ["지각 단어", "숙제 미완료 단어"]
expected = {"jigak-0401":(4,"남김","원장"), "sukje-0401":(4,"남김","담당 나"),
            "jigak-0601":(4,"뺌","원장")}
figure = next(w["id"] for w in by_id.values() if w["단어"]=="figure" and w["종류"].startswith("지각"))
expected[figure] = (3,"남김","원장")
sheets = {}
for filename, target in [("owner",names),("staffA",names[:1]),("staffB",names[1:])]:
    path = Path(os.environ["TEST_ROOT"]) / (filename+".xlsx")
    with zipfile.ZipFile(path) as package:
        assert not package.testzip()
        assert not any("external" in n.lower() for n in package.namelist())
    book = load_workbook(path)
    assert book.sheetnames == target
    for sheet in book:
        assert sheet.freeze_panes == "A2" and sheet.auto_filter.ref == "A1:I"+str(sheet.max_row)
        rows=list(sheet.values)
        assert rows[0] == head
        assert all(c.data_type != 'f' for row in sheet for c in row)
        ids = set()
        for kind,level,word,meaning,status,original,key,editor,time in rows[1:]:
            raw = by_id[key]
            assert key not in ids and sheet.title+" 선별" == kind == raw["종류"]
            ids.add(key)
            assert (original,word,meaning)==(raw["단계"],raw["단어"],raw["뜻"])
            if key in expected:
                assert (level,status,editor)==expected[key]
                datetime.strptime(time,"%Y-%m-%d %H:%M:%S")
            else:
                assert (level,status,editor or "",time or "")==(original,raw["상태"],"","")
        assert ids == {key for key,v in by_id.items() if v["종류"]==sheet.title+" 선별"}
        if filename=="owner": sheets[sheet.title]=rows
        else: assert rows==sheets[sheet.title]
        print("PASS",filename, sheet.title, len(ids), "rows, 9 columns, all edits, ID and source match")
    book.close()
