"""UFC მონაცემები ESPN-ის საჯარო API-დან (უფასო, გასაღების გარეშე).

data/mma/fights_YYYY.json  — ბრძოლები წლების მიხედვით
data/mma/fighters.json     — მებრძოლები (დაბადების თარიღი, სიმაღლე, მკლავის სიგრძე...)
data/mma/events.json       — ღონისძიებები
data/mma/state.json        — რომელი წლებია სრულად ჩამოტვირთული
"""
import concurrent.futures as cf
import datetime as dt
import json
import os
import re
import time
import urllib.request

OUT = "data/mma"
FIRST_YEAR = int(os.environ.get("MMA_FIRST_YEAR") or 2014)
SITE = "https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates={}"
CORE = "https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/{e}/competitions/{c}"
ATH = "https://sports.core.api.espn.com/v2/sports/mma/athletes/{}?lang=en"
UA = {"User-Agent": "Mozilla/5.0 (sportstats; github.com/merseysidel/sportstats)"}
MAX_REQ = int(os.environ.get("MMA_MAX_REQ") or 40000)
used = 0

STAT_KEYS = ["knockDowns", "totalStrikesLanded", "totalStrikesAttempted", "sigStrikesLanded", "sigStrikesAttempted",
             "head", "body", "leg", "dist", "clinch", "ground",
             "takedownsLanded", "takedownsAttempted", "submissions", "timeInControl", "reversals"]


def get(url, tries=3):
    global used
    used += 1
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            time.sleep(1.5 * (k + 1))
        except Exception:
            time.sleep(1.5 * (k + 1))
    return None


def load(name, default):
    p = f"{OUT}/{name}"
    return json.load(open(p)) if os.path.exists(p) else default


def save(name, obj):
    os.makedirs(OUT, exist_ok=True)
    json.dump(obj, open(f"{OUT}/{name}", "w"), ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def stats_row(d):
    if not d:
        return None
    s = {}
    for c in d.get("splits", {}).get("categories", []):
        for x in c.get("stats", []):
            s[x["name"]] = x.get("value") or 0
    if not s:
        return None
    L = lambda *ks: sum(s.get(k, 0) for k in ks)
    s["head"] = L("sigDistanceHeadStrikesLanded", "sigClinchHeadStrikesLanded", "sigGroundHeadStrikesLanded")
    s["body"] = L("sigDistanceBodyStrikesLanded", "sigClinchBodyStrikesLanded", "sigGroundBodyStrikesLanded")
    s["leg"] = L("sigDistanceLegStrikesLanded", "sigClinchLegStrikesLanded", "sigGroundLegStrikesLanded")
    s["dist"] = L("sigDistanceHeadStrikesLanded", "sigDistanceBodyStrikesLanded", "sigDistanceLegStrikesLanded")
    s["clinch"] = L("sigClinchHeadStrikesLanded", "sigClinchBodyStrikesLanded", "sigClinchLegStrikesLanded")
    s["ground"] = L("sigGroundHeadStrikesLanded", "sigGroundBodyStrikesLanded", "sigGroundLegStrikesLanded")
    return [round(s.get(k, 0) or 0) for k in STAT_KEYS]


def dec(o):
    try:
        return round(float(o["decimal"] if "decimal" in o else o["value"]), 3)
    except Exception:
        return None


def am2dec(a):
    try:
        a = float(a)
        return round(1 + (a / 100 if a > 0 else 100 / -a), 3)
    except Exception:
        return None


def odds_block(d, ids):
    """ESPN BET: ფავორიტი, KO/sub/decision, რაუნდების ტოტალი. ids = [A, B]"""
    if not d:
        return None
    items = d.get("items", [])
    it = next((x for x in items if "Live" not in x.get("provider", {}).get("name", "")), items[0] if items else None)
    if not it:
        return None
    out = {"bk": it.get("provider", {}).get("name", "")}
    for side in ("homeAthleteOdds", "awayAthleteOdds"):
        so = it.get(side) or {}
        ref = (so.get("athlete") or {}).get("$ref", "")
        m = re.search(r"/athletes/(\d+)", ref)
        if not m or m.group(1) not in ids:
            continue
        k = ids.index(m.group(1))
        cur = so.get("current") or so.get("close") or so.get("open") or {}
        ml = dec(cur.get("moneyLine") or {}) or am2dec(so.get("moneyLine"))
        vm = cur.get("victoryMethod") or {}
        for key, nm in (("ml", None), ("ko", "koTkoDq"), ("sub", "submission"), ("dec", "points")):
            v = ml if nm is None else dec(vm.get(nm) or {})
            if v:
                out.setdefault(key, [None, None])[k] = v
    if it.get("overUnder") is not None:
        out["ou"] = [it.get("overUnder"), am2dec(it.get("overOdds")), am2dec(it.get("underOdds"))]
    return out if len(out) > 1 else None


def rounds_of(c):
    try:
        return int(c.get("format", {}).get("regulation", {}).get("periods") or 3)
    except Exception:
        return 3


def detail(f, need_stats, need_odds):
    base = CORE.format(e=f["e"], c=f["i"])
    if need_stats:
        st = get(base + "/status?lang=en") or {}
        res = st.get("result") or {}
        f["m"] = res.get("displayName") or res.get("name") or ""
        f["md"] = res.get("description") or ""
        f["mr"] = st.get("period")
        f["mc"] = st.get("clock")
        f["s"] = [stats_row(get(f"{base}/competitors/{a}/statistics?lang=en")) for a in f["o"]]
    if need_odds:
        od = odds_block(get(base + "/odds?lang=en"), f["o"])
        if od:
            f["od"] = od
    return f


def main():
    state = load("state.json", {"years": []})
    events = load("events.json", {})
    fighters = load("fighters.json", {})
    now = dt.datetime.utcnow()
    years = list(range(FIRST_YEAR, now.year + 2))
    todo = []
    for y in years:
        fp = f"fights_{y}.json"
        fights = {f["i"]: f for f in load(fp, [])}
        if y in state["years"] and y < now.year - 0:
            continue  # სრულად ჩამოტვირთული წარსული წელი
        sb = get(SITE.format(y)) or {}
        for ev in sb.get("events", []):
            events[ev["id"]] = [ev.get("name", ""), ev.get("date", ""), ev.get("shortName", "")]
            for c in ev.get("competitions", []):
                comps = c.get("competitors", [])
                if len(comps) != 2:
                    continue
                comps = sorted(comps, key=lambda x: x.get("order", 9))
                ids = [x["id"] for x in comps]
                st = c.get("status", {}).get("type", {})
                done = bool(st.get("completed"))
                old = fights.get(c["id"], {})
                f = {"i": c["id"], "e": ev["id"], "t": c.get("date") or ev.get("date"), "wc": (c.get("type") or {}).get("abbreviation", ""),
                     "r": rounds_of(c), "o": ids, "n": [x.get("athlete", {}).get("displayName", "") for x in comps],
                     "rec": [((x.get("records") or [{}])[0]).get("summary", "") for x in comps],
                     "st": st.get("name", ""), "mn": c.get("status", {}).get("period"), "fl": [((x.get("athlete") or {}).get("flag") or {}).get("alt", "") for x in comps]}
                if done:
                    w = [x.get("winner") for x in comps]
                    f["w"] = 0 if w[0] else 1 if w[1] else -1
                for k in ("m", "md", "mr", "mc", "s", "od", "odchk"):
                    if k in old:
                        f[k] = old[k]
                if f["st"] in ("STATUS_CANCELED", "STATUS_POSTPONED"):
                    fights[c["id"]] = f
                    continue
                need_stats = done and "s" not in old
                need_odds = (not done) or ("od" not in old and "odchk" not in old)
                if done and "od" not in old:
                    f["odchk"] = 1
                fights[c["id"]] = f
                if need_stats or need_odds:
                    todo.append((y, f, need_stats, need_odds))
        state.setdefault("fights_tmp", {})[str(y)] = fights
    print(f"დეტალები დასაწერი: {len(todo)}")

    done_n = 0
    with cf.ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(detail, f, s, o) for (_, f, s, o) in todo]
        for fu in cf.as_completed(futs):
            done_n += 1
            if done_n % 500 == 0:
                print(f"  {done_n}/{len(todo)} | მოთხოვნები {used}")

    tmp = state.pop("fights_tmp", {})
    for y, fights in tmp.items():
        arr = sorted(fights.values(), key=lambda f: (f["t"] or "", f["i"]))
        save(f"fights_{y}.json", arr)
        y = int(y)
        complete = all(("s" in f) or f.get("w") is None or f["st"] in ("STATUS_CANCELED", "STATUS_POSTPONED") for f in arr)
        if y < now.year and complete and y not in state["years"]:
            state["years"].append(y)

    # მებრძოლები
    ids = set()
    for y in years:
        for f in load(f"fights_{y}.json", []):
            ids.update(f["o"])
    need = [i for i in ids if i not in fighters]
    print(f"მებრძოლები ჩამოსატვირთი: {len(need)}")

    def ath(i):
        d = get(ATH.format(i)) or {}
        if not d:
            return i, None
        return i, [d.get("displayName", ""), d.get("nickname", ""), (d.get("dateOfBirth") or "")[:10], d.get("height"), d.get("reach"),
                   (d.get("weightClass") or {}).get("text", ""), d.get("citizenship", ""), (d.get("association") or {}).get("name", ""),
                   d.get("gender", "")[:1]]

    with cf.ThreadPoolExecutor(max_workers=10) as ex:
        for i, row in ex.map(ath, need):
            if row:
                fighters[i] = row
    save("fighters.json", fighters)
    save("events.json", events)
    state["updated"] = now.strftime("%Y-%m-%dT%H:%MZ")
    save("state.json", state)
    print(f"მზადაა. მოთხოვნები: {used}, მებრძოლები: {len(fighters)}")


if __name__ == "__main__":
    main()
