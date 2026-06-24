/* ═══════════════════════════════════════════════════════════
   FACTION SYSTEM — Frontend Module
   Depende de: escHtml(), getRankBadge(), getOnlineDot() de main.js
   ═══════════════════════════════════════════════════════════ */
(function () {

  /* ── Cache 30 s por endpoint ─────────────────────────────── */
  const _cache = {};
  async function fFetch(endpoint) {
    if (_cache[endpoint]) return _cache[endpoint];
    const r = await fetch('/api/faction/' + endpoint);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    _cache[endpoint] = data;
    setTimeout(() => { delete _cache[endpoint]; }, 30000);
    return data;
  }
  function clearFactionCache() { Object.keys(_cache).forEach(k => delete _cache[k]); }

  /* ── Helpers visuales ────────────────────────────────────── */
  function rankBadgeHtml(rank) {
    if (!rank) return '';
    const colors = { Recruit:'#888', Soldier:'#4ade80', Captain:'#facc15', General:'#f97316', Commander:'#ef4444' };
    const c = colors[rank.name] || '#888';
    return `<span style="font-size:.65rem;font-weight:700;color:${c};background:${c}20;padding:1px 7px;border-radius:3px;border:1px solid ${c}44;white-space:nowrap">${rank.icon||''} ${rank.name}</span>`;
  }

  function fBadge(faction, gc, ec) {
    if (!faction) return '';
    const c = faction === 'good' ? gc : ec;
    const l = faction === 'good' ? 'GOOD' : 'EVIL';
    return `<span style="font-size:.62rem;font-weight:700;color:${c};background:${c}20;padding:1px 6px;border-radius:3px;border:1px solid ${c}44;vertical-align:middle;margin-left:.35rem">${l}</span>`;
  }

  function fmtMs(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (d > 0) return `${d}d ${h}h ${String(m).padStart(2,'0')}m`;
    return `${h}h ${String(m).padStart(2,'0')}m ${String(sec).padStart(2,'0')}s`;
  }

  /* ── Countdown reset ─────────────────────────────────────── */
  let _resetMs = 0, _resetInterval = null;
  function startResetCountdown(ms) {
    _resetMs = ms;
    if (_resetInterval) clearInterval(_resetInterval);
    const el = document.getElementById('faction-reset-timer');
    if (!el) return;
    const tick = () => { _resetMs = Math.max(0, _resetMs - 1000); el.textContent = fmtMs(_resetMs); };
    tick();
    _resetInterval = setInterval(tick, 1000);
  }

  /* ══════════════════════════════════════════════════════════
     1. DASHBOARD
     ══════════════════════════════════════════════════════════ */
  async function loadDashboard() {
    const el = document.getElementById('faction-dashboard');
    if (!el) return;
    try {
      const d = await fFetch('dashboard');
      const total   = d.goodScore + d.evilScore;
      const goodPct = total > 0 ? Math.round(d.goodScore / total * 100) : 50;
      const evilPct = 100 - goodPct;
      const gc = d.goodColor, ec = d.evilColor;

      el.innerHTML = `
        <div class="faction-cards">
          <div class="faction-card" style="--fc-top:${gc}">
            <div class="faction-card__name" style="color:${gc}">${escHtml(d.goodName)}</div>
            <div class="faction-card__score">${d.goodScore.toLocaleString()} <span>pts</span></div>
            <div class="faction-card__stats">
              <div><span class="fc-lbl">Online</span><span class="fc-val" style="color:${gc}">${d.onlineGood}</span></div>
              <div><span class="fc-lbl">Miembros</span><span class="fc-val">${d.membersGood}</span></div>
            </div>
          </div>

          <div class="faction-vs-col">
            <div class="faction-vs-label">VS</div>
            <div class="faction-reset-box">
              <div class="faction-reset-lbl">RESET EN</div>
              <div class="faction-reset-timer" id="faction-reset-timer">--</div>
            </div>
          </div>

          <div class="faction-card" style="--fc-top:${ec}">
            <div class="faction-card__name" style="color:${ec}">${escHtml(d.evilName)}</div>
            <div class="faction-card__score">${d.evilScore.toLocaleString()} <span>pts</span></div>
            <div class="faction-card__stats">
              <div><span class="fc-lbl">Online</span><span class="fc-val" style="color:${ec}">${d.onlineEvil}</span></div>
              <div><span class="fc-lbl">Miembros</span><span class="fc-val">${d.membersEvil}</span></div>
            </div>
          </div>
        </div>

        <div class="faction-progress-wrap">
          <div class="faction-progress-bar">
            <div class="faction-prog-good" style="width:${goodPct}%;background:${gc}">
              ${goodPct > 12 ? `<span>${goodPct}%</span>` : ''}
            </div>
            <div class="faction-prog-evil" style="width:${evilPct}%;background:${ec}">
              ${evilPct > 12 ? `<span>${evilPct}%</span>` : ''}
            </div>
          </div>
          <div class="faction-progress-labels">
            <span style="color:${gc}">${escHtml(d.goodName)}</span>
            <span style="color:${ec}">${escHtml(d.evilName)}</span>
          </div>
        </div>`;

      startResetCountdown(d.msUntilReset);
    } catch (e) {
      el.innerHTML = `<p class="text-center text-muted" style="padding:2rem">Error cargando dashboard</p>`;
    }
  }

  /* ══════════════════════════════════════════════════════════
     2. TOP KILLERS
     ══════════════════════════════════════════════════════════ */
  async function loadTopKillers() {
    const gEl = document.getElementById('faction-top-good');
    const eEl = document.getElementById('faction-top-evil');
    if (!gEl || !eEl) return;

    const loading = '<p class="text-center text-muted" style="padding:1rem">Cargando...</p>';
    gEl.innerHTML = eEl.innerHTML = loading;

    try {
      const [{ good, evil }, dash] = await Promise.all([fFetch('top-killers'), fFetch('dashboard')]);

      function renderCol(list) {
        if (!list.length) return '<p class="text-center text-muted" style="padding:1rem">Sin kills registradas</p>';
        return '<div class="table-wrap"><table class="ranking-table">' +
          '<thead><tr><th>#</th><th>Personaje</th><th>Nv.</th><th>Rango</th><th>Kills</th><th></th></tr></thead>' +
          '<tbody>' + list.map(function(r, i) {
            return '<tr>' +
              '<td>' + getRankBadge(i + 1) + '</td>' +
              '<td>' +
                '<strong>' + escHtml(r.char_name) + '</strong>' +
                (r.clan_name ? '<div style="font-size:.72rem;color:var(--text-muted)">[' + escHtml(r.clan_name) + ']</div>' : '') +
              '</td>' +
              '<td><span class="text-cyan">Lv ' + (r.level || '?') + '</span></td>' +
              '<td>' + rankBadgeHtml(r.rank) + '</td>' +
              '<td><span class="kills-badge kills-zone">🏹 ' + r.kills.toLocaleString() + '</span></td>' +
              '<td>' + getOnlineDot(r.online) + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>';
      }

      gEl.innerHTML = renderCol(good);
      eEl.innerHTML = renderCol(evil);
    } catch (e) {
      gEl.innerHTML = eEl.innerHTML = '<p class="text-center text-muted" style="padding:1rem">Error cargando datos</p>';
    }
  }

  /* ══════════════════════════════════════════════════════════
     3. BATTLE ROYALE
     ══════════════════════════════════════════════════════════ */
  let _brChart = null;

  async function loadBRStats() {
    const el = document.getElementById('faction-br-content');
    if (!el) return;
    el.innerHTML = `<p class="text-center text-muted" style="padding:1rem">Cargando...</p>`;

    try {
      const [data, dash] = await Promise.all([fFetch('br-stats'), fFetch('dashboard')]);
      const gc = dash.goodColor, ec = dash.evilColor;
      const gn = escHtml(dash.goodName), en = escHtml(dash.evilName);

      var histRows = data.history.map(function(w) {
        var winner = w.good > w.evil ? 'good' : w.evil > w.good ? 'evil' : 'tie';
        var wc  = winner === 'good' ? gc : winner === 'evil' ? ec : '#666';
        var wLbl = winner === 'good' ? '🏆 ' + gn : winner === 'evil' ? '🏆 ' + en : 'Empate';
        return '<tr>' +
          '<td style="color:var(--text-muted);font-size:.82rem;white-space:nowrap">' + w.week + '</td>' +
          '<td style="color:' + gc + ';font-weight:600;text-align:center">' + (w.good || 0) + '</td>' +
          '<td style="color:' + ec + ';font-weight:600;text-align:center">' + (w.evil || 0) + '</td>' +
          '<td><span style="color:' + wc + ';font-weight:700">' + wLbl + '</span></td>' +
        '</tr>';
      }).join('');

      el.innerHTML =
        '<div class="faction-br-scoreboard">' +
          '<div class="faction-br-score" style="color:' + gc + '">' +
            '<div class="faction-br-wins">' + data.thisWeek.good + '</div>' +
            '<div class="faction-br-label">' + gn + '</div>' +
          '</div>' +
          '<div class="faction-br-vs">BR<br><span style="font-size:.7rem;font-weight:400;color:var(--text-muted)">Esta semana</span></div>' +
          '<div class="faction-br-score" style="color:' + ec + '">' +
            '<div class="faction-br-wins">' + data.thisWeek.evil + '</div>' +
            '<div class="faction-br-label">' + en + '</div>' +
          '</div>' +
        '</div>' +
        (data.history.length
          ? '<div style="margin-top:1.75rem"><canvas id="faction-br-chart" style="max-height:220px"></canvas></div>' +
            '<div class="table-wrap" style="margin-top:1.5rem">' +
              '<table class="ranking-table">' +
                '<thead><tr>' +
                  '<th>Semana</th>' +
                  '<th style="color:' + gc + ';text-align:center">' + gn + '</th>' +
                  '<th style="color:' + ec + ';text-align:center">' + en + '</th>' +
                  '<th>Ganador</th>' +
                '</tr></thead>' +
                '<tbody>' + histRows + '</tbody>' +
              '</table>' +
            '</div>'
          : '');

      if (data.history.length && window.Chart) {
        if (_brChart) { _brChart.destroy(); _brChart = null; }
        const hist   = [...data.history].reverse();
        const labels = hist.map(w => w.week);
        const ctx    = document.getElementById('faction-br-chart')?.getContext('2d');
        if (ctx) {
          _brChart = new Chart(ctx, {
            type: 'bar',
            data: {
              labels,
              datasets: [
                { label: dash.goodName, data: hist.map(w => w.good), backgroundColor: gc + 'AA', borderColor: gc, borderWidth: 1, borderRadius: 4 },
                { label: dash.evilName, data: hist.map(w => w.evil), backgroundColor: ec + 'AA', borderColor: ec, borderWidth: 1, borderRadius: 4 },
              ],
            },
            options: {
              responsive: true,
              plugins: { legend: { labels: { color: '#ccc', font: { size: 12 } } } },
              scales: {
                x: { ticks: { color: '#aaa', font: { size: 11 } }, grid: { color: '#2a2a2a' } },
                y: { ticks: { color: '#aaa', stepSize: 1 }, grid: { color: '#2a2a2a' }, beginAtZero: true },
              },
            },
          });
        }
      }
    } catch (e) {
      el.innerHTML = `<p class="text-center text-muted" style="padding:1rem">Error cargando BR stats</p>`;
    }
  }

  /* ══════════════════════════════════════════════════════════
     4. HISTORIAL SEMANAL
     ══════════════════════════════════════════════════════════ */
  async function loadHistory() {
    const el = document.getElementById('faction-history-content');
    if (!el) return;
    el.innerHTML = `<p class="text-center text-muted" style="padding:1rem">Cargando...</p>`;

    try {
      const [data, dash] = await Promise.all([fFetch('weekly-history'), fFetch('dashboard')]);
      const gc = dash.goodColor, ec = dash.evilColor;

      const streakHtml = (data.streak > 0 && data.streakFaction)
        ? `<div class="faction-streak-banner" style="border-color:${data.streakFaction==='good'?gc:ec}40;color:${data.streakFaction==='good'?gc:ec}">
             🔥 Racha activa — <strong>${data.streak} semana${data.streak!==1?'s':''} consecutiva${data.streak!==1?'s':''}</strong>
             de <strong>${escHtml(data.streakFaction==='good'?dash.goodName:dash.evilName)}</strong>
           </div>` : '';

      const rows = data.weeks.map(w => {
        const wc   = w.winner === 'good' ? gc : w.winner === 'evil' ? ec : '#666';
        const wLbl = w.winner === 'good' ? escHtml(dash.goodName) : w.winner === 'evil' ? escHtml(dash.evilName) : 'Empate';
        return `<tr>
          <td style="color:var(--text-muted);font-size:.82rem;white-space:nowrap">${w.week_year} S${String(w.week_number).padStart(2,'0')}</td>
          <td style="color:${gc};font-weight:600">${w.good.toLocaleString()}</td>
          <td style="color:${ec};font-weight:600">${w.evil.toLocaleString()}</td>
          <td><span style="color:${wc};font-weight:700">${w.winner!=='tie'?'🏆 ':''}${wLbl}</span></td>
        </tr>`;
      }).join('');

      el.innerHTML = streakHtml + `
        <div class="table-wrap">
          <table class="ranking-table">
            <thead><tr>
              <th>Semana</th>
              <th style="color:${gc}">${escHtml(dash.goodName)}</th>
              <th style="color:${ec}">${escHtml(dash.evilName)}</th>
              <th>Ganador</th>
            </tr></thead>
            <tbody>${rows || `<tr><td colspan="4" class="text-center text-muted" style="padding:1.5rem">Sin historial disponible</td></tr>`}</tbody>
          </table>
        </div>`;
    } catch (e) {
      el.innerHTML = `<p class="text-center text-muted" style="padding:1rem">Error cargando historial</p>`;
    }
  }

  /* ══════════════════════════════════════════════════════════
     5. BUSCAR JUGADOR
     ══════════════════════════════════════════════════════════ */
  async function searchPlayer() {
    const input  = document.getElementById('faction-search-input');
    const result = document.getElementById('faction-search-result');
    if (!input || !result) return;

    const name = input.value.trim();
    if (!name) return;

    result.innerHTML = `<p class="text-center text-muted" style="padding:1.5rem">Buscando...</p>`;

    try {
      const [res, dash] = await Promise.all([
        fetch('/api/faction/player/' + encodeURIComponent(name)),
        fFetch('dashboard'),
      ]);

      if (res.status === 404) {
        result.innerHTML = `<p class="text-center text-muted" style="padding:1.5rem">Personaje "<strong>${escHtml(name)}</strong>" no encontrado</p>`;
        return;
      }

      const d  = await res.json();
      const gc = dash.goodColor, ec = dash.evilColor;
      const fc = d.faction === 'good' ? gc : d.faction === 'evil' ? ec : '#888';
      const fn = d.faction === 'good' ? dash.goodName : d.faction === 'evil' ? dash.evilName : 'Sin facción';

      const curMin  = d.rank?.min ?? 0;
      const nextMin = d.nextRank?.min ?? d.kills;
      const pct     = d.nextRank
        ? Math.min(100, Math.round((d.kills - curMin) / (nextMin - curMin) * 100))
        : 100;

      result.innerHTML = `
        <div class="faction-player-card" style="--fp-color:${fc}">
          <div class="faction-player-card__head">
            <div>
              <span class="faction-player-card__name">${escHtml(d.char_name)}</span>
              <span style="color:${fc};font-size:.82rem;margin-left:.5rem;font-weight:600">${escHtml(fn)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:.6rem">
              <span class="text-cyan" style="font-size:.85rem">Nv.${d.level}</span>
              ${d.online ? `<span class="online-dot online" style="width:8px;height:8px;flex-shrink:0"></span>` : ''}
            </div>
          </div>
          <div class="faction-player-card__body">
            <div class="fc-stat-group">
              <div class="fc-lbl">Kills totales</div>
              <div style="font-size:1.6rem;font-weight:900;color:${fc};line-height:1">${d.kills.toLocaleString()}</div>
            </div>
            <div class="fc-stat-group">
              <div class="fc-lbl">Rango actual</div>
              <div style="margin-top:.25rem">${rankBadgeHtml(d.rank)}</div>
            </div>
            ${d.position != null ? `<div class="fc-stat-group">
              <div class="fc-lbl">Posición</div>
              <div class="fc-val">#${d.position} en ${escHtml(fn)}</div>
            </div>` : ''}
            ${d.clan_name ? `<div class="fc-stat-group">
              <div class="fc-lbl">Clan</div>
              <div class="fc-val">${escHtml(d.clan_name)}</div>
            </div>` : ''}
          </div>
          ${d.nextRank ? `
          <div class="faction-player-card__prog">
            <div class="faction-player-prog-labels">
              <span>${d.rank?.name} (${d.kills})</span>
              <span>${d.nextRank.name} (${nextMin})</span>
            </div>
            <div class="faction-player-prog-bar">
              <div style="width:${pct}%;background:${fc}"></div>
            </div>
            <div style="font-size:.72rem;color:var(--text-muted);margin-top:.3rem;text-align:right">
              ${(nextMin - d.kills).toLocaleString()} kills para ${d.nextRank.name}
            </div>
          </div>` : `
          <div style="text-align:center;padding:.6rem 0;font-size:.85rem;color:#facc15;font-weight:600">
            👑 Rango máximo — Commander
          </div>`}
        </div>`;
    } catch (e) {
      result.innerHTML = `<p class="text-center text-muted" style="padding:1rem">Error buscando personaje</p>`;
    }
  }

  /* ══════════════════════════════════════════════════════════
     6. LEADERBOARD GLOBAL
     ══════════════════════════════════════════════════════════ */
  async function loadLeaderboard() {
    const tb = document.getElementById('faction-leaderboard-tbody');
    if (!tb) return;
    tb.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding:2rem">Cargando...</td></tr>`;

    try {
      const [rows, dash] = await Promise.all([fFetch('leaderboard'), fFetch('dashboard')]);
      const gc = dash.goodColor, ec = dash.evilColor;

      tb.innerHTML = rows.map(r => `
        <tr>
          <td>${getRankBadge(r.rank)}</td>
          <td>
            <div style="display:flex;align-items:center;gap:.4rem;flex-wrap:wrap">
              <strong>${escHtml(r.char_name)}</strong>
              ${fBadge(r.faction, gc, ec)}
            </div>
            ${r.clan_name ? `<div style="font-size:.72rem;color:var(--text-muted)">[${escHtml(r.clan_name)}]</div>` : ''}
          </td>
          <td><span class="text-cyan">Lv ${r.level||'?'}</span></td>
          <td>${rankBadgeHtml(r.rankBadge)}</td>
          <td><span class="kills-badge kills-zone">🏹 ${r.kills.toLocaleString()}</span></td>
          <td>${getOnlineDot(r.online)}</td>
        </tr>`).join('') ||
        `<tr><td colspan="6" class="text-center text-muted" style="padding:2rem">Sin datos aún</td></tr>`;
    } catch (e) {
      tb.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding:1rem">Error cargando leaderboard</td></tr>`;
    }
  }

  /* ══════════════════════════════════════════════════════════
     SUB-TABS internos
     ══════════════════════════════════════════════════════════ */
  const TAB_LOADERS = {
    'top-killers': loadTopKillers,
    'br':          loadBRStats,
    'history':     loadHistory,
    'leaderboard': loadLeaderboard,
  };

  function initFactionTabs() {
    document.querySelectorAll('[data-faction-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-faction-tab]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.factionTab;
        document.querySelectorAll('[data-faction-panel]').forEach(p => {
          p.style.display = p.dataset.factionPanel === tab ? '' : 'none';
        });
        if (TAB_LOADERS[tab]) TAB_LOADERS[tab]();
      });
    });
  }

  /* ══════════════════════════════════════════════════════════
     ENTRADA PÚBLICA — se llama desde navigate('faction')
     ══════════════════════════════════════════════════════════ */
  window.loadFactionSection = async function () {
    clearFactionCache();
    await loadDashboard();
    initFactionTabs();
    loadTopKillers();   // primer tab activo
  };

  window.searchFactionPlayer = searchPlayer;

})();
