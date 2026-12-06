#!/usr/bin/env python3
"""生成 GitHub 热门分类榜单数据（data/trending.json）。

使用 GitHub Search API，不需要第三方依赖。
可通过环境变量 GITHUB_TOKEN 或 --token 传入 Token 以提高 API 限额。
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List

API_ROOT = "https://api.github.com"
DEFAULT_CONFIG = Path(__file__).resolve().parent.parent / "config.json"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="生成 GitHub 中文雷达的热门分类数据")
    parser.add_argument("--config", default=str(DEFAULT_CONFIG), help="配置文件路径")
    parser.add_argument("--output", default="data/trending.json", help="输出 JSON 路径")
    parser.add_argument(
        "--token",
        default=os.environ.get("GITHUB_TOKEN", ""),
        help="GitHub Token（默认读取环境变量 GITHUB_TOKEN）",
    )
    parser.add_argument("--limit", type=int, default=0, help="只处理前 N 个分类，调试用")
    parser.add_argument("--timeout", type=int, default=20, help="单次请求超时秒数")
    parser.add_argument("--dry-run", action="store_true", help="只打印查询，不发起网络请求")
    return parser.parse_args()


def load_config(path: str) -> Dict[str, Any]:
    config_path = Path(path)
    if not config_path.exists():
        raise FileNotFoundError(f"找不到配置文件：{config_path}")
    with config_path.open("r", encoding="utf-8") as handle:
        config = json.load(handle)
    if not isinstance(config.get("categories"), list) or not config["categories"]:
        raise ValueError("配置文件中 categories 不能为空")
    return config


def build_query(category: Dict[str, Any], min_stars: int, recent_date: str) -> str:
    parts: List[str] = []

    topics = category.get("topics") or []
    if topics:
        parts.append(" ".join(f"topic:{topic}" for topic in topics))

    languages = category.get("languages") or []
    if languages:
        parts.append(" ".join(f"language:{language}" for language in languages))

    parts.append(f"stars:>={min_stars}")
    parts.append(f"pushed:>={recent_date}")
    return " ".join(parts)


def fetch_json(url: str, token: str, timeout: int) -> Dict[str, Any]:
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "github-trending-zh",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    request = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        body = error.read().decode("utf-8", "ignore")
        try:
            message = json.loads(body).get("message", body[:200])
        except json.JSONDecodeError:
            message = body[:200]
        raise RuntimeError(f"HTTP {error.code}: {message}") from error
    except urllib.error.URLError as error:
        raise RuntimeError(f"网络错误：{error.reason}") from error


def search_repos(query: str, per_page: int, token: str, timeout: int, sort: str) -> List[Dict[str, Any]]:
    url = API_ROOT + "/search/repositories?" + urllib.parse.urlencode(
        {"q": query, "sort": sort, "order": "desc", "per_page": per_page}
    )

    last_error = None
    for attempt in range(2):
        try:
            data = fetch_json(url, token, timeout)
            return data.get("items", [])
        except RuntimeError as error:
            last_error = error
            message = str(error).lower()
            if "403" in message or "rate limit" in message:
                time.sleep(2)
                continue
            break

    print(f"  ⚠ 抓取失败（{sort}）：{last_error}", file=sys.stderr)
    return []


def compute_heat(repo: Dict[str, Any], pushed_at: Any, now: datetime) -> int:
    try:
        pushed = datetime.fromisoformat(str(pushed_at).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        pushed = now

    days = max(0.0, (now - pushed).total_seconds() / 86400)
    recency = max(0.0, 30 - days) * 8
    stars = repo.get("stargazers_count") or 0
    forks = repo.get("forks_count") or 0
    return round(stars + forks * 2 + recency)


def map_repo(repo: Dict[str, Any], now: datetime) -> Dict[str, Any]:
    owner = repo.get("owner") or {}
    pushed_at = repo.get("pushed_at")

    return {
        "id": repo.get("id"),
        "name": repo.get("name"),
        "full_name": repo.get("full_name"),
        "owner": {
            "login": owner.get("login"),
            "avatar_url": owner.get("avatar_url"),
        },
        "html_url": repo.get("html_url"),
        "description": repo.get("description") or "",
        "language": repo.get("language") or "",
        "topics": repo.get("topics") or [],
        "stargazers_count": repo.get("stargazers_count") or 0,
        "forks_count": repo.get("forks_count") or 0,
        "open_issues_count": repo.get("open_issues_count") or 0,
        "pushed_at": pushed_at,
        "created_at": repo.get("created_at"),
        "default_branch": repo.get("default_branch") or "main",
        "heat_score": compute_heat(repo, pushed_at, now),
    }


def generate(config: Dict[str, Any], token: str, timeout: int, limit: int) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    settings = config.get("trending") or {}
    min_stars = int(settings.get("minStars", 50))
    days = int(settings.get("recentDays", 30))
    per_category = int(settings.get("perCategory", 10))
    recent_date = (now - timedelta(days=days)).date().isoformat()

    categories = config["categories"]
    if limit > 0:
        categories = categories[:limit]

    output_categories = []

    for index, category in enumerate(categories, start=1):
        name = category.get("name") or category.get("id")
        query = build_query(category, min_stars, recent_date)
        print(f"[{index}/{len(categories)}] {name}")
        print(f"  q = {query}")

        top_items = search_repos(query, per_category, token, timeout, "stars")
        trend_items = search_repos(query, per_category, token, timeout, "updated")

        top = [map_repo(item, now) for item in top_items]
        trending = [map_repo(item, now) for item in trend_items]

        if not trending:
            trending = sorted(top, key=lambda repo: repo.get("pushed_at") or "", reverse=True)

        output_categories.append(
            {
                "id": category.get("id"),
                "name": name,
                "icon": category.get("icon", ""),
                "generated_at": now.isoformat(),
                "top": top,
                "trending": trending,
            }
        )

    return {
        "generated_at": now.isoformat(),
        "source": "github-actions",
        "configVersion": config.get("version", 1),
        "categories": output_categories,
    }


def main() -> int:
    args = parse_args()
    config = load_config(args.config)

    categories = config["categories"]
    if args.limit > 0:
        categories = categories[: args.limit]

    if args.dry_run:
        settings = config.get("trending") or {}
        min_stars = int(settings.get("minStars", 50))
        days = int(settings.get("recentDays", 30))
        recent_date = (datetime.now(timezone.utc) - timedelta(days=days)).date().isoformat()

        for category in categories:
            print(f"- {category.get('name') or category.get('id')}")
            print(f"  {build_query(category, min_stars, recent_date)}")
        return 0

    data = generate(config, args.token, args.timeout, args.limit)

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    count = sum(len(category["top"]) for category in data["categories"])
    print(f"✅ 已写入 {output_path}：{len(data['categories'])} 个分类，{count} 条星标榜记录")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (FileNotFoundError, ValueError, json.JSONDecodeError) as error:
        print(f"❌ 配置错误：{error}", file=sys.stderr)
        raise SystemExit(1)
