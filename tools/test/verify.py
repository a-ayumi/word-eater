#!/usr/bin/env python3
"""
WORD EATER v0.4 自動確認スクリプト：
1. 34体の悪魔（うち日常の雑魚悪魔16体）＋日常ダミー記事が紙面に自然混在しているか
2. 雑魚悪魔（靴下）とボス悪魔（爆弾）の恐怖度（FEAR）・HP差の確認
3. ギアソー・ワードスライサー戦闘システムの全ルール検証：
   - 高恐怖（赤）ワード切断 → 両者に大ダメージ
   - 時間経過 → プレイヤーHP自動回復
   - 高恐怖（赤）ワード見逃し → 悪魔のHP回復
   - 人質切断 → 自傷0・プレイヤーHP回復・敵に小ダメージ・巻き込みカウント加算
   - 🐱猫切断 → 大反動自傷・敵HP回復・ギアソー一時停止ペナルティ
   - 事前捕食シナジー（弱点金文字） → 自傷0・敵大ダメージ
   - 敵HP0 → 中心に核ワード出現 → 斬って捕食完了・結果カードに人質巻き込み＆波及レポート表示
4. コンソールエラー 0 件 ＆ スマホ（390x844）＋ PC（1280x800）撮影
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
    out_dir = Path(sys.argv[2] if len(sys.argv) > 2 else "out/verify_v4")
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
            page.wait_for_timeout(200)

            # 1. 初期状態：記事数・雑魚悪魔記事・ダミー記事の存在確認＆撮影
            initial_state = page.evaluate("""() => {
                const st = window.__wordEater.state();
                const socksFear = window.__wordEater.evalFear('靴下');
                const bombFear = window.__wordEater.evalFear('爆弾');
                return {
                    articleCount: st.articleCount,
                    occultArticleCount: st.occultArticleCount,
                    socksFear: socksFear.totalFear,
                    bombFear: bombFear.totalFear,
                };
            }""")
            page.screenshot(path=str(out_dir / "01_mobile_news_feed_v4.png"))

            # 雑魚悪魔記事「靴下」を開いてコメントと推理パネルを確認
            page.evaluate("() => window.__wordEater.openArticle('devil-news-socks')")
            page.wait_for_selector("#modal-comments-section .comment-item", timeout=3000)
            socks_comments = page.locator("#modal-comments-section .comment-item").count()
            page.click("#btn-close-article")
            page.wait_for_timeout(120)

            # 2. ギアソー・ワードスライサー戦闘ロジックを「爆弾の悪魔」で全項目検証
            # まず弱点シナジー確認用に「鉄」を事前捕食しておく
            page.evaluate("() => window.__wordEater.eat('steel')")
            page.evaluate("() => window.__wordEater.startBattle('爆弾', 'devil-news-bomb')")
            page.wait_for_timeout(180)

            slicer_metrics = page.evaluate("""() => {
                const b = window.__wordEater.getBattle();
                const res = {};

                // (A) 赤い高恐怖ワードを斬る → 両者に大ダメージ
                b.playerHp = 100;
                const eBeforeHigh = b.enemyHp;
                b.forceSpawn('word_high', 210, 140);
                b.sliceFirstOfKind('word_high');
                res.afterHighPlayerHp = Math.round(b.playerHp);
                res.afterHighEnemyDmg = Math.round(eBeforeHigh - b.enemyHp);

                // (B) 時間経過 → プレイヤーHP自動回復
                const pBeforeRegen = b.playerHp;
                for (let i = 0; i < 20; i++) b.update(0.05); // 1.0s
                res.regenGain = Number((b.playerHp - pBeforeRegen).toFixed(2));

                // (C) 赤い高恐怖ワードを見逃す → 敵HP回復
                const eBeforeMiss = b.enemyHp;
                const missed = b.forceSpawn('word_high', 415, 190);
                missed.vx = 180;
                for (let i = 0; i < 20; i++) b.update(0.05);
                res.enemyHealOnRedMiss = Math.round(b.enemyHp - eBeforeMiss);

                // (D) 人質を斬る → プレイヤーHP回復＆敵小ダメージ＆巻き込みカウント
                b.playerHp = 60;
                const eBeforeHostage = b.enemyHp;
                b.forceSpawn('hostage', 210, 200);
                b.sliceFirstOfKind('hostage');
                res.hostagePlayerHeal = Math.round(b.playerHp - 60);
                res.hostageEnemyDmg = Math.round(eBeforeHostage - b.enemyHp);
                res.hostagesSliced = b.hostagesSliced;

                // (E) 猫を斬る → 大反動＆敵HP回復＆スタガー
                b.playerHp = 90;
                const eBeforeCat = b.enemyHp;
                b.forceSpawn('cat', 210, 240);
                b.sliceFirstOfKind('cat');
                res.catPlayerDmg = Math.round(90 - b.playerHp);
                res.catEnemyHeal = Math.round(b.enemyHp - eBeforeCat);
                res.catStaggerSec = Number(b.staggerTimer.toFixed(2));
                res.catsSliced = b.catsSliced;

                // スタガー解除まで進める
                for (let i = 0; i < 20; i++) b.update(0.05);

                // (F) 弱点金文字を斬る → 自傷0＆敵大ダメージ
                b.playerHp = 85;
                const eBeforeWeak = b.enemyHp;
                b.forceSpawn('word_weakness', 210, 150);
                b.sliceFirstOfKind('word_weakness');
                res.weaknessSelfDmg = Math.round(85 - b.playerHp);
                res.weaknessEnemyDmg = Math.round(eBeforeWeak - b.enemyHp);

                // 撮影用に各要素が画面内に映えるよう配置し、スワイプ軌跡も描画
                b.forceSpawn('word_high', 135, 110);
                b.forceSpawn('word_mid', 305, 165);
                b.forceSpawn('hostage', 120, 225);
                b.forceSpawn('cat', 300, 275);
                b.forceSpawn('word_weakness', 210, 82);
                b.sliceSegment(60, 150, 185, 125);
                return res;
            }""")
            page.wait_for_timeout(80)
            page.screenshot(path=str(out_dir / "02_mobile_word_slicer_battle.png"))

            # 3. 敵HPを0にして中心の「核」を出現させて撮影
            core_check = page.evaluate("""() => {
                const b = window.__wordEater.getBattle();
                b.enemyHp = 5;
                b.forceSpawn('word_low', 210, 180);
                b.sliceFirstOfKind('word_low');
                return {
                    coreReady: b.coreReady,
                    canEat: b.canEat(),
                    entityKinds: b.getEntities().map(e => e.kind),
                };
            }""")
            page.wait_for_timeout(120)
            page.screenshot(path=str(out_dir / "03_mobile_core_ready.png"))

            # 4. 核をスワイプで斬って捕食完了 → 人質巻き込み報告＆波及レポート確認＆撮影
            page.evaluate("""() => {
                const b = window.__wordEater.getBattle();
                b.sliceFirstOfKind('core');
                for (let i = 0; i < 24; i++) b.update(0.05);
            }""")
            page.wait_for_selector("#battle-result-card:not(.hidden)", timeout=3000)
            result_info = page.evaluate("""() => ({
                badge: document.getElementById('battle-result-badge').textContent,
                title: document.getElementById('battle-result-title').textContent,
                desc: document.getElementById('battle-result-desc').textContent,
                rippleLines: document.querySelectorAll('#battle-ripple-report .ripple-line').length,
            })""")
            page.screenshot(path=str(out_dir / "04_mobile_battle_result.png"))
            page.click("#btn-battle-back-news")
            page.wait_for_timeout(180)

            # 5. 雑魚悪魔「靴下」と戦う画面を PC 1280x800 でも撮影＆確認
            page.set_viewport_size({"width": 1280, "height": 800})
            page.wait_for_timeout(200)
            page.evaluate("""() => {
                window.__wordEater.startBattle('靴下', 'devil-news-socks');
                const b = window.__wordEater.getBattle();
                b.forceSpawn('word_low', 140, 120);
                b.forceSpawn('hostage', 280, 185);
                b.forceSpawn('cat', 160, 265);
                b.sliceSegment(80, 110, 195, 130);
            }""")
            page.wait_for_timeout(120)
            socks_battle = page.evaluate("""() => {
                const b = window.__wordEater.getBattle();
                const snap = b.getSnapshot();
                return {
                    devilName: snap.devilName,
                    enemyMaxHp: snap.enemyMaxHp,
                    fearScore: b.fearScore,
                };
            }""")
            page.screenshot(path=str(out_dir / "05_pc_v4_socks_battle.png"))

            browser.close()

            report = {
                "errors": errors,
                "initial_state": initial_state,
                "socks_comments": socks_comments,
                "slicer_metrics": slicer_metrics,
                "core_check": core_check,
                "result_info": result_info,
                "socks_battle": socks_battle,
            }
            print(json.dumps(report, ensure_ascii=False, indent=2))

            # アサーション
            assert not errors, f"Console/Page errors: {errors}"
            assert initial_state["articleCount"] >= 45, "Expected >= 45 articles"
            assert initial_state["socksFear"] < 30, "Socks should be low FEAR"
            assert initial_state["bombFear"] >= 85, "Bomb should be high FEAR"
            assert slicer_metrics["afterHighPlayerHp"] < 100, "High FEAR word must hurt player"
            assert slicer_metrics["afterHighEnemyDmg"] > 20, "High FEAR word must hurt enemy heavily"
            assert slicer_metrics["regenGain"] > 3.0, "Player HP must auto-regenerate"
            assert slicer_metrics["enemyHealOnRedMiss"] > 0, "Missing red word must heal enemy"
            assert slicer_metrics["hostagePlayerHeal"] > 0, "Hostage must heal player"
            assert slicer_metrics["hostageEnemyDmg"] > 0, "Hostage must deal chip damage to enemy"
            assert slicer_metrics["hostagesSliced"] == 1, "Hostage count must increment"
            assert slicer_metrics["catPlayerDmg"] >= 30, "Slicing cat must inflict heavy self damage"
            assert slicer_metrics["catEnemyHeal"] >= 15, "Slicing cat must heal enemy"
            assert slicer_metrics["catStaggerSec"] > 0, "Slicing cat must stagger blade"
            assert slicer_metrics["weaknessSelfDmg"] == 0, "Weakness gold word must have 0 self damage"
            assert slicer_metrics["weaknessEnemyDmg"] > 25, "Weakness gold word must hurt enemy heavily"
            assert core_check["coreReady"] is True, "Core phase must trigger at 0 enemy HP"
            assert "巻き込まれました" in result_info["desc"], "Result must mention sliced hostages"
            assert socks_battle["enemyMaxHp"] <= 70, "Minor devil should have low HP"
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
