// 語言檔：代號第一段准用哪些、每一類最多幾個字、帶入的型別、不能用的原因。
// 第一行是給引擎自己的畫面用的：抬頭顯示、設定、按鍵圖、暫停、離開、被擊落、開打前、載入、確認
export const HEADS = ['ui', 'hud', 'set', 'keymap', 'pause', 'leave', 'lost', 'play', 'load', 'ask',
  'key', 'hint', 'why', 'report', 'coach', 'tip', 'bar', 'order', 'choice', 'task', 'result', 'dry', 'card', 'badge', 'line', 'challenge', 'unit', 'ship', 'pack', 'sub', 'label'];
/** 類別 → 最多幾個全形字（半形算半個）。任務條是畫出來 120、96 像素、12 像素的字 */
export const LIMIT = { key: 4, hint: 26, why: 26, report: 26, coach: 22, bar: 10, 'bar@s': 8, card: 120, changed: 70, line: 120 };
/** 主線過場卡（line.card.*）最多幾行：每一張看起來要一樣 */
export const LINE_ROWS = 3;
/** 「遊戲改了」那一行：小卡的最後一行，字數另外算 */
export const CHANGED = '遊戲改了：';
/** 帶入的型別 → 傳進來的是什麼、算字數時當幾個全形字。沒有型別的 {名字} 是一個數字或一段字 */
export const KINDS = {
  alt: ['公尺', 4.5], dist: ['公尺', 4.5], spd: ['公尺／秒', 4.5],
  key: ['動作代號，寫在句子裡', 3], at: ['控制的代號，寫在句子裡', 3],
  dir: ['相對方位，弧度，0＝正前方、順時針', 2],
};
export const PLAIN = 1.2;
/** 射控、投放算出來的原因；每一個都要有 why.<原因>。座位自己的原因由座位包加 */
export const WHY = ['no-target', 'too-close', 'too-far', 'off-axis', 'locking', 'masked', 'wrong-kind', 'inflight-full', 'channels-full', 'empty', 'reloading', 'release-low', 'release-high', 'release-fast', 'release-angle', 'too-shallow', 'zone-destroyed', 'no-power', 'friendly-in-line', 'no-threat-type'];
/** 手機上每個人的鍵不在同一邊，字裡不准寫死 */
// 鍵名除外（車的左側、右側是車的方向）
export const PLACED = /[左右上下][上下]?[邊側角]|[左右][上下]|按\s*[A-Za-z0-9]|(點|按)(左|右|上|下)/;
/** 不點名武器的星星說明：武器的字、幾枚幾發 */
export const ARMED = /魚雷|炸彈|飛彈|火箭|砲彈|機砲|機槍|主砲|副砲|深水炸彈|水雷|手榴彈|枚|(?:^|[^出觸爆])發(?![現動生射出令揮展電覺])/;
/** 產生器先放的字。還在寫的可以留著，完整檢查擋 */
export const TODO = '（待填）';
