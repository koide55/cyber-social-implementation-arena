#!/usr/bin/env python3
"""締切前の集中を模して、実機で何が起きるかを測る。

  python3 tools/crunch.py --students 6 --scenario lec01_computation_comprehension

学生が同時に受験し終える場面を作る。見るのは速さではなく、
**静かに壊れていないか**である。

推論が制限時間を超えると、採点は deterministic_fallback（字数などから
機械的に出す代替値）に落ちる。HTTP は 200 を返し、画面には点数が出るので、
測らないと気づけない。この道具はそれを数える。

計算機を替えたら測り直すこと。手元の Mac で決めた既定値は、
GPU の載った計算機には移らない。
"""
import argparse
import json
import threading
import time
import urllib.error
import urllib.request

# 講義固有語を含む、それらしい長さの回答。中身の質は測らない。
ANSWER = (
    "講義で扱った考え方を自分の言葉で整理すると、次のようになります。"
    "まず定義を押さえたうえで、なぜその限界が生じるのかを原理から追う必要があります。"
    "身近な例に置き換えると理解しやすく、実務では見積もりの前提として効いてきます。"
    "ただし、この部分は自信がありません。"
)


def post(base, path, body, timeout):
    request = urllib.request.Request(
        base + path,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read())
    except Exception as exc:  # noqa: BLE001
        return 0, {"error": f"{type(exc).__name__}: {exc}"}


def student(index, args, results):
    started = time.time()
    status, payload = post(
        args.base,
        "/api/sessions",
        {
            "scenario_id": args.scenario,
            "student_id": f"BENCH{index:03d}",
            "student_name": f"負荷試験{index}",
        },
        args.timeout,
    )
    if status not in (200, 201):
        results.append((index, status, payload.get("error", ""), 0.0, ""))
        return

    session_id = payload["session"]["id"]
    for _ in range(args.max_turns):
        status, payload = post(
            args.base, f"/api/sessions/{session_id}/answer",
            {"answer": ANSWER}, args.timeout,
        )
        if status != 200:
            results.append(
                (index, status, payload.get("error", "")[:70], time.time() - started, "")
            )
            return
        if payload.get("completed"):
            break
    else:
        results.append((index, 0, "問が終わらない", time.time() - started, ""))
        return

    score = payload.get("score", {})
    results.append(
        (
            index, 200, f"得点{score.get('total_score')}",
            time.time() - started, score.get("scoring_source", "?"),
        )
    )


def queue_stats(base):
    try:
        with urllib.request.urlopen(base + "/api/queue", timeout=10) as response:
            return json.loads(response.read())
    except Exception:  # noqa: BLE001
        return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8000")
    parser.add_argument("--students", type=int, default=6)
    parser.add_argument("--scenario", default="lec01_computation_comprehension")
    parser.add_argument("--timeout", type=float, default=1800.0)
    parser.add_argument("--max-turns", type=int, default=30)
    args = parser.parse_args()

    results: list[tuple] = []
    threads = [
        threading.Thread(target=student, args=(i, args, results))
        for i in range(args.students)
    ]
    started = time.time()
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    wall = time.time() - started

    print(f"\n学生 {args.students}人が同時に受験（全体 {wall:.0f}秒）\n")
    fallback = 0
    refused = 0
    broken = 0
    for index, status, message, elapsed, source in sorted(results):
        mark = ""
        if source == "deterministic_fallback":
            fallback += 1
            mark = "  ← 採点が代替値（LLM に届いていない）"
        elif status == 503:
            refused += 1
            mark = "  ← 順番待ちで断られた"
        elif status == 502:
            broken += 1
            mark = "  ← 推論に届いていない（モデル名か口の設定）"
        elif status != 200:
            broken += 1
            mark = "  ← 通っていない"
        print(f"  学生{index:<3} HTTP {status:<4} {elapsed:6.1f}秒  {message}{mark}")

    stats = queue_stats(args.base)
    if stats:
        inference = stats["inference"]
        observations = stats["observations"]
        print(
            f"\n  推論: 並列{inference['limit']} 通過{inference['admitted']}"
            f" 拒否{inference['rejected']}"
            f" 平均待ち{inference['mean_wait_seconds']}秒"
            f" 最長{inference['max_wait_seconds']}秒"
        )
        print(
            f"  所見: 待ち{observations['pending']} 作成中{observations['running']}"
            f" 完了{observations['done']} 失敗{observations['failed']}"
        )

    print()
    if broken:
        # 設定が通っていないだけで、負荷の測定になっていない。
        # ここを「異常なし」と出していたので直した。
        print(f"  ✗ {broken}人が受験できていない。負荷は測れていない。")
        print("     推論の口とモデル名を確かめること:")
        print("       curl -s http://127.0.0.1:11434/api/tags | python3 -m json.tool")
        print(f"       curl -s {args.base}/api/settings | python3 -m json.tool")
    if fallback:
        print(f"  ✗ {fallback}人が代替値で採点された。並列数か制限時間を見直すこと。")
    if refused:
        print(f"  △ {refused}人が断られた。画面は自動で出し直すが、深すぎないか確かめること。")
    if not broken and not fallback and not refused:
        print("  ✓ 全員が本物の採点で通った。")
    print()
    return 1 if (broken or fallback) else 0


if __name__ == "__main__":
    raise SystemExit(main())
