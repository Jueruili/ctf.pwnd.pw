var path = require('path');
var fs = require('fs');
var Database = require('better-sqlite3');

var dbDir = path.join(__dirname, '..', 'db');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

var db = new Database(path.join(dbDir, 'ctf.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nickname TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS solves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id INTEGER NOT NULL,
    challenge_id INTEGER NOT NULL,
    solved_at INTEGER NOT NULL,
    UNIQUE(player_id, challenge_id),
    FOREIGN KEY (player_id) REFERENCES players(id)
  );

  CREATE INDEX IF NOT EXISTS idx_solves_challenge ON solves(challenge_id);
  CREATE INDEX IF NOT EXISTS idx_solves_player ON solves(player_id);
`);

var flags = JSON.parse(fs.readFileSync(path.join(dbDir, 'flags.json'), 'utf8'));

function getChallenges() {
  return flags.challenges;
}

function getChallenge(id) {
  return flags.challenges.find(function (c) { return c.id === Number(id); });
}

function getOrCreatePlayer(nickname) {
  var existing = db.prepare('SELECT * FROM players WHERE nickname = ?').get(nickname);
  if (existing) return existing;
  var info = db.prepare('INSERT INTO players (nickname, created_at) VALUES (?, ?)').run(nickname, Date.now());
  return db.prepare('SELECT * FROM players WHERE id = ?').get(info.lastInsertRowid);
}

function getPlayerByNickname(nickname) {
  return db.prepare('SELECT * FROM players WHERE nickname = ?').get(nickname);
}

function recordSolve(playerId, challengeId) {
  try {
    db.prepare('INSERT INTO solves (player_id, challenge_id, solved_at) VALUES (?, ?, ?)')
      .run(playerId, challengeId, Date.now());
    return true;
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') return false;
    throw e;
  }
}

function getSolvesForPlayer(playerId) {
  return db.prepare('SELECT challenge_id FROM solves WHERE player_id = ?').all(playerId)
    .map(function (r) { return r.challenge_id; });
}

function getSolversForChallenge(challengeId) {
  return db.prepare(`
    SELECT p.nickname, s.solved_at
    FROM solves s JOIN players p ON p.id = s.player_id
    WHERE s.challenge_id = ?
    ORDER BY s.solved_at ASC
  `).all(challengeId);
}

function getSolveCounts() {
  var rows = db.prepare('SELECT challenge_id, COUNT(*) AS n FROM solves GROUP BY challenge_id').all();
  var map = {};
  rows.forEach(function (r) { map[r.challenge_id] = r.n; });
  return map;
}

function getScoreboard() {
  var pointsPerChallenge = {};
  flags.challenges.forEach(function (c) { pointsPerChallenge[c.id] = c.points; });

  var rows = db.prepare(`
    SELECT p.nickname, s.challenge_id
    FROM players p LEFT JOIN solves s ON s.player_id = p.id
  `).all();

  var byPlayer = {};
  rows.forEach(function (r) {
    if (!byPlayer[r.nickname]) byPlayer[r.nickname] = { nickname: r.nickname, score: 0, solved: 0 };
    if (r.challenge_id != null) {
      byPlayer[r.nickname].score += pointsPerChallenge[r.challenge_id] || 0;
      byPlayer[r.nickname].solved += 1;
    }
  });

  return Object.values(byPlayer).sort(function (a, b) {
    if (b.score !== a.score) return b.score - a.score;
    return a.nickname.localeCompare(b.nickname);
  });
}

module.exports = {
  getChallenges: getChallenges,
  getChallenge: getChallenge,
  getOrCreatePlayer: getOrCreatePlayer,
  getPlayerByNickname: getPlayerByNickname,
  recordSolve: recordSolve,
  getSolvesForPlayer: getSolvesForPlayer,
  getSolversForChallenge: getSolversForChallenge,
  getSolveCounts: getSolveCounts,
  getScoreboard: getScoreboard
};
