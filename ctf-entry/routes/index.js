var express = require('express');
var router = express.Router();
var fs = require('fs');
var path = require('path');
var db = require('../lib/db');

var NICKNAME_RE = /^[A-Za-z0-9_\-]{2,20}$/;

function currentPlayer(req) {
  var nick = req.cookies && req.cookies.nickname;
  if (!nick) return null;
  return db.getPlayerByNickname(nick);
}

function playerScore(player) {
  if (!player) return { score: 0, solved: [] };
  var solved = db.getSolvesForPlayer(player.id);
  var pts = 0;
  solved.forEach(function (cid) {
    var c = db.getChallenge(cid);
    if (c) pts += c.points;
  });
  return { score: pts, solved: solved };
}

router.get('/', function (req, res) {
  var player = currentPlayer(req);
  if (!player) {
    return res.render('login', { title: 'CTF.PWND.PW', error: null });
  }

  var info = playerScore(player);
  var solveCounts = db.getSolveCounts();
  var challenges = db.getChallenges().map(function (c) {
    return {
      id: c.id,
      title: c.title,
      category: c.category,
      solveCount: solveCounts[c.id] || 0,
      solved: info.solved.indexOf(c.id) !== -1
    };
  });

  res.render('index', {
    title: 'CTF.PWND.PW',
    player: player,
    score: info.score,
    challenges: challenges
  });
});

router.post('/login', function (req, res) {
  var nick = (req.body.nickname || '').trim();
  if (!NICKNAME_RE.test(nick)) {
    return res.render('login', {
      title: 'CTF.PWND.PW',
      error: '暱稱必須是 2-20 字元的英數字、底線或連字號'
    });
  }
  db.getOrCreatePlayer(nick);
  res.cookie('nickname', nick, { maxAge: 90 * 24 * 60 * 60 * 1000, httpOnly: true, sameSite: 'lax' });
  res.redirect('/');
});

router.get('/logout', function (req, res) {
  res.clearCookie('nickname');
  res.redirect('/');
});

router.get('/challenge/:id', function (req, res, next) {
  var player = currentPlayer(req);
  if (!player) return res.redirect('/');

  var challenge = db.getChallenge(req.params.id);
  if (!challenge) {
    var err = new Error('Challenge not found');
    err.status = 404;
    return next(err);
  }

  var pagePath = path.join(__dirname, '..', 'public', challenge.page);
  fs.readFile(pagePath, 'utf8', function (err, content) {
    if (err) content = '<em>(說明檔案讀取失敗)</em>';

    var solvers = db.getSolversForChallenge(challenge.id);
    var info = playerScore(player);

    res.render('challenge', {
      title: challenge.title,
      player: player,
      score: info.score,
      challenge: challenge,
      content: content,
      solvers: solvers,
      solved: info.solved.indexOf(challenge.id) !== -1
    });
  });
});

router.get('/scoreboard', function (req, res) {
  var player = currentPlayer(req);
  var info = playerScore(player);
  res.render('scoreboard', {
    title: 'Scoreboard',
    player: player,
    score: info.score,
    rows: db.getScoreboard()
  });
});

module.exports = router;
