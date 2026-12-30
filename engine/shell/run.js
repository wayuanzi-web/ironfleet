// 整場紀錄（`ChainRun`）：開一條鏈、加一步、填結果。全是純函式，給新的一份，不改原來的；往哪走、輸贏由核心判，這裡不判。
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').RunStep} RunStep */
/** @typedef {import('../public.d.ts').NextStep} NextStep */
/** @typedef {import('../public.d.ts').BattleResult} BattleResult */
/** 出擊前選好的 @typedef {{ campaign: string, scene: string, chain: string, arms: import('../public.d.ts').Arms, rampage?: import('../public.d.ts').RampageLevel, difficulty?: import('../public.d.ts').DifficultyLevel, challenges?: readonly string[], variants?: readonly string[], order?: string | null }} Pick */
/** 這一段誰去、帶什麼。沒寫的用預設 @typedef {{ role?: string | null, loadout?: import('../public.d.ts').Json, assists?: readonly string[], seed: number, slots: import('../public.d.ts').SlotCounts }} Crew */

/** 整場紀錄的格式版本，和 `engine/schema/` 的 `RUN_SCHEMA` 同一個數字（`test/shell/run.test.js` 比對） */
export const SCHEMA = 1;

/** 開一條鏈：還沒走任何一步 @param {Pick} p @returns {ChainRun} */
export const openRun = (p) => ({
  schema: SCHEMA, campaign: p.campaign, scene: p.scene, chain: p.chain, arms: p.arms, rampage: p.rampage ?? 0, difficulty: p.difficulty ?? 'normal',
  challenges: [...(p.challenges ?? [])], variants: [...(p.variants ?? [])], pickedOrder: p.order ?? null, path: [],
});

/** 現在這一步；一步都還沒走是 undefined @param {ChainRun} run @returns {RunStep | undefined} */
export const here = (run) => run.path[run.path.length - 1];

/** 還沒打完的那一段；沒有是 null @param {ChainRun} run @returns {Extract<RunStep, { kind: 'seg' }> | null} */
export const open = (run) => { const s = here(run); return s?.kind === 'seg' && !s.result ? s : null; };

/** 最後打過的那一段（打完、沒打完都算）；沒有是 null @param {ChainRun} run @returns {Extract<RunStep, { kind: 'seg' }> | null} */
export const lastSeg = (run) => { for (let i = run.path.length - 1; i >= 0; i--) { const s = run.path[i]; if (s.kind === 'seg') return s; } return null; };

/** 加一步 @param {ChainRun} run @param {RunStep} step @returns {ChainRun} */
const add = (run, step) => ({ ...run, path: [...run.path, step] });

/** 進一段：角色沒指定、或這一段沒有他，用這一段的第一個 @param {ChainRun} run @param {Extract<NextStep, { kind: 'seg' }>} next @param {Crew} crew @returns {ChainRun} */
export const enter = (run, next, crew) => add(run, {
  kind: 'seg', step: next.step, seg: next.seg, role: crew.role && next.roles.includes(crew.role) ? crew.role : next.roles[0] ?? null, loadout: crew.loadout ?? null, assists: [...(crew.assists ?? [])],
  seed: crew.seed, slots: crew.slots, restarts: 0, result: null,
});

/** 選了一個 @param {ChainRun} run @param {Extract<NextStep, { kind: 'choice' }>} next @param {string} picked @returns {ChainRun} */
export const choose = (run, next, picked) => add(run, { kind: 'choice', step: next.step, choice: next.choice, picked: next.options.includes(picked) ? picked : next.options[0] });

/** 填結果。最後一步要是還沒打完的那一段 @param {ChainRun} run @param {BattleResult} result @returns {ChainRun} */
export function fill(run, result) {
  const s = open(run); if (!s) throw new Error('最後一步不是還沒打完的段');
  return { ...run, path: [...run.path.slice(0, -1), { ...s, result }] };
}

/** 還沒打完的那一段換一組輔助 @param {ChainRun} run @param {readonly string[]} assists @returns {ChainRun} */
export function aided(run, assists) { const s = open(run); return s ? { ...run, path: [...run.path.slice(0, -1), { ...s, assists: [...assists] }] } : run; }

/** 還沒打完的那一段換一份名額：開場量完速度才知道 @param {ChainRun} run @param {import('../public.d.ts').SlotCounts} slots @returns {ChainRun} */
export function sized(run, slots) { const s = open(run); return s ? { ...run, path: [...run.path.slice(0, -1), { ...s, slots }] } : run; }

/** 這一場玩過、重來過的次數加起來 @param {ChainRun} run */
export const restarts = (run) => run.path.reduce((n, s) => n + (s.kind === 'seg' ? s.restarts : 0), 0);
/** 同一份結果只記一次戰績：認得出是哪一份 @param {ChainRun} run */
export const mark = (run) => { const first = run.path.find((s) => s.kind === 'seg'); return `${run.campaign}|${run.chain}|${first?.kind === 'seg' ? first.seed : 0}|${restarts(run)}`; };
