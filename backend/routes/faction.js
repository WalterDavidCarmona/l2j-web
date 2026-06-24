/**
 * faction.js — Rutas API para el Sistema de Facciones
 * Endpoints: /api/faction/dashboard | top-killers | br-stats | weekly-history | player/:name | leaderboard
 */
const router = require('express').Router();
const db     = require('../config/db');
const fs     = require('fs');

/* ─── Nombres desde FactionSystem.ini ─────────────────────────── */
function getFactionCfg() {
  try {
    const raw = fs.readFileSync(
      process.env.FACTION_INI_PATH || '/opt/l2j/game/config/Custom/FactionSystem.ini',
      'utf8'
    );
    const get = (key, def) => {
      const m = raw.match(new RegExp(`^\\s*${key}\\s*=\\s*(.+)$`, 'im'));
      return m ? m[1].trim() : def;
    };
    return {
      good:      get('GoodTeamName', 'Good'),
      evil:      get('EvilTeamName', 'Evil'),
      goodColor: '#00AAFF',
      evilColor: '#FF4444',
    };
  } catch {
    return { good: 'Good', evil: 'Evil', goodColor: '#00FF00', evilColor: '#0000FF' };
  }
}

/* ─── Rangos (mismos thresholds que FactionSystem.java) ────────── */
const RANKS = [
  { name: 'Recruit',   min: 0,    icon: '🪖' },
  { name: 'Soldier',   min: 50,   icon: '⚔️'  },
  { name: 'Captain',   min: 200,  icon: '🎖️'  },
  { name: 'General',   min: 500,  icon: '⭐'  },
  { name: 'Commander', min: 1000, icon: '👑'  },
];

function getRank(kills)     { let r = RANKS[0]; for (const x of RANKS) { if (kills >= x.min) r = x; } return r; }
function getNextRank(kills) { for (const x of RANKS) { if (kills < x.min) return x; } return null; }

/* ─── ms hasta próximo lunes 00:00 ─────────────────────────────── */
function msUntilMonday() {
  const now  = new Date();
  const day  = now.getDay();                 // 0=Dom
  const days = day === 1 ? 7 : (8 - day) % 7 || 7;
  const next = new Date(now);
  next.setDate(now.getDate() + days);
  next.setHours(0, 0, 0, 0);
  return next - now;
}

/* ═══════════════════════════════════════════════════════════════
   GET /api/faction/dashboard
   ═══════════════════════════════════════════════════════════════ */
router.get('/dashboard', async (req, res) => {
  try {
    const cfg = getFactionCfg();

    const [[scores], [online], [members]] = await Promise.all([
      db.execute(
        `SELECT faction_name, score FROM faction_weekly_score
         WHERE week_year = YEAR(CURDATE()) AND week_number = WEEK(CURDATE(), 3)`
      ),
      db.execute(
        `SELECT fk.faction, COUNT(*) AS cnt
         FROM characters c
         JOIN faction_kills fk ON fk.char_id = c.charId
         WHERE c.online = 1 AND c.deletetime = 0 AND fk.faction IN ('good','evil')
         GROUP BY fk.faction`
      ),
      db.execute(
        `SELECT faction, COUNT(*) AS cnt FROM faction_kills
         WHERE faction IN ('good','evil') GROUP BY faction`
      ),
    ]);

    const goodScore = Number(scores.find(r => r.faction_name === cfg.good)?.score  ?? 0);
    const evilScore = Number(scores.find(r => r.faction_name === cfg.evil)?.score  ?? 0);

    const onlineMap = { good: 0, evil: 0 };
    online.forEach(r => { onlineMap[r.faction] = Number(r.cnt); });

    const membersMap = { good: 0, evil: 0 };
    members.forEach(r => { membersMap[r.faction] = Number(r.cnt); });

    res.json({
      goodName: cfg.good, evilName: cfg.evil,
      goodColor: cfg.goodColor, evilColor: cfg.evilColor,
      goodScore, evilScore,
      onlineGood: onlineMap.good, onlineEvil: onlineMap.evil,
      membersGood: membersMap.good, membersEvil: membersMap.evil,
      msUntilReset: msUntilMonday(),
    });
  } catch (err) {
    console.error('[Faction/Dashboard]', err.message);
    res.status(500).json({ error: 'Error cargando dashboard' });
  }
});

/* ═══════════════════════════════════════════════════════════════
   GET /api/faction/top-killers?limit=10
   ═══════════════════════════════════════════════════════════════ */
router.get('/top-killers', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 10, 25);
    const killSql =
      'SELECT c.char_name, fk.kills, c.level, c.classid, cl.clan_name ' +
      'FROM faction_kills fk ' +
      'JOIN characters c ON c.charId = fk.char_id AND c.deletetime = 0 ' +
      'JOIN accounts a ON a.login = c.account_name AND a.accessLevel < 100 ' +
      'LEFT JOIN clan_data cl ON cl.clan_id = c.clanid ' +
      'WHERE fk.faction = ? ' +
      'ORDER BY fk.kills DESC, c.char_name ASC ' +
      'LIMIT ?';

    const [[goodRows], [evilRows]] = await Promise.all([
      db.execute(killSql, ['good', limit]),
      db.execute(killSql, ['evil', limit]),
    ]);

    function toEntry(r) {
      return {
        char_name: r.char_name,
        kills:     Number(r.kills),
        level:     r.level,
        classid:   r.classid,
        clan_name: r.clan_name,
        rank:      getRank(r.kills),
        nextRank:  getNextRank(r.kills),
      };
    }

    res.json({ good: goodRows.map(toEntry), evil: evilRows.map(toEntry) });
  } catch (err) {
    console.error('[Faction/TopKillers]', err.message);
    res.status(500).json({ error: 'Error cargando top killers' });
  }
});

/* ═══════════════════════════════════════════════════════════════
   GET /api/faction/br-stats
   ═══════════════════════════════════════════════════════════════ */
router.get('/br-stats', async (req, res) => {
  try {
    const cfg = getFactionCfg();

    const [[thisWeek], [history]] = await Promise.all([
      db.execute(
        `SELECT faction, wins FROM faction_br_wins
         WHERE week_year = YEAR(CURDATE()) AND week_number = WEEK(CURDATE(), 3)`
      ),
      db.execute(
        `SELECT faction, week_year, week_number, wins
         FROM faction_br_wins
         ORDER BY week_year DESC, week_number DESC
         LIMIT 16`
      ),
    ]);

    // Función helper para identificar el bando
    const isGood = f => f === 'good' || f === cfg.good;

    const thisGood = Number(thisWeek.find(r => isGood(r.faction))?.wins  ?? 0);
    const thisEvil = Number(thisWeek.find(r => !isGood(r.faction))?.wins ?? 0);

    // Agrupar historial por semana
    const weekMap = new Map();
    history.forEach(r => {
      const key = `${r.week_year}-W${String(r.week_number).padStart(2,'0')}`;
      if (!weekMap.has(key)) weekMap.set(key, { week: key, year: r.week_year, num: r.week_number, good: 0, evil: 0 });
      const w = weekMap.get(key);
      if (isGood(r.faction)) w.good = Number(r.wins);
      else                    w.evil = Number(r.wins);
    });

    res.json({
      thisWeek: { good: thisGood, evil: thisEvil },
      history:  Array.from(weekMap.values()).slice(0, 8),
    });
  } catch (err) {
    console.error('[Faction/BRStats]', err.message);
    res.status(500).json({ error: 'Error cargando BR stats' });
  }
});

/* ═══════════════════════════════════════════════════════════════
   GET /api/faction/weekly-history
   ═══════════════════════════════════════════════════════════════ */
router.get('/weekly-history', async (req, res) => {
  try {
    const cfg = getFactionCfg();

    const [rows] = await db.execute(
      `SELECT faction_name, score, week_year, week_number
       FROM faction_weekly_score
       ORDER BY week_year DESC, week_number DESC
       LIMIT 40`
    );

    const weekMap = new Map();
    rows.forEach(r => {
      const key = `${r.week_year}-${r.week_number}`;
      if (!weekMap.has(key)) weekMap.set(key, { week_year: r.week_year, week_number: r.week_number, good: 0, evil: 0 });
      const w = weekMap.get(key);
      if (r.faction_name === cfg.good) w.good = Number(r.score);
      else if (r.faction_name === cfg.evil) w.evil = Number(r.score);
    });

    const weeks = Array.from(weekMap.values()).map(w => ({
      ...w,
      winner: w.good > w.evil ? 'good' : w.evil > w.good ? 'evil' : 'tie',
    }));

    // Racha de victorias consecutivas del ganador más reciente
    let streak = 0, streakFaction = null;
    for (const w of weeks) {
      if (w.winner === 'tie') break;
      if (!streakFaction) streakFaction = w.winner;
      if (w.winner === streakFaction) streak++;
      else break;
    }

    res.json({ weeks, streak, streakFaction, goodName: cfg.good, evilName: cfg.evil });
  } catch (err) {
    console.error('[Faction/WeeklyHistory]', err.message);
    res.status(500).json({ error: 'Error cargando historial' });
  }
});

/* ═══════════════════════════════════════════════════════════════
   GET /api/faction/player/:name
   ═══════════════════════════════════════════════════════════════ */
router.get('/player/:name', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT c.charId, c.char_name, c.level, c.classid, c.online,
              cl.clan_name, fk.faction, fk.kills
       FROM characters c
       JOIN accounts a ON a.login = c.account_name AND a.accessLevel < 100
       LEFT JOIN clan_data cl    ON cl.clan_id = c.clanid
       LEFT JOIN faction_kills fk ON fk.char_id = c.charId
       WHERE c.char_name = ? AND c.deletetime = 0`,
      [req.params.name]
    );

    if (!rows.length) return res.status(404).json({ error: 'Personaje no encontrado' });

    const r      = rows[0];
    const kills  = Number(r.kills || 0);
    const rank   = getRank(kills);
    const nextRk = getNextRank(kills);

    let position = null;
    if (r.faction) {
      const [[pos]] = await db.execute(
        `SELECT COUNT(*) + 1 AS pos FROM faction_kills WHERE kills > ? AND faction = ?`,
        [kills, r.faction]
      );
      position = Number(pos.pos);
    }

    res.json({
      char_name: r.char_name,
      level:     r.level,
      classid:   r.classid,
      online:    r.online,
      clan_name: r.clan_name,
      faction:   r.faction,
      kills, rank, nextRank: nextRk, position,
    });
  } catch (err) {
    console.error('[Faction/Player]', err.message);
    res.status(500).json({ error: 'Error buscando personaje' });
  }
});

/* ═══════════════════════════════════════════════════════════════
   GET /api/faction/leaderboard?limit=20
   ═══════════════════════════════════════════════════════════════ */
router.get('/leaderboard', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);

    const [rows] = await db.execute(
      `SELECT c.char_name, fk.faction, fk.kills, c.level, c.classid,
              cl.clan_name, c.online
       FROM faction_kills fk
       JOIN characters c ON c.charId = fk.char_id AND c.deletetime = 0
       JOIN accounts a   ON a.login  = c.account_name AND a.accessLevel < 100
       LEFT JOIN clan_data cl ON cl.clan_id = c.clanid
       WHERE fk.faction IN ('good','evil')
       ORDER BY fk.kills DESC, c.char_name ASC
       LIMIT ?`,
      [limit]
    );

    res.json(rows.map((r, i) => ({
      rank:      i + 1,
      char_name: r.char_name,
      faction:   r.faction,
      kills:     Number(r.kills),
      level:     r.level,
      classid:   r.classid,
      clan_name: r.clan_name,
      online:    r.online,
      rankBadge: getRank(r.kills),
    })));
  } catch (err) {
    console.error('[Faction/Leaderboard]', err.message);
    res.status(500).json({ error: 'Error cargando leaderboard' });
  }
});

module.exports = router;
