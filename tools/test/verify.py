#!/usr/bin/env python3
"""
WORD EATER v0.3 自動確認スクリプト：
1. 記事詳細モーダルに読者コメント欄が表示され、概念消滅・辻褄合わせが適用されるか
2. 「雨」捕食で「火薬」の恐怖度（FEAR）が玉突き上昇するか
3. 「雷・電気」捕食で ① 辻褄合わせ言い換え（スマホ→黒いガラス板）発動、② 印刷新聞モード（monochrome-paper）化、
   ③ 世界改変号外記事の出現、④ 「闇」の FEAR 上昇が起きるか
4. 「鋼鉄」捕食でバトル副作用 weaken-steel-blade、「数字」捕食で hideNumbers が発動するか
5. 自由入力「猫」捕食時に Wikipedia API（モック）から関連語を連鎖取得し dynamicCascades に保存・消去するか
6. バトル完了（捕食）で波及レポート（連鎖ツリー）が描画され、リロード後もセーブ復元されるか
7. コンソールエラー 0 件 ＆ スマホ（390x844）＋ PC（1280x800）撮影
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
    out_dir = Path(sys.argv[2] if len(sys.argv) > 2 else "out/verify_v3")
    out_dir.mkdir(parents=True, exist_ok=True)

    httpd, port = start_server(dist_dir)
    url = f"http://127.0.0.1:{port}/index.html"
    errors = []

    wiki_mock_payload = json.dumps({
        "query": {
            "pages": {
                "1": {
                    "title": "ネコ",
                    "extract": "ネコは食肉目ネコ科に属する小型の動物で、ペットとして世界中で飼われている。",
                    "links": [
                        {"title": "ペット"},
                        {"title": "動物"},
                        {"title": "哺乳類"},
                    ],
                }
            }
        }
    }, ensure_ascii=False)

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

            # Wikipedia REST (注目の記事) は空JSON、Wikipedia Query API (波及関連語) はモックを返す
            page.route(
                "https://ja.wikipedia.org/api/rest_v1/**",
                lambda route: route.fulfill(status=200, content_type="application/json", body="{}"),
            )
            page.route(
                "https://ja.wikipedia.org/w/api.php**",
                lambda route: route.fulfill(
                    status=200, content_type="application/json", body=wiki_mock_payload
                ),
            )

            page.goto(url, wait_until="networkidle")
            page.wait_for_selector(".hero-card", timeout=5000)
            page.wait_for_timeout(200)

            # 1. 記事詳細モーダルを開き、読者コメント欄が存在することを確認＆撮影
            page.evaluate("() => window.__wordEater.openArticle('devil-news-bomb')")
            page.wait_for_selector("#modal-comments-section .comment-item", timeout=3000)
            comment_count = page.locator("#modal-comments-section .comment-item").count()
            page.screenshot(path=str(out_dir / "01_mobile_article_comments.png"))
            page.click("#btn-close-article")
            page.wait_for_timeout(150)

            # 2. 雨捕食 → 火薬の FEAR が上がるか確認
            gunpowder_fear_before = page.evaluate("() => window.__wordEater.evalFear('火薬')")
            page.evaluate("() => window.__wordEater.eat('rain')")
            gunpowder_fear_after = page.evaluate("() => window.__wordEater.evalFear('火薬')")

            # 3. 電気（thunder）をバトルから実際に捕食して波及レポートUIを撮影！
            dark_fear_before = page.evaluate("() => window.__wordEater.evalFear('闇')")
            page.evaluate("""() => {
                window.__wordEater.startBattle('電気', 'devil-news-thunder');
                const b = window.__wordEater.getBattle();
                b.enemyHp = 10;
                b.actionEat();
                for (let i = 0; i < 25; i++) b.update(0.05);
            }""")
            page.wait_for_selector("#battle-ripple-report:not(.hidden)", timeout=3000)
            ripple_report_lines = page.locator("#battle-ripple-report .ripple-line").count()
            page.screenshot(path=str(out_dir / "02_mobile_battle_ripple_report.png"))
            page.click("#btn-battle-back-news")
            page.wait_for_timeout(200)

            dark_fear_after = page.evaluate("() => window.__wordEater.evalFear('闇')")
            after_thunder = page.evaluate("""() => ({
                state: window.__wordEater.state(),
                ripple: window.__wordEater.getRippleState(),
                hasPaperClass: document.body.classList.contains('meta-paper-print'),
                refreshLabel: document.getElementById('btn-refresh-news').textContent,
                rewriteDomCount: document.querySelectorAll('.rewritten-token').length,
            })""")
            page.screenshot(path=str(out_dir / "03_mobile_paper_print_rewritten.png"))

            # 4. 鋼鉄＋数字を捕食し、バトルでの副作用（斬撃弱体化＋HP数値隠蔽）を確認
            page.evaluate("""() => {
                window.__wordEater.eat('steel');
                window.__wordEater.eat('number');
                window.__wordEater.startBattle('爆弾', 'devil-news-bomb');
            }""")
            page.wait_for_timeout(180)
            battle_side_effects = page.evaluate("""() => {
                const b = window.__wordEater.getBattle();
                const snap = b.getSnapshot();
                return {
                    hideNumbers: snap.hideNumbers,
                    steelWeakened: snap.steelWeakened,
                    hpText: document.getElementById('battle-enemy-hp-text').textContent,
                    notes: snap.activeCounters,
                };
            }""")
            page.screenshot(path=str(out_dir / "04_mobile_battle_meta_erosion.png"))
            page.click("#btn-battle-retreat")
            page.wait_for_timeout(150)

            # 5. 未知の自由入力語「猫」を捕食＋Wikipedia API関連語取得確認
            page.evaluate("() => window.__wordEater.eatWord('猫')")
            wiki_related = page.evaluate("() => window.__wordEater.triggerWikiRipple('猫')")
            page.wait_for_timeout(200)
            after_wiki = page.evaluate("() => window.__wordEater.state()")

            # 6. リロード復元チェック＋PC 1280x800 撮影
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".hero-card", timeout=5000)
            page.wait_for_timeout(250)
            reloaded = page.evaluate("""() => ({
                state: window.__wordEater.state(),
                hasPaperClass: document.body.classList.contains('meta-paper-print'),
                collapseText: document.getElementById('collapse-value').textContent,
            })""")
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "05_pc_v3_rippled_paper.png"))

            browser.close()

            report = {
                "errors": errors,
                "comment_count": comment_count,
                "gunpowder_fear_before_rain": gunpowder_fear_before["totalFear"],
                "gunpowder_fear_after_rain": gunpowder_fear_after["totalFear"],
                "gunpowder_ripple_shift": gunpowder_fear_after["rippleShift"],
                "dark_fear_before_thunder": dark_fear_before["totalFear"],
                "dark_fear_after_thunder": dark_fear_after["totalFear"],
                "ripple_report_lines": ripple_report_lines,
                "after_thunder": after_thunder,
                "battle_side_effects": battle_side_effects,
                "wiki_related_for_cat": wiki_related,
                "dynamic_cascades_after_wiki": after_wiki["dynamicCascades"],
                "reloaded": reloaded,
            }
            print(json.dumps(report, ensure_ascii=False, indent=2))
            if errors:
                sys.exit(1)
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
