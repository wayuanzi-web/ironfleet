# 07 交接：戰場核心的測試補洞

審核把核心故意改壞 60 處，35 處沒有測試會紅（清單在 #84 的留言）。`engine/core/test/gaps.test.js` 補了 26 處，每一處照清單改壞一次，都會紅。只看做出來的結果，不看裡面怎麼寫；同一份拿到 #116、#121、#124、#125 的程式上跑也全過。補的過程沒有發現程式真的錯。

**剩下 9 處沒補**
| 位置 | 為什麼 |
|---|---|
| `timeline.js` 的 `a.group !== undefined && typeof a.order === 'object'`（兩處） | 這一行走不到：上一行 `a.order !== undefined` 先接走了。`{ group, order: {…} }` 只有選項的效果會寫，那裡在 `pick()` 先處理。可以在下一次改這個檔時刪掉 |
| `clock.js` 的 `r === 1 && calm > 0` | 沒有接觸的時候，倍率是 1 一定找得到是誰要的，改了也一樣 |
| `commands.js` 的 `flat(pos, f) < 1` | 只差在剛好 1 公尺 |
| `clock.js` 的 `full = debt >= STEP`、`while (debt >= STEP - 1e-9)`；`index.js` 的 `done.at >= 0`；`timeline.js` 漸變的 `r.until`（兩處） | 只差在剛好等於那一刻，結果差不到一步或一樣 |

清單上「剛好等於」那一組有三處順手補了：油是零不算回來、沒延後的爆炸當場炸、延後的準時炸。
