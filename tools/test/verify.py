#!/usr/bin/env python3
"""
WORD EATER v0.2 自動確認スクリプト：
- 本物記事・オカルト/スピ/ムー記事・悪魔記事が外見上ネタバレせず混在しているか
- 記事からの自己推理討伐：
  1. 間違えた単語（「倉庫」）を食べる → ニュースから「倉庫」は消えるが、元凶（爆弾）は死なない（verdict = wrong_target）
  2. ただのオカルト記事（「満月の波動」）で「波動」を食べる → 「波動」は消えるが、もともと悪魔はいなかった（verdict = false_alarm）
  3. 恐怖度（FEAR）比較：「波動」vs「地震」vs「爆弾」で HP・攻撃力が明確に違うか
  4. 弱点 3 種（火薬・導火線・鋼鉄）を先に喰らって「爆弾」と戦うと装甲0%＆シナジー発動、的中討伐で solvedIncidentCount が増えるか
- コンソールエラー 0 件＆スマホ 390x844 / PC 1280x800 撮影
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
    out_dir = Path(sys.argv[2] if len(sys.argv) > 2 else "out/verify_v2")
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

            page.route(
                "https://ja.wikipedia.org/**",
                lambda route: route.fulfill(status=200, content_type="application/json", body="{}"),
            )

            page.goto(url, wait_until="networkidle")
            page.wait_for_selector(".hero-card", timeout=5000)
            page.wait_for_timeout(250)

            initial_state = page.evaluate("() => window.__wordEater.state()")
            page.screenshot(path=str(out_dir / "01_mobile_clean_news.png"))

            # 2. 不思議・怪異タブを開いて本物オカルト記事と悪魔記事が同じ見た目で並ぶことを確認
            page.click('button[data-cat="occult"]')
            page.wait_for_timeout(200)
            page.screenshot(path=str(out_dir / "02_mobile_occult_tab.png"))

            # 3. 爆弾事件の記事（ネタバレなし）を開き、共通の正体推理パネルを撮影
            page.evaluate("() => window.__wordEater.openArticle('devil-news-bomb')")
            page.wait_for_timeout(200)
            page.screenshot(path=str(out_dir / "03_mobile_deduction_modal.png"))
            page.click("#btn-close-article")
            page.wait_for_timeout(150)

            # 4. 恐怖度（FEAR）比較テスト：「波動」vs「地震」vs「爆弾」
            fear_compare = page.evaluate("""() => {
                const check = (w) => {
                    const f = window.__wordEater.evalFear(w);
                    window.__wordEater.startBattle(w);
                    const b = window.__wordEater.getBattle();
                    const res = { word: w, fear: f.totalFear, rank: f.rankLabel, hp: b.enemyMaxHp, atk: b.devil.atk, armor: b.enemyEffectiveArmor };
                    b.retreat();
                    return res;
                };
                return [check('波動'), check('倉庫'), check('地震'), check('爆弾')];
            }""")

            # 5. 誤推理テスト：「臨海第4埠頭」の記事に対して間違えて「倉庫」を食べる → 倉庫は消えるが元凶(bomb)は死なない
            wrong_res = page.evaluate("() => window.__wordEater.eatWord('倉庫', 'devil-news-bomb')")

            # 6. 空振りテスト：本物のスピ記事（満月の波動）に対して「波動」を食べる → 波動は消えるが false_alarm
            false_alarm_res = page.evaluate("() => window.__wordEater.eatWord('波動', 'fb-occ-01')")

            # 7. 弱点3種を先に食べてから「爆弾」と戦う＋バトル撮影
            page.evaluate("""() => {
                window.__wordEater.eatWord('火薬');
                window.__wordEater.eatWord('導火線');
                window.__wordEater.eatWord('鉄');
                window.__wordEater.startBattle('爆弾', 'devil-news-bomb');
                const b = window.__wordEater.getBattle();
                b.actionSlash();
                b.actionBite();
                b.update(0.04);
            }""")
            page.wait_for_timeout(200)
            bomb_synergy = page.evaluate("""() => {
                const b = window.__wordEater.getBattle();
                return { fear: b.fearScore, armor: b.enemyEffectiveArmor, counters: b.activeCounterNotes };
            }""")
            page.screenshot(path=str(out_dir / "04_mobile_fear_battle.png"))
            page.click("#btn-battle-retreat")
            page.wait_for_timeout(150)

            # 8. 正解「爆弾」を捕食して元凶撃破（culprit_killed）
            culprit_res = page.evaluate("() => window.__wordEater.eatWord('爆弾', 'devil-news-bomb')")
            page.click('button[data-cat="all"]')
            page.wait_for_timeout(200)
            final_state = page.evaluate("() => window.__wordEater.state()")

            # 9. リロード復元チェック＋PC 2カラム撮影
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".hero-card", timeout=5000)
            reloaded_state = page.evaluate("() => window.__wordEater.state()")
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "05_pc_v2_news.png"))

            browser.close()

            report = {
                "errors": errors,
                "initial": initial_state,
                "fear_compare": fear_compare,
                "wrong_target_test": wrong_res,
                "false_alarm_test": false_alarm_res,
                "bomb_synergy": bomb_synergy,
                "culprit_hit_test": culprit_res,
                "final_state": final_state,
                "reloaded_custom_words": reloaded_state["customEatenWords"],
                "reloaded_eaten_count": reloaded_state["totalEatenConcepts"],
            }
            print(json.dumps(report, ensure_ascii=False, indent=2))
            if errors:
                sys.exit(1)
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
