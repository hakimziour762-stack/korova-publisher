#!/usr/bin/env python3
"""KOROVA Scheduler — الجدولة من داخل GitHub (بلا Cloudflare، بلا ووركر، بلا PAT)."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone

LOOKBACK_MIN = 25 if os.environ.get("GITHUB_EVENT_NAME") != "workflow_dispatch" else int(os.environ.get("LOOKBACK_MIN", "240"))
DEDUPE_TOLERANCE = timedelta(minutes=3)
JOBS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scheduler-jobs.json")

ROTATION = [
    "tactical_secrets,historical_comparisons,transfer_analysis",
    "unforgettable_stories,algerian_memory,numbers_tell",
    "future_talents",
]


def cycle_for(dt):
    return int((dt.timestamp() + 3600) // 86400) % 3


def hours_match(spec, hour):
    if spec == "*" or spec is None:
        return True
    if isinstance(spec, str) and spec.startswith("*/"):
        step = int(spec[2:])
        return step > 0 and hour % step == 0
    if isinstance(spec, list):
        return hour in spec
    return False


def slots_in_window(job, start, end):
    out = []
    t = start.astimezone(timezone.utc).replace(second=0, microsecond=0)
    end = end.astimezone(timezone.utc)
    while t <= end:
        if t.minute in job.get("minutes", []) and hours_match(job.get("hours", "*"), t.hour):
            out.append(t)
        t += timedelta(minutes=1)
    return out


def gh(*args):
    res = subprocess.run(["gh", *args], capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError("gh %s → %s: %s" % (" ".join(args), res.returncode, (res.stderr or res.stdout)[:300]))
    return res.stdout


def last_runs(wf):
    try:
        raw = gh("run", "list", "--workflow", wf, "--limit", "12", "--json", "createdAt,event")
        return [datetime.fromisoformat(r["createdAt"].replace("Z", "+00:00")) for r in json.loads(raw or "[]")]
    except Exception as exc:
        print("::warning title=scheduler::ما قدرتش نقرا runs تاع %s: %s" % (wf, exc))
        return []


def already_handled(wf, slot, cache):
    if wf not in cache:
        cache[wf] = last_runs(wf)
    return any(slot - DEDUPE_TOLERANCE <= created for created in cache[wf])


def resolve_inputs(job, slot):
    inputs = dict(job.get("inputs") or {})
    if inputs.get("types") == "rotation":
        inputs["types"] = ROTATION[cycle_for(slot)]
    return inputs


def main():
    fake = os.environ.get("FAKE_NOW")
    now = datetime.fromisoformat(fake) if fake else datetime.now(timezone.utc)
    start = now - timedelta(minutes=LOOKBACK_MIN)
    try:
        with open(JOBS_PATH, encoding="utf-8") as fh:
            jobs = json.load(fh)
    except Exception as exc:
        print("::error title=scheduler::ما قدرتش نقرا scheduler-jobs.json: %s" % exc)
        return 1

    ref = os.environ.get("TARGET_REF") or "main"
    cache = {}
    fired, skipped, failed = [], [], []

    for job in jobs:
        wf = job["wf"]
        for slot in slots_in_window(job, start, now):
            if already_handled(wf, slot, cache):
                skipped.append("%s@%s" % (wf, slot.strftime("%H:%M")))
                continue
            inputs = resolve_inputs(job, slot)
            args = ["workflow", "run", wf, "--ref", ref]
            for key, value in inputs.items():
                args += ["-f", "%s=%s" % (key, value)]
            try:
                gh(*args)
                fired.append("%s@%s %s" % (wf, slot.strftime("%H:%M"), json.dumps(inputs, ensure_ascii=False)))
                cache.setdefault(wf, []).append(now)
            except Exception as exc:
                failed.append("%s@%s: %s" % (wf, slot.strftime("%H:%M"), exc))
            break

    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    lines = [
        "## KOROVA Scheduler",
        "- الوقت (UTC): `%s`" % now.strftime("%Y-%m-%d %H:%M"),
        "- النافذة: آخر %d دقيقة" % LOOKBACK_MIN,
        "- ✅ تطلق: **%d**" % len(fired),
    ]
    for item in fired:
        lines.append("  - `%s`" % item)
    if skipped:
        lines.append("- ⏭️ تخطى (ديجا تدار): %d — %s" % (len(skipped), ", ".join(skipped[:6])))
    if failed:
        lines.append("- ❌ فشل: %d" % len(failed))
        for item in failed:
            lines.append("  - `%s`" % item)

    print("\n".join(lines))
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")

    for item in failed:
        print("::warning title=scheduler::%s" % item)
    return 0


if __name__ == "__main__":
    sys.exit(main())
