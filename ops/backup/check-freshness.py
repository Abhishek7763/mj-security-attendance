#!/usr/bin/env python3
"""Check UTC backup set directory names with COMPLETE markers from rclone lsjson."""
import datetime as dt
import json
import sys

def check(entries, now):
    latest = None
    for entry in entries:
        path = entry.get("Path", "")
        if not path.endswith("/COMPLETE") or entry.get("IsDir"):
            continue
        stamp = entry.get("ModTime", "")
        try:
            when = dt.datetime.fromisoformat(stamp.replace("Z", "+00:00"))
            if when.tzinfo is None or when > now:
                continue
        except (ValueError, TypeError):
            continue
        latest = when if latest is None else max(latest, when)
    return latest is not None and now - latest <= dt.timedelta(hours=26)

if __name__ == "__main__":
    if "--self-test" in sys.argv:
        now = dt.datetime(2026, 11, 29, 12, tzinfo=dt.timezone.utc)
        def entry(hours):
            return {"Path":"test/COMPLETE","ModTime":(now-dt.timedelta(hours=hours)).isoformat(),"IsDir":False}
        assert check([entry(1)], now)
        assert check([entry(26)], now)
        assert not check([entry(27)], now)
        assert not check([entry(-1)], now)
        assert not check([], now)
        assert not check([{"Path":"test/archive.age","ModTime":now.isoformat()}],now)
        print("Freshness self-test passed")
    else:
        try:
            ok = check(json.load(sys.stdin),dt.datetime.now(dt.timezone.utc))
        except (ValueError, TypeError, AttributeError):
            ok = False
        print("Backup marker fresh" if ok else "Backup marker missing, stale or invalid")
        sys.exit(0 if ok else 1)
