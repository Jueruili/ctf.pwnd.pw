var express = require('express');
var router = express.Router();
var db = require('../lib/db');

router.post('/submit', function (req, res) {
  var nick = req.cookies && req.cookies.nickname;
  if (!nick) {
    return res.status(401).json({ ok: false, error: '尚未設定暱稱' });
  }

  var player = db.getPlayerByNickname(nick);
  if (!player) {
    return res.status(401).json({ ok: false, error: '玩家不存在,請重新登入' });
  }

  var challengeId = Number(req.body.challenge_id);
  var submitted = (req.body.flag || '').trim();
  var challenge = db.getChallenge(challengeId);

  if (!challenge) {
    return res.status(400).json({ ok: false, error: '題目不存在' });
  }

  if (submitted !== challenge.flag) {
    return res.json({ ok: false, error: 'Flag 不正確' });
  }

  var firstTime = db.recordSolve(player.id, challenge.id);
  if (!firstTime) {
    return res.json({ ok: true, alreadySolved: true, points: 0 });
  }

  return res.json({ ok: true, alreadySolved: false, points: challenge.points });
});

module.exports = router;
