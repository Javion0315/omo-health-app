// A positive vocabulary on both sides of the network boundary. Unknown
// tokens (including proper names, addresses, dates and IDs) stay on device.
const words = `
今天 昨天 前天 早上 早晨 上午 中午 下午 傍晚 晚上 晚餐 早餐 午餐 半夜 凌晨 最近 這幾天 平常 平時 目前 之前 之後 接下來 每天 剛剛 剛才
牠 貓咪 貓 狗狗 狗 毛孩 精神 活力 食慾 食欲 胃口 飯後 飯前 餐前 餐後 食物 飼料 乾糧 乾飼料 罐頭 零食 飲食 喝水 喝 水 吃飯 進食 吃 完 東西 喝水量 飲水量 睡覺 睡 休息 玩耍 玩 活動 走路 躲起來 叫聲
嘔吐 吐 吐出 吐了 拉肚子 腹瀉 軟便 排便 便便 排尿 尿尿 咳嗽 打噴嚏 喘 毛球 舔毛 抓癢 掉毛 未消化 消化 泡沫 液體 顆粒 乾嘔
正常 良好 還好 穩定 改善 變好 增加 減少 變少 變多 下降 不佳 不好 很好 變差 變得 較少 比較少 很少 少 很多 多 差 嗜睡 疲倦 有精神 很累 一樣 持續 偶爾 一直 突然 常常 仍然 已經 開始 又 再 也 都 才 剛 會 可以 可能 好像 似乎 疑似 沒有 沒 不太 不想 不願意 不肯 不 無 未 有點 有 很 更 比較 比 想 願意
但 但是 還是 還 還有 而且 或是 和 就 的 了 嗎 呢 是否 需要 要 如何 什麼 何時 多久 注意 觀察 追蹤 檢查 回診 繼續 再次 調整 餵食 補充 水分 梳毛 清潔
`
  .trim()
  .split(/\s+/)
  .sort((a, b) => b.length - a.length);
const token = new RegExp(words.join("|") + "|[，。！？、；,.?! ]", "uy");
export const maxPhrases = 12;
export function genericPhrase(text: unknown): text is string {
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 100 ||
    !/\p{Script=Han}/u.test(text)
  )
    return false;
  token.lastIndex = 0;
  while (token.lastIndex < text.length) if (!token.test(text)) return false;
  return true;
}
export function safeBatch(texts: unknown): texts is string[] {
  return (
    Array.isArray(texts) &&
    texts.length > 0 &&
    texts.length <= maxPhrases &&
    new Set(texts).size === texts.length &&
    texts.every(genericPhrase)
  );
}
