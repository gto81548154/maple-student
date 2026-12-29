"""오답 보기 22개 전용. 표준 라이브러리만 사용하며 원본을 덮어쓰지 않습니다.

python patch_wr_1229.py 원본폴더                 # 대상 원본 확인
python patch_wr_1229.py 원본폴더 --out 새폴더    # 새 폴더에만 작성
python patch_wr_1229.py 원본폴더 --check 결과폴더 # 다른 필드 변경과 파일 차이 검사
"""
import argparse
import hashlib
import json
from pathlib import Path

# 책, DAY, 카드 번호, 영어, 바꾸기 전 보기, 바꾼 뒤 보기
CHANGES = [
    ('wm_ms', 9, 917, 'passenger', '통행인', '정비사'),
    ('wm_mh', 6, 615, 'appliance', '적용', '모험'),
    ('wm_mh', 8, 820, 'peer', '나타나다', '관리자'),
    ('wm_mh', 11, 1107, 'mass', '부피', '모서리'),
    ('wm_mh', 15, 1502, 'passenger', '통행인', '정비사'),
    ('wm_mh', 32, 3201001, 'apologize', '변명하다', '기록하다'),
    ('wm_idiom', 3, 302, 'give away', '양보하다', '계산하다'),
    ('wm_ety', 11, 1101025, 'affection', '영향', '책임'),
    ('wm_comp', 7, 701030, 'throne', '왕관', '제단'),
    ('wm_ebs', 9, 904, 'sequence', '결과', '원인'),
    ('wm_ebs', 12, 1233, 'affection', '영향', '책임'),
    ('wm_sn', 4, 401, 'apologize', '변명하다', '기록하다'),
    ('wm_sn', 7, 731, 'mass', '부피', '모서리'),
    ('wm_sn', 13, 1301009, 'thrift', '성장', '낭비'),
    ('wm_sn', 17, 1702, 'peer', '나타나다', '관리자'),
    ('wm_sn', 17, 1726, 'appliance', '적용', '모험'),
    ('wm_sn', 29, 2901002, 'supplementary', '임시의', '영구적인'),
    ('wm_sn', 34, 3401, 'heredity', '유산', '진화'),
    ('wm_sn', 35, 3521, 'sequence', '결과', '원인'),
    ('wm_sn', 41, 4114, 'affection', '영향', '책임'),
    ('wm_sn', 48, 4811, 'fume', '향기', '침전물'),
    ('wm_hi', 32, 3208, 'sequence', '결과', '원인'),
]

# 창고에서 읽은 기준 파일과 검증한 결과 파일의 SHA-256
HASHES = {
    'wm_ms': (
        '0eab9f2bbd8086d679566615f2a0decbe80cbe7da9c42558f7bbcb114e682488',
        'f809219a8d68ec4f60f20b4e57ad348190178b3e35905c839baf2fcce02c1e3e',
    ),
    'wm_mh': (
        '745f2863f9e960b7dca5c4bf05f6db36b890039088e71dedb705d84501c4ea3a',
        '6ae72bfcbe629ba4728cbad9af49ab99e166cc7d37b8e9cc3cc2dc36a01d2d50',
    ),
    'wm_idiom': (
        '700436e7670bc24efc41fc2d2f119193ba52f816ea6cc7c86309e257bbbd0bb2',
        'f4f81193611b0c94a94e6312d217a9f7887d114e0f35936740ee3d76f26b1ede',
    ),
    'wm_ety': (
        'f77fc9a82acb3e396825b2b44dbb5c8092b8ee666334d609c9d4ebb6b5349d53',
        '09208266dd3b8c3068c93321c3b6f8ed4d5f632a68501ac35145ffebda6099d1',
    ),
    'wm_comp': (
        '4d4c6c40f585da26c9d14d8fa7014160fbb01e81d7034f931b89432594f0d766',
        'd0a57ffc4572fe763cd40198bd0da549f2de7eaa64c7182079a99ff2d94286d8',
    ),
    'wm_ebs': (
        'a48138445ea3a57a10599f27b00bc2ea96c9a6208b3670e390d3962a3037b971',
        '328efffb8fb79d9cff37c93fec0dc5285477b4fc3be0a06d768bf9fb034027e4',
    ),
    'wm_sn': (
        'e1aabc344c17b791db6c7e22adf5c4e41cc81ab6159bfa63ac843551d01c0935',
        '829dd1085fbc32f7a2fba42570fbd66112c6703bfa9176af0af6704a1ffc395e',
    ),
    'wm_hi': (
        '74bdf252cd919d082eff98ea76e137299bafbaa5dcf2e7988724abd6e2b4fd00',
        'd9be34a3f042b775e034613a13f2547c4862156549040c1245fbcaa7310262ec',
    ),
}


def require(condition, text):
    if not condition:
        raise ValueError(text)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def prepare(folder):
    result = {}
    require(len(CHANGES) == len({(r[0], r[2]) for r in CHANGES}) == 22, "목록 오류")
    require(set(HASHES) == {r[0] for r in CHANGES}, "책 목록 오류")
    for book, (before, after) in HASHES.items():
        name = book + ".json"
        raw = (folder / name).read_bytes()
        require(digest(raw) == before, f"{name} 기준 원본과 다릅니다")
        cards = json.loads(raw)
        ids = {c["id"]: c for c in cards}
        require(len(ids) == len(cards), f"{book} 카드 번호 중복")
        for code, day, number, word, old, new in CHANGES:
            if code != book:
                continue
            card = ids[number]
            require((card["lec"], card["w"]) == (day, word), f"{book} {number} 카드 불일치")
            wr = card["wr"]
            require(len(wr) == 3 and wr.count(old) == 1 and new not in wr, f"{book} {number} 보기 불일치")
            meanings = {m for s in card["senses"] for m in s["m"]}
            require(new not in meanings, f"{book} {number} 뜻과 겹칩니다")
            wr[wr.index(old)] = new
            if book == "wm_sn" and number == 3521:
                require("결과" in meanings and "결과" not in wr, "3521 정답과 오답 구분 실패")
        target = json.dumps(cards, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        require(digest(target) == after, f"{name} 예상하지 못한 변경")
        result[name] = target
    return result


def main():
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("source", type=Path)
    action = cli.add_mutually_exclusive_group()
    action.add_argument("--out", type=Path)
    action.add_argument("--check", type=Path)
    args = cli.parse_args()
    result = prepare(args.source)
    if args.out:
        args.out.mkdir(exist_ok=False)
        for name, target in result.items():
            with (args.out / name).open("xb") as out:
                out.write(target)
    verify = args.check or args.out
    if verify:
        for name, target in result.items():
            require((verify / name).read_bytes() == target, f"{name} 결과 파일 불일치")
    print("8권 22장 확인 완료" if verify else "8권의 기준 원본 확인 완료. 파일 변경 없음.")


if __name__ == "__main__":
    main()
