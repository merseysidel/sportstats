"""ნუმეროლოგიისთვის: მოთამაშეების დაბადების თარიღები (API-Football) და
არა-ძირითადი (ევროთასების) გუნდების დაარსების თარიღები (Wikidata).

შედეგი: data/births.json
  {"p": {player_id: "DD.MM.YYYY"}, "t": {team_id: "DD.MM.YYYY"}, "tn": {team_id: "წყარო/შენიშვნა"}}
უკვე ნაპოვნს თავიდან აღარ ითხოვს.
"""
import glob
import json
import os
import sys
import time
import urllib.parse
import urllib.request

KEY = os.environ.get("API_FOOTBALL_KEY", "")
BASE = "https://v3.football.api-sports.io/"
BUDGET = int(os.environ.get("MAX_REQ") or 2500)
OUT = "data/births.json"
CORE = {"pl", "ll", "sa", "bl", "l1", "ed"}
EURO = {"ucl", "uel", "uecl"}
used = 0


def api(path, **params):
    global used
    if used >= BUDGET:
        raise RuntimeError("budget")
    time.sleep(0.25)
    used += 1
    url = BASE + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"x-apisports-key": KEY})
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            if d.get("errors"):
                print("  ⚠️", path, params, d["errors"])
                if isinstance(d["errors"], dict) and ("requests" in d["errors"] or "rateLimit" in d["errors"]):
                    raise RuntimeError("limit")
            return d
        except RuntimeError:
            raise
        except Exception as e:
            print("  ! ქსელი:", e)
            time.sleep(5)
    return {}


def ddmmyyyy(iso):
    if not iso or len(iso) < 10:
        return ""
    y, m, d = iso[:10].split("-")
    return f"{d}.{m}.{y}"


def wd(params):
    url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({**params, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": "sportstats-numerology/1.0 (github.com/merseysidel/sportstats)"})
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:
            print("  ! wikidata:", e)
            time.sleep(3)
    return {}


FOOTBALL_CLUB = {"Q476028", "Q103229495", "Q847017", "Q1194951", "Q17270000"}


def wikidata_founded(name, country, year):
    """აბრუნებს DD.MM.YYYY-ს, თუ Wikidata-ში დღის სიზუსტით წერია და წელი ემთხვევა API-ს."""
    queries = [name, f"{name} FC", f"FC {name}"]
    seen = set()
    for q in queries:
        res = wd({"action": "wbsearchentities", "search": q, "language": "en", "type": "item", "limit": 7})
        ids = [x["id"] for x in res.get("search", []) if x["id"] not in seen]
        seen.update(ids)
        if not ids:
            continue
        ent = wd({"action": "wbgetentities", "ids": "|".join(ids), "props": "claims"}).get("entities", {})
        for i in ids:
            cl = ent.get(i, {}).get("claims", {})
            p31 = {c["mainsnak"].get("datavalue", {}).get("value", {}).get("id") for c in cl.get("P31", [])}
            sport = {c["mainsnak"].get("datavalue", {}).get("value", {}).get("id") for c in cl.get("P641", [])}
            if not (p31 & FOOTBALL_CLUB or "Q2736" in sport):
                continue
            for c in cl.get("P571", []):
                v = c["mainsnak"].get("datavalue", {}).get("value", {})
                t, prec = v.get("time", ""), v.get("precision", 0)
                if prec >= 11 and len(t) >= 11:
                    yy, mm, dd = t[1:5], t[6:8], t[9:11]
                    if year and int(yy) != int(year):
                        continue
                    return f"{dd}.{mm}.{yy}", i
    return "", ""


def save(out):
    json.dump(out, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def main():
    if not KEY:
        print("❌ API_FOOTBALL_KEY არ არის")
        sys.exit(1)
    cfg = json.load(open("config.json"))
    out = json.load(open(OUT)) if os.path.exists(OUT) else {"p": {}, "t": {}, "tn": {}}
    for k in ("p", "t", "tn"):
        out.setdefault(k, {})

    # რომელი მოთამაშეები გვჭირდება (მიმდინარე + არქივი)
    sets = [("", cfg["season"])] + [(f"archive/{s}/", s) for s in cfg.get("archive", [])]
    need = {}
    for prefix, season in sets:
        for f in glob.glob(f"data/{prefix}players/*.json"):
            code = os.path.basename(f)[:-5]
            for pid in json.load(open(f)).get("names", {}):
                if pid not in out["p"]:
                    need.setdefault((code, season), set()).add(pid)
    total = sum(len(v) for v in need.values())
    print(f"მოთამაშეები დაბადების თარიღის გარეშე: {total}")
    ids = {c["code"]: c["id"] for c in cfg["competitions"]}

    try:
        # 1) ლიგის/თასის გვერდები — ერთ მოთხოვნაში 20 მოთამაშე
        for (code, season), pids in sorted(need.items(), key=lambda x: -len(x[1])):
            pids = {p for p in pids if p not in out["p"]}
            if not pids or code not in ids:
                continue
            page, pages = 1, 1
            while page <= pages and pids:
                d = api("players", league=ids[code], season=season, page=page)
                pages = d.get("paging", {}).get("total", 1) or 1
                for r in d.get("response", []):
                    pl = r.get("player", {})
                    b = ddmmyyyy((pl.get("birth") or {}).get("date"))
                    if b:
                        out["p"][str(pl["id"])] = b
                        pids.discard(str(pl["id"]))
                page += 1
                if used % 100 == 0:
                    json.dump(out, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"), sort_keys=True)
            print(f"  {code} {season}: გვერდები {pages}, დარჩა {len(pids)} | მოთხოვნები {used}")
        # 2) დანარჩენი სათითაოდ
        rest = sorted({p for v in need.values() for p in v if p not in out["p"]})
        print(f"სათითაოდ: {len(rest)}")
        for pid in rest:
            if used >= BUDGET - 150:
                break
            d = api("players/profiles", player=pid)
            for r in d.get("response", []):
                b = ddmmyyyy((r.get("player", {}).get("birth") or {}).get("date"))
                if b:
                    out["p"][pid] = b
            if used % 100 == 0:
                save(out)
    except RuntimeError as e:
        print("შეჩერდა:", e)

    # 3) ევროთასების არა-ძირითადი გუნდები → დაარსების თარიღი
    teams = {}
    for prefix, _ in sets:
        core_ids = set()
        for c in CORE:
            try:
                core_ids |= set(json.load(open(f"data/{prefix}comp/{c}.json"))["teams"].keys())
            except Exception:
                pass
        for c in EURO:
            try:
                for tid in json.load(open(f"data/{prefix}comp/{c}.json"))["teams"]:
                    if tid not in core_ids:
                        teams[tid] = 1
            except Exception:
                pass
    todo = [t for t in teams if t not in out["t"] and t not in out["tn"]]
    print(f"გუნდები დაარსების თარიღის გარეშე: {len(todo)}")
    save(out)
    for tid in todo:
        try:
            d = api("teams", id=tid)
        except RuntimeError:
            break
        r = (d.get("response") or [{}])[0].get("team", {})
        name, country, year = r.get("name", ""), r.get("country", ""), r.get("founded")
        date, qid = wikidata_founded(name, country, year) if name else ("", "")
        if date:
            out["t"][tid] = date
            out["tn"][tid] = f"wikidata {qid}"
        else:
            out["tn"][tid] = f"ვერ ვიპოვე ({name}, {country}, {year or '?'})"
        print(f"  {name}: {date or '—'}")
        if len(out["tn"]) % 20 == 0:
            save(out)

    json.dump(out, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    print(f"მზადაა: მოთამაშეები {len(out['p'])}, გუნდები {len(out['t'])}, მოთხოვნები {used}")


if __name__ == "__main__":
    main()
