#!/usr/bin/env python3
"""
WORD EATER 自動確認スクリプト：
- dist/ を配信し Playwright でスマホ（390x844）と PC（1280x800）を撮影
- コンソールエラー検査
- 自律捕食（プレイしていない間の語彙減少）の早送り計測
- 弱点捕食シナジー（爆弾の悪魔の装甲・火力・スキル封じ）検証
- セーブ＆リロード復元チェック
"""
import functools
import http.server
import json
import socketserver
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server(dist_dir: str):
    handler = functools.partial(QuietHandler, directory=dist_dir)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def main():
    dist_dir = sys.argv[1] if len(sys.argv) > 1 else "dist"
    out_dir = Path(sys.argv[2] if len(sys.argv) > 2 else "out/verify")
    out_dir.mkdir(parents=True, exist_ok=True)

    httpd, port = start_server(dist_dir)
    url = f"http://127.0.0.1:{port}/index.html"
    errors = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--no-sandbox"])
            page = browser.new_page(viewport={"width": 390, "height": 844})
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on(
                "console",
                lambda msg: errors.append(f"console.{msg.type}: {msg.text}")
                if msg.type == "error"
                else None,
            )

            # 外部Wikipedia APIはテスト時は空JSONで即応してローカル完結で安定計測
            page.route(
                "https://ja.wikipedia.org/**",
                lambda route: route.fulfill(status=200, content_type="application/json", body="{}"),
            )

            page.goto(url, wait_until="networkidle")
            page.wait_for_selector(".hero-card", timeout=5000)
            page.wait_for_timeout(300)

            initial_state = page.evaluate("() => window.__wordEater.state()")
            page.screenshot(path=str(out_dir / "01_mobile_news_initial.png"))

            # 2. 爆弾の悪魔の記事詳細モーダルを開く
            page.evaluate("() => window.__wordEater.openArticle('devil-news-bomb')")
            page.wait_for_timeout(200)
            page.screenshot(path=str(out_dir / "02_mobile_boss_article.png"))
            page.click("#btn-close-article")
            page.wait_for_timeout(150)

            # 3. 弱点未捕食での爆弾の悪魔ステータスを計測
            bomb_before = page.evaluate("""() => {
                window.__wordEater.startBattle('bomb');
                const b = window.__wordEater.getBattle();
                const info = { armor: b.enemyEffectiveArmor, powerScale: b.enemyPowerScale, counters: b.activeCounterNotes.length };
                b.retreat();
                return info;
            }""")

            # 4. 自律捕食（240秒早送り）を計測
            page.evaluate("() => window.__wordEater.step(1, 240)")
            page.wait_for_timeout(250)
            after_autohunt = page.evaluate("() => window.__wordEater.state()")

            # 5. さらに弱点3種（火薬・導火線・鋼鉄）を捕食し、紙面の概念消滅を撮影
            page.evaluate("""() => {
                window.__wordEater.eat('gunpowder');
                window.__wordEater.eat('fuse');
                window.__wordEater.eat('steel');
            }""")
            page.wait_for_timeout(300)
            after_counters = page.evaluate("() => window.__wordEater.state()")
            page.screenshot(path=str(out_dir / "03_mobile_news_erased.png"))

            # 6. 弱点3種捕食後の爆弾の悪魔バトル（装甲0%＆スキル不発シナジー確認＋戦闘撮影）
            bomb_after = page.evaluate("""() => {
                window.__wordEater.startBattle('bomb');
                const b = window.__wordEater.getBattle();
                b.actionSlash();
                b.actionBite();
                b.update(0.04);
                return {
                    armor: b.enemyEffectiveArmor,
                    powerScale: b.enemyPowerScale,
                    counters: b.activeCounterNotes,
                    enemyHpAfterCombo: b.enemyHp,
                    enemyMaxHp: b.enemyMaxHp
                };
            }""")
            page.wait_for_timeout(220)
            page.screenshot(path=str(out_dir / "04_mobile_battle.png"))
            page.click("#btn-battle-retreat")
            page.wait_for_timeout(150)

            # 7. リロード後のセーブ復元チェック
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".hero-card", timeout=5000)
            reloaded_state = page.evaluate("() => window.__wordEater.state()")

            # 8. PC 1280x800 での 2 カラム紙面撮影
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "05_pc_news_erased.png"))

            browser.close()

            report = {
                "errors": errors,
                "initial": initial_state,
                "after_240s_autohunt": after_autohunt,
                "after_counters_eaten": after_counters,
                "bomb_before_counters": bomb_before,
                "bomb_after_counters": bomb_after,
                "reloaded_eaten_count": reloaded_state["eatenCount"],
            }
            print(json.dumps(report, ensure_ascii=False, indent=2))
            if errors:
                sys.exit(1)
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
