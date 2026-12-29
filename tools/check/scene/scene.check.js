// 場景的內容檢查：做法在 tools/models/scene/lib/audit.js
'use strict';
module.exports = { check: (root) => require('../../models/scene/lib/audit.js').audit(root) };
