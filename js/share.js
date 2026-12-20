// 結果カードを画像(PNG)にする
import { gradeOf, ABIL, COHORT } from "./engine.js";

const FRAME = [["#5b6474"], ["#38a8ff"], ["#ffb21e"], ["#ff4fd8", "#ffb21e", "#2fd27a", "#38a8ff"], ["#ff4fd8", "#ffb21e", "#2fd27a", "#38a8ff"]];
const fmt = n => Number(n).toLocaleString("ja-JP");

function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export async function renderCardPNG(L, S, lifeNo) {
  try { await document.fonts.ready; } catch { /* フォントが無くても描ける */ }
  const W = 1080, H = 1350, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const sans = '"M PLUS 1", "Hiragino Sans", "Noto Sans JP", sans-serif';
  const dot = '"DotGothic16", monospace';

  // 背景
  const bg = g.createLinearGradient(0, 0, W, H);
  if (S.tier === 4) { bg.addColorStop(0, "#1b1b1b"); bg.addColorStop(1, "#000"); }
  else { bg.addColorStop(0, "#164330"); bg.addColorStop(1, "#05140d"); }
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // ダイヤモンド
  g.save(); g.translate(W / 2, H * 0.62); g.rotate(Math.PI / 4); g.strokeStyle = "#ffffff10"; g.lineWidth = 6; g.strokeRect(-330, -330, 660, 660); g.restore();

  // 枠
  const cols = FRAME[S.tier];
  const fg = g.createLinearGradient(0, 0, W, H);
  cols.forEach((col, i) => fg.addColorStop(cols.length === 1 ? 0 : i / (cols.length - 1), col));
  g.lineWidth = 28; g.strokeStyle = fg; rr(g, 24, 24, W - 48, H - 48, 48); g.stroke();

  const X = 96;
  g.fillStyle = "#ffb21e"; g.font = `40px ${dot}`; g.fillText("白球ライフ", X, 140);
  if (L.boost) {
    const lw = g.measureText("白球ライフ").width;
    g.fillStyle = "#ffb21e"; rr(g, X + lw + 20, 100, 130, 54, 12); g.fill();
    g.fillStyle = "#241400"; g.font = `34px ${dot}`; g.fillText("設定6", X + lw + 38, 140);
  }
  g.fillStyle = "#8fb3a2"; g.textAlign = "right"; g.fillText(`${lifeNo}回目の人生`, W - X, 140); g.textAlign = "left";

  g.fillStyle = "#ffb21e"; g.font = `900 48px ${sans}`; g.fillText(S.title, X, 250);
  g.fillStyle = "#f4f1e8"; g.font = `900 104px ${sans}`; g.fillText(L.name, X, 370);
  const nw = g.measureText(L.name).width;
  g.fillStyle = "#8fb3a2"; g.font = `700 44px ${sans}`; g.fillText(L.pos, X + nw + 24, 370);

  // 数字
  const box = (x, label, val, unit) => {
    g.fillStyle = "#00000066"; rr(g, x, 420, 420, 200, 28); g.fill();
    g.fillStyle = "#8fb3a2"; g.font = `700 32px ${sans}`; g.fillText(label, x + 32, 474);
    g.fillStyle = "#f4f1e8"; g.font = `96px ${dot}`; g.fillText(val, x + 32, 584);
    const vw = g.measureText(val).width; g.font = `40px ${dot}`; g.fillText(unit, x + 40 + vw, 584);
  };
  box(X, "総合", String(S.total), "");
  box(X + 468, `高3夏 同学年${fmt(COHORT)}人中`, fmt(S.hsRank), "位");

  // 能力
  const ab = ABIL[L.role], n = ab.length, bw = (W - 2 * X - (n - 1) * 16) / n;
  ab.forEach(([, label], i) => {
    const x = X + i * (bw + 16), v = L.vals[i], [, letter, col] = gradeOf(v);
    g.fillStyle = "#00000055"; rr(g, x, 660, bw, 170, 22); g.fill();
    g.textAlign = "center";
    g.fillStyle = "#8fb3a2"; g.font = `700 28px ${sans}`; g.fillText(label, x + bw / 2, 708);
    g.fillStyle = col; g.font = `${letter.length > 1 ? Math.min(72, Math.floor(bw / letter.length * 1.1)) : 72}px ${dot}`; g.fillText(letter, x + bw / 2, 790);
    g.fillStyle = "#f4f1e8"; g.font = `28px ${dot}`; g.fillText(String(v), x + bw / 2, 820);
    g.textAlign = "left";
  });

  // 歩み
  const row = S.statRows && S.statRows[0];
  if (row) { // 通算成績
    g.fillStyle = "#8fb3a2"; g.font = `700 28px ${sans}`; g.fillText(row[0], X, 885);
    g.fillStyle = "#ffd36b"; g.font = `36px ${dot}`; wrap(g, row[1], X, 935, W - 2 * X, 46);
  } else {
    g.fillStyle = "#f4f1e8"; g.font = `700 36px ${sans}`;
    wrap(g, S.path.slice(1).join(" → "), X, 900, W - 2 * X, 48);
  }
  g.fillStyle = "#8fb3a2"; g.font = `500 32px ${sans}`;
  wrap(g, S.reason, X, 1050, W - 2 * X, 44);

  g.fillStyle = "#ffffff14"; rr(g, X, 1110, W - 2 * X, 90, 45); g.fill();
  g.fillStyle = "#f4f1e8"; g.font = `700 34px ${sans}`;
  g.fillText(`素質 ${S.talent}　/　成長の型 ${S.growth}`, X + 36, 1168);

  g.fillStyle = "#8fb3a2"; g.font = `28px ${dot}`; g.textAlign = "right";
  g.fillText("#白球ライフ", W - X, 1270); g.textAlign = "left";

  return new Promise(res => c.toBlob(b => res(b), "image/png"));
}

function wrap(g, text, x, y, maxW, lh) {
  let line = "";
  for (const ch of text) {
    if (g.measureText(line + ch).width > maxW) { g.fillText(line, x, y); line = ch; y += lh; }
    else line += ch;
  }
  if (line) g.fillText(line, x, y);
}
