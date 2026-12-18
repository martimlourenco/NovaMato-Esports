// ====================================================================
// ⚔️ TORNEIOS 1V1 — PARTICIPANTES, SORTEIO E QUADRO DE ELIMINATÓRIAS
// ====================================================================
const TOURNAMENT_KEY = 'novamato_tournament';

// rounds[ronda][duelo] = { a, b, winner: 'a' | 'b' | null, bye }
let TOURNAMENT = { name: 'Torneio 1v1 Novamato', guests: [], selected: [], rounds: [] };

try {
    const saved = JSON.parse(localStorage.getItem(TOURNAMENT_KEY));
    if (saved && [saved.guests, saved.selected, saved.rounds].every(Array.isArray)) TOURNAMENT = saved;
} catch (e) {}

// Vencedores: os publicados vêm do torneios.json, os locais ficam neste browser
const TOURNAMENT_WINNERS_KEY = 'novamato_tournament_winners';
let PUBLISHED_WINNERS = [];
let LOCAL_WINNERS = [];

try {
    const savedWinners = JSON.parse(localStorage.getItem(TOURNAMENT_WINNERS_KEY));
    if (Array.isArray(savedWinners)) LOCAL_WINNERS = savedWinners;
} catch (e) {}

function saveLocalWinners() {
    try {
        localStorage.setItem(TOURNAMENT_WINNERS_KEY, JSON.stringify(LOCAL_WINNERS));
    } catch (e) {}
}

function getTournamentToday() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

function newTournamentId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getTournamentWinners() {
    const byId = new Map([...PUBLISHED_WINNERS, ...LOCAL_WINNERS].map(item => [item.id, item]));
    return [...byId.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

async function loadPublishedWinners() {
    try {
        const response = await fetch('torneios.json', { cache: 'no-store' });
        const winners = response.ok ? await response.json() : [];
        if (!Array.isArray(winners)) return;
        PUBLISHED_WINNERS = winners
            .filter(item => item?.winner)
            .map(item => ({ ...item, id: item.id || `${item.date}|${item.name}|${item.winner}` }));
        if (PUBLISHED_WINNERS.length) renderTournament();
    } catch (e) {}
}

// Regista o campeão do torneio atual, ou retira-o se a final for anulada
function syncTournamentWinner() {
    if (!TOURNAMENT.id) TOURNAMENT.id = newTournamentId();
    const previous = LOCAL_WINNERS.find(item => item.id === TOURNAMENT.id);
    LOCAL_WINNERS = LOCAL_WINNERS.filter(item => item.id !== TOURNAMENT.id);
    const winner = getTournamentChampion();
    if (winner) {
        const final = TOURNAMENT.rounds[TOURNAMENT.rounds.length - 1][0];
        LOCAL_WINNERS.push({
            id: TOURNAMENT.id,
            name: TOURNAMENT.name,
            winner,
            runnerUp: final.winner === 'a' ? final.b : final.a,
            date: previous?.date || getTournamentToday()
        });
    }
    saveLocalWinners();
}

function addTournamentWinner(event) {
    event.preventDefault();
    const winner = document.getElementById('pastWinner').value.trim();
    const date = document.getElementById('pastWinnerDate').value;
    if (!winner || !date) return;
    LOCAL_WINNERS.push({
        id: newTournamentId(),
        name: document.getElementById('pastWinnerTournament').value.trim() || 'Torneio 1v1 Novamato',
        winner,
        date
    });
    saveLocalWinners();
    renderTournament();
    showToast(`🏆 ${winner} adicionado aos vencedores!`);
}

function removeTournamentWinner(index) {
    const item = getTournamentWinners()[index];
    if (!item || !confirm(`Remover ${item.winner} dos vencedores?`)) return;
    LOCAL_WINNERS = LOCAL_WINNERS.filter(entry => entry.id !== item.id);
    saveLocalWinners();
    renderTournament();
}

function exportTournamentWinners() {
    const blob = new Blob([JSON.stringify(getTournamentWinners(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'torneios.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('📦 Ficheiro torneios.json criado!');
}

function saveTournament() {
    try {
        localStorage.setItem(TOURNAMENT_KEY, JSON.stringify(TOURNAMENT));
    } catch (e) {}
}

function getTournamentPlayers() {
    return [...ROSTER_DATA.cs2.map(p => p.name), ...TOURNAMENT.guests];
}

function shuffleList(list) {
    const result = [...list];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

function buildTournamentRounds(names) {
    const players = shuffleList(names);
    let matchCount = 1;
    while (matchCount * 2 < players.length) matchCount *= 2;

    // Cada duelo recebe um jogador; os restantes preenchem o outro lado.
    // Quem fica sem adversário passa diretamente à ronda seguinte.
    const first = players.slice(0, matchCount).map((a, i) => {
        const b = players[matchCount + i] ?? null;
        return { a, b, winner: b ? null : 'a', bye: !b };
    });

    const rounds = [shuffleList(first)];
    for (let size = matchCount / 2; size >= 1; size /= 2) {
        rounds.push(Array.from({ length: size }, () => ({ a: null, b: null, winner: null, bye: false })));
    }
    rounds[0].forEach((match, i) => {
        if (match.bye) advanceTournamentWinner(rounds, 0, i);
    });
    return rounds;
}

// Passa o vencedor à ronda seguinte e anula resultados que deixaram de ser válidos
function advanceTournamentWinner(rounds, round, index) {
    const next = rounds[round + 1]?.[Math.floor(index / 2)];
    if (!next) return;
    const match = rounds[round][index];
    const side = index % 2 ? 'b' : 'a';
    const name = match.winner ? match[match.winner] : null;
    if (next[side] === name) return;
    next[side] = name;
    next.winner = null;
    advanceTournamentWinner(rounds, round + 1, Math.floor(index / 2));
}

function getTournamentRoundName(round, total) {
    return ['Final', 'Meias-finais', 'Quartos de final', 'Oitavos de final'][total - 1 - round] || `Ronda ${round + 1}`;
}

function getTournamentChampion() {
    const final = TOURNAMENT.rounds[TOURNAMENT.rounds.length - 1]?.[0];
    return final?.winner ? final[final.winner] : null;
}

function toggleTournamentPlayer(index) {
    const name = getTournamentPlayers()[index];
    if (!name) return;
    TOURNAMENT.selected = TOURNAMENT.selected.includes(name)
        ? TOURNAMENT.selected.filter(n => n !== name)
        : [...TOURNAMENT.selected, name];
    saveTournament();
    renderTournament();
}

function selectAllTournamentPlayers(all) {
    TOURNAMENT.selected = all ? getTournamentPlayers() : [];
    saveTournament();
    renderTournament();
}

function addTournamentGuest(event) {
    event.preventDefault();
    const name = document.getElementById('tournamentGuest').value.trim();
    if (!name) return;
    if (getTournamentPlayers().some(n => n.toLowerCase() === name.toLowerCase())) {
        showToast('⚠️ Esse jogador já está na lista.');
        return;
    }
    TOURNAMENT.guests.push(name);
    TOURNAMENT.selected.push(name);
    saveTournament();
    renderTournament();
    document.getElementById('tournamentGuest').focus();
}

function removeTournamentGuest(index) {
    const [name] = TOURNAMENT.guests.splice(index, 1);
    TOURNAMENT.selected = TOURNAMENT.selected.filter(n => n !== name);
    saveTournament();
    renderTournament();
}

function renameTournament(value) {
    TOURNAMENT.name = value.trim() || 'Torneio 1v1 Novamato';
    saveTournament();
}

function drawTournament() {
    if (TOURNAMENT.selected.length < 2) {
        showToast('⚠️ Escolhe pelo menos 2 participantes.');
        return;
    }
    const hasResults = TOURNAMENT.rounds.some(round => round.some(m => m.winner && !m.bye));
    if (hasResults && !confirm('Sortear de novo? Os resultados atuais serão apagados.')) return;

    TOURNAMENT.id = newTournamentId();
    TOURNAMENT.rounds = buildTournamentRounds(TOURNAMENT.selected);
    saveTournament();
    renderTournament();
    showToast('🎲 Duelos sorteados!');
    playRetroSound('open');
}

function editTournamentPlayers() {
    if (!confirm('Voltar aos participantes? O quadro atual será apagado.')) return;
    TOURNAMENT.rounds = [];
    saveTournament();
    renderTournament();
}

function setTournamentWinner(round, index, side) {
    const match = TOURNAMENT.rounds[round]?.[index];
    if (!match || match.bye || !match.a || !match.b) return;
    match.winner = match.winner === side ? null : side;
    advanceTournamentWinner(TOURNAMENT.rounds, round, index);
    syncTournamentWinner();
    saveTournament();
    renderTournament();
    playRetroSound('click');

    const champion = getTournamentChampion();
    if (champion && round === TOURNAMENT.rounds.length - 1) showToast(`🏆 ${champion} venceu o torneio!`);
}

function copyTournament() {
    const total = TOURNAMENT.rounds.length;
    const lines = [`⚔️ ${TOURNAMENT.name}`];
    TOURNAMENT.rounds.forEach((round, r) => {
        const matches = round.filter(m => m.a || m.b);
        if (!matches.length) return;
        lines.push('', getTournamentRoundName(r, total));
        matches.forEach(m => {
            if (m.bye) lines.push(`• ${m.a} passa direto`);
            else lines.push(`• ${m.a || '?'} vs ${m.b || '?'}${m.winner ? ` → ${m[m.winner]}` : ''}`);
        });
    });
    const champion = getTournamentChampion();
    if (champion) lines.push('', `🏆 Campeão: ${champion}`);
    copyText(lines.join('\n'), '📋 Torneio copiado!');
}

function renderTournamentSetup() {
    const rosterSize = ROSTER_DATA.cs2.length;
    const count = TOURNAMENT.selected.length;
    const players = getTournamentPlayers().map((name, i) => {
        const on = TOURNAMENT.selected.includes(name);
        const remove = i >= rosterSize
            ? `<button class="tournament-remove" onclick="removeTournamentGuest(${i - rosterSize})" aria-label="Remover ${escapeYtHtml(name)}">✕</button>`
            : '';
        return `
            <div class="tournament-player ${on ? 'selected' : ''}">
                <label>
                    <input type="checkbox" ${on ? 'checked' : ''} onchange="toggleTournamentPlayer(${i})">
                    <img src="${escapeYtHtml(getPlayerPhoto(name))}" alt="">
                    <span>${escapeYtHtml(name)}</span>
                </label>
                ${remove}
            </div>`;
    }).join('');

    return `
        <label class="tournament-label" for="tournamentName">Nome do torneio</label>
        <input id="tournamentName" class="retro-input tournament-name" maxlength="60" value="${escapeYtHtml(TOURNAMENT.name)}" onchange="renameTournament(this.value)">

        <div class="tournament-bar">
            <strong>Participantes: ${count}</strong>
            <div class="tournament-actions">
                <button class="retro-btn" onclick="selectAllTournamentPlayers(true)">Todos</button>
                <button class="retro-btn" onclick="selectAllTournamentPlayers(false)">Nenhum</button>
            </div>
        </div>
        <div class="tournament-players">${players}</div>

        <form class="tournament-guest" onsubmit="addTournamentGuest(event)">
            <input id="tournamentGuest" class="retro-input" maxlength="30" placeholder="Nome de um convidado" aria-label="Nome de um convidado">
            <button class="retro-btn" type="submit">Adicionar</button>
        </form>

        <button class="retro-btn retro-btn-accent tournament-draw" onclick="drawTournament()" ${count < 2 ? 'disabled' : ''}>
            ${count < 2 ? 'Escolhe pelo menos 2 participantes' : '🎲 Sortear duelos'}
        </button>`;
}

function renderTournamentBracket() {
    const total = TOURNAMENT.rounds.length;
    const champion = getTournamentChampion();

    const rounds = TOURNAMENT.rounds.map((round, r) => {
        const matches = round.map((match, i) => {
            const sides = ['a', 'b'].map(side => {
                const name = match[side];
                if (side === 'b' && match.bye) return '<div class="tournament-side empty">Passa direto</div>';
                if (!name) return '<div class="tournament-side empty">Por definir</div>';
                const state = !match.winner || match.bye ? '' : (match.winner === side ? 'winner' : 'loser');
                return `
                    <button class="tournament-side ${state}" aria-pressed="${state === 'winner'}"
                        onclick="setTournamentWinner(${r}, ${i}, '${side}')" ${match.a && match.b ? '' : 'disabled'}>
                        <img src="${escapeYtHtml(getPlayerPhoto(name))}" alt="">
                        <span>${escapeYtHtml(name)}</span>
                        ${state === 'winner' ? '<b>✓</b>' : ''}
                    </button>`;
            }).join('');
            return `<div class="tournament-slot"><div class="tournament-match">${sides}</div></div>`;
        }).join('');
        return `
            <section class="tournament-round">
                <h4>${getTournamentRoundName(r, total)}</h4>
                <div class="tournament-matches">${matches}</div>
            </section>`;
    }).join('');

    return `
        <div class="tournament-bar">
            <h3>${escapeYtHtml(TOURNAMENT.name)}</h3>
            <div class="tournament-actions">
                <button class="retro-btn" onclick="copyTournament()">Copiar</button>
                <button class="retro-btn" onclick="drawTournament()">Sortear de novo</button>
                <button class="retro-btn" onclick="editTournamentPlayers()">Participantes</button>
            </div>
        </div>
        ${champion
            ? `<div class="tournament-champion">
                <img src="${escapeYtHtml(getPlayerPhoto(champion))}" alt="">
                <div><small>🏆 Campeão</small><strong>${escapeYtHtml(champion)}</strong></div>
               </div>`
            : '<p class="tournament-hint">Clica no vencedor de cada duelo para o passar à ronda seguinte. Clica outra vez para anular.</p>'}
        <div class="tournament-bracket">${rounds}</div>`;
}

function renderTournamentWinners() {
    const winners = getTournamentWinners();
    const localIds = new Set(LOCAL_WINNERS.map(item => item.id));
    const titles = {};
    winners.forEach(item => { titles[item.winner] = (titles[item.winner] || 0) + 1; });

    const list = winners.map((item, i) => `
        <li class="tournament-winner">
            <img src="${escapeYtHtml(getPlayerPhoto(item.winner))}" alt="">
            <div>
                <strong>${escapeYtHtml(item.winner)}</strong>${titles[item.winner] > 1 ? ` <em>${titles[item.winner]} títulos</em>` : ''}
                <small>${escapeYtHtml(item.name)}${item.runnerUp ? ` · final contra ${escapeYtHtml(item.runnerUp)}` : ''}</small>
            </div>
            <time>${escapeYtHtml(formatBotDate(item.date))}</time>
            ${localIds.has(item.id) ? `<button class="tournament-remove" onclick="removeTournamentWinner(${i})" aria-label="Remover ${escapeYtHtml(item.winner)}">✕</button>` : ''}
        </li>`).join('');

    return `
        <section class="tournament-winners">
            <div class="tournament-bar">
                <h3>🏆 Vencedores</h3>
                ${LOCAL_WINNERS.length ? '<button class="retro-btn" onclick="exportTournamentWinners()">Exportar torneios.json</button>' : ''}
            </div>
            ${list ? `<ul>${list}</ul>` : '<p class="tournament-hint">Ainda não há vencedores. O campeão de cada torneio aparece aqui.</p>'}
            <details>
                <summary>Adicionar vencedor de um torneio anterior</summary>
                <form class="tournament-guest" onsubmit="addTournamentWinner(event)">
                    <input id="pastWinner" class="retro-input" list="pastWinnerNames" maxlength="30" required placeholder="Vencedor" aria-label="Vencedor">
                    <datalist id="pastWinnerNames">${getTournamentPlayers().map(n => `<option value="${escapeYtHtml(n)}">`).join('')}</datalist>
                    <input id="pastWinnerTournament" class="retro-input" maxlength="60" placeholder="Nome do torneio" aria-label="Nome do torneio">
                    <input id="pastWinnerDate" class="retro-input" type="date" required value="${getTournamentToday()}" aria-label="Data">
                    <button class="retro-btn" type="submit">Adicionar</button>
                </form>
            </details>
        </section>`;
}

function renderTournament() {
    const container = document.getElementById('tournamentBody');
    if (!container) return;
    // Manter a posição horizontal do quadro ao redesenhar (importante no telemóvel)
    const scrollLeft = container.querySelector('.tournament-bracket')?.scrollLeft || 0;
    container.innerHTML = (TOURNAMENT.rounds.length ? renderTournamentBracket() : renderTournamentSetup())
        + renderTournamentWinners();
    const bracket = container.querySelector('.tournament-bracket');
    if (bracket) bracket.scrollLeft = scrollLeft;
}

document.addEventListener('DOMContentLoaded', () => {
    renderTournament();
    loadPublishedWinners();
});
