"""Build the classroom occupancy index from the public Tongji course search page.

Use Python 3.10+ with Playwright and Chromium (or Microsoft Edge).
Run "python tools/timetable.py" from any directory. This reads only the
anonymous public page, using its standard 100-row pagination. Only period,
week and room identifiers are exported. No credentials or API keys are used.
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from time import sleep

from playwright.sync_api import sync_playwright

SOURCE = "https://tongji.xialing.icu/Search"
TARGET = Path(__file__).resolve().parents[1] / "docs" / "timetable.json"
TERM = "2026-2027学年第1学期"
START = date(2026, 9, 14)
# The calendar covers 16 teaching weeks. Week 17 and 18 are exam weeks.
# https://xxgk.tongji.edu.cn/index.php?classid=3077&newsid=21359&t=show
# https://xxgk.tongji.edu.cn/themes/124/userfiles/download/2026/6/17/6m7litby2qhczut.pdf
PERIODS = [
    ["08:00", "08:45"], ["08:50", "09:35"], ["10:00", "10:45"], ["10:50", "11:35"],
    ["13:30", "14:15"], ["14:20", "15:05"], ["15:30", "16:15"], ["16:20", "17:05"],
    ["18:30", "19:15"], ["19:20", "20:05"], ["20:10", "20:55"],
]
# https://caup.tongji.edu.cn/caupen/8b/6b/c33493a363371/page.htm
# https://www.gov.cn/zhengce/content/202611/content_7085101.htm
# null disables routine schedule inference, including the New Year break.
EXCEPTIONS = {
    "2026-09-20": "2026-10-06",
    "2026-09-25": None, "2026-09-26": None, "2026-09-27": None,
    **{f"2026-10-{day:02}": None for day in range(1, 8)},
    "2026-10-10": "2026-10-07",
    "2027-01-01": None, "2027-01-02": None, "2027-01-03": None,
}

BUILDINGS = {
    "南": "south", "教学南楼": "south", "南楼": "south",
    "北": "north", "教学北楼": "north", "北楼": "north",
    "彰武北大楼": "zhangwu", "北大楼": "zhangwu", "彰武北": "zhangwu",
    "博楼B": "bo", "博楼": "bo",
}
WEEKDAYS = "一二三四五六日"
SLOT = re.compile(r"星期([一二三四五六日天])\s*(\d+)(?:-(\d+))?节\s*\[([^\]]+)\]\s*(\S+)")
LOCATION = re.compile(r"([^\d]+)(\d{3})室?")


def parse_weeks(value: str) -> set[int]:
    weeks = set()
    for part in value.replace(",", " ").split():
        m = re.fullmatch(r"(\d+)(?:-(\d+))?([单双]?)", part)
        if not m:
            raise ValueError("Unrecognized week format")
        first, last = int(m[1]), int(m[2] or m[1])
        for number in range(first, last + 1):
            if 1 <= number <= 16 and (not m[3] or number % 2 == (m[3] == "单")):
                weeks.add(number)
    return weeks


def collect(page):
    page.goto(SOURCE, wait_until="domcontentloaded", timeout=45000)
    page.locator("tbody tr").first.wait_for(timeout=45000)
    updated = page.wait_for_function(
        r"() => document.body.innerText.match(/更新时间[:：]\s*(\d{4}-\d\d-\d\d)/)?.[1]"
    ).json_value()
    total = int(re.search(r"\d+", page.locator(".el-pagination__total").inner_text())[0])
    if total < 100:
        raise ValueError("Expected the full semester, received too few rows")
    page.locator(".el-pagination .el-select").click()
    page.get_by_role("option", name="100条/页").click()
    page.wait_for_function("() => document.querySelectorAll('tbody tr').length === 100")
    columns = [s.strip() for s in page.locator("thead th").all_inner_texts()]
    term_index = columns.index("学期")
    slot_index = columns.index("排课信息")
    occupied = defaultdict(set)
    page_count = (total + 99) // 100
    seen = set()
    for number in range(1, page_count + 1):
        expected = min(100, total - 100 * (number - 1))
        records = page.locator("tbody tr").evaluate_all(
            """(rows, [sem, period]) => rows.map(tr => [
                tr.cells[sem].innerText.trim(), tr.cells[1].innerText.trim(),
                tr.cells[period].innerText.match(/星期[一二三四五六日天]\\s*\\d+(?:-\\d+)?节\\s*\\[[^\\]]+\\]\\s*\\S+/g) || []
            ])""", [term_index, slot_index],
        )
        if len(records) != expected or any(row[0] != TERM for row in records):
            raise ValueError("Unexpected result count or semester; the previous snapshot is preserved")
        signature = tuple(r[1] for r in records)
        if signature in seen:
            raise ValueError("Repeated page detected")
        seen.add(signature)
        for _, _, slots in records:
            for slot in slots:
                match = SLOT.fullmatch(slot)
                location = LOCATION.fullmatch(match[5]) if match else None
                if not location or location[1] not in BUILDINGS:
                    continue
                room = f"{BUILDINGS[location[1]]}-{location[2]}"
                day = WEEKDAYS.index(match[1].replace("天", "日")) + 1
                first, last = int(match[2]), int(match[3] or match[2])
                if not 1 <= first <= last <= len(PERIODS):
                    raise ValueError("Unexpected lesson number")
                occupied[(room, day, first, last)].update(parse_weeks(match[4]))
        print(f"{number}/{page_count} pages, {len(occupied)} unique room/time ranges", flush=True)
        if number == page_count:
            break
        sleep(0.55)
        page.locator(".el-pagination .btn-next").click()
        page.wait_for_function(
            """([prev, expected]) => {
                const rows = document.querySelectorAll('tbody tr')
                return rows.length === expected && rows[0].cells[1].innerText.trim() !== prev
            }""", arg=[signature[0], min(100, total - 100 * number)], timeout=45000,
        )
    rooms = defaultdict(list)
    for (room, weekday, first, last), weeks in sorted(occupied.items()):
        if weeks:
            rooms[room].append([weekday, first, last, sorted(weeks)])
    if len(rooms) < 100:
        raise ValueError("Insufficient room coverage; check page format before replacing snapshot")
    return {
        "term": "2026-2027-1", "source": SOURCE, "updated": updated, "sourceRows": total,
        "start": START.isoformat(), "end": (START + timedelta(weeks=16, days=-1)).isoformat(),
        "periods": PERIODS, "exceptions": EXCEPTIONS, "rooms": rooms,
    }


def main():
    with sync_playwright() as p:
        chromium = p.chromium
        browser = chromium.launch(channel=None if Path(chromium.executable_path).exists() else "msedge")
        try:
            timetable = collect(browser.new_page())
        finally:
            browser.close()
    temp = TARGET.with_suffix(".json.tmp")
    temp.write_text(json.dumps(timetable, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temp.replace(TARGET)
    print("Classrooms indexed:", len(timetable["rooms"]))


if __name__ == "__main__":
    main()
