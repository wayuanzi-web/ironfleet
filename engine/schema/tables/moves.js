// 每一種動法有哪些參數（兵器表的 move[].params）。
// 一格＝[單位, 最小, 最大, 必填, 預設, 說明]。範圍很寬，只用來抓單位填錯；要更準的由用的人在測試裡量。
// 寫了表裡沒有的就擋。吃水、涉水、爬坎、爬坡寫在兵器表的 draft、fordM、traction，不在這裡再寫一次。
const MUST = true;
const MAY = false;
const SPEED = '公尺／秒';
const TURN = '度／秒';
export const DEG_PER_RAD = 180 / Math.PI;

const surface = {
  maxSpeed: [SPEED, 0.5, 40, MUST, '—'],
  accel: ['公尺／秒²', 0.002, 5, MUST, '—'],
  turnRate: [TURN, 0.4, 60, MUST, '—', '最高速、滿舵'],
  rudderSec: ['秒', 0, 60, MAY, '8', '舵從正中到滿舵'],
  turnLoss: ['比例', 0, 1, MAY, '0.3', '滿舵時掉幾成航速'],
  cruise: [SPEED, 0.5, 40, MAY, '`maxSpeed` 的八成'],
  beachable: ['真假', 0, 0, MAY, '假', '可以搶灘'],
};
const tracked = {
  maxSpeed: [SPEED, 0.5, 40, MUST, '—'],
  accel: ['公尺／秒²', 0.05, 10, MUST, '—'],
  turnRate: [TURN, 4, 180, MUST, '—'],
  groundPressure: ['倍數', 0.1, 5, MAY, '1', '接地壓力，一般戰車＝1'],
  turretRate: [TURN, 1, 120, MAY, '砲塔關節的 `rate`', '砲塔轉多快'],
};

export default {
  'fixed-wing': {
    massKg: ['公斤', 100, 400000, MUST, '—', '空重＋人＋油'],
    areaM2: ['平方公尺', 5, 700, MUST, '—', '翼面積'],
    thrustMilN: ['牛頓', 200, 2000000, MUST, '—', '不開後燃器'],
    thrustMaxN: ['牛頓', 200, 2000000, MUST, '—'],
    clSlope: ['係數', 1, 8, MAY, '3.6', '升力係數斜率，**每弧度**。是空氣動力係數，不是角度，載入時不換'],
    cd0: ['係數', 0.003, 0.2, MAY, '0.023', '零升阻力'],
    inducedK: ['係數', 0.01, 1, MAY, '0.15', '誘導阻力'],
    waveDrag: ['係數', 0, 1, MAY, '0.045'],
    gearDrag: ['係數', 0, 1, MAY, '0.025'],
    flapDrag: ['係數', 0, 1, MAY, '0.045'],
    brakeDrag: ['係數', 0, 1, MAY, '0.12'],
    alphaMaxDeg: ['度', 5, 60, MAY, '28.07', '最大攻角。0.49 弧度'],
    flapLift: ['係數', 0, 3, MAY, '0.75', '放襟翼多出來的升力係數'],
    maxG: ['G', 1.2, 15, MUST, '—'],
    minG: ['G', -8, 0, MAY, '-3'],
    rollRate: [TURN, 10, 450, MUST, '—', '最多滾多快'],
    pitchTau: ['秒', 0.02, 5, MAY, '0.12', '俯仰反應時間'],
    rollTau: ['秒', 0.02, 5, MAY, '0.18', '滾轉反應時間'],
    spoolSec: ['秒', 0, 30, MAY, '0.8', '推力跟上油門'],
    cruise: [SPEED, 15, 700, MAY, '最省油的速度'],
  },
  surface,
  sub: {
    ...surface,
    submergedSpeed: [SPEED, 0.5, 25, MUST, '—', '水下最快'],
    maxDepthM: ['公尺', 10, 1000, MUST, '—'],
    scopeDepthM: ['公尺', 3, 40, MAY, '18', '潛望鏡深度'],
    diveRate: [SPEED, 0.02, 15, MAY, '0.6', '每秒潛幾公尺'],
    silentSpeed: [SPEED, 0.2, 15, MAY, '1.5', '靜音'],
    batteryMin: ['分鐘', 1, 1000000, MAY, '60', '全速用多久'],
    airMin: ['分鐘', 1, 1000000, MAY, '2880'],
  },
  tracked,
  wheeled: {
    ...tracked,
    turnRadiusM: ['公尺', 1, 60, MUST, '—', '最小迴轉半徑'],
  },
  walk: {
    speed: [SPEED, 0.2, 10, MUST, '—'],
    turnRate: [TURN, 20, 720, MAY, '180'],
  },
  static: {
    traverseRate: [TURN, 1, 180, MAY, '10', '左右轉'],
    elevRate: [TURN, 1, 180, MAY, '5', '上下抬'],
  },
};
