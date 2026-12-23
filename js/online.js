// Private WebRTC rooms. The host simulates the fight and streams the arena;
// the guest supplies controller input. The room server only exchanges connection details.
const Online = {
    peer: null,
    channel: null,
    role: null,
    guestFighter: null,
    remoteInput: {},
    remoteInputAt: 0,
    game: null,
    stream: null,
    frameTimer: null,
    inputTimer: null,
    busy: false,
    hostFighter: null,
    init() {
        const byId = id => document.getElementById(id);
        byId('online-host').addEventListener('click', () => this.createRoom());
        byId('online-join-form').addEventListener('submit', event => { event.preventDefault(); this.joinRoom(); });
        byId('online-start').addEventListener('click', () => this.startMatch());
        byId('online-back').addEventListener('click', returnToMenu);
        byId('online-copy').addEventListener('click', async () => {
            const field = byId('online-code-out');
            field.select();
            try { await navigator.clipboard.writeText(field.value); this.status('Room code copied.'); }
            catch { this.status('Select and copy the room code.'); }
        });
        byId('online-fighter').addEventListener('change', () => {
            this.refreshRoom();
            if (this.role) this.send({ kind: 'fighter', key: byId('online-fighter').value });
        });
        byId('online-code-in').addEventListener('input', event => {
            event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
            this.refreshRoom();
        });
        window.addEventListener('pagehide', () => this.leaveRoom());
    },
    status(text) { document.getElementById('online-status').textContent = text; },
    open() {
        document.getElementById('title-screen').style.display = 'none';
        document.getElementById('online-screen').hidden = false;
        const picker = document.getElementById('online-fighter');
        picker.replaceChildren();
        for (const key of Modes.pool()) picker.add(new Option(Roster.displayName(key), key));
        const map = document.getElementById('online-map');
        map.replaceChildren();
        for (const arena of MapLayouts) map.add(new Option(arena.name, arena.name));
        this.refreshRoom();
        this.showLobby(false);
        this.status(typeof RTCPeerConnection === 'function' ? 'Create a room or enter your friend’s six-character code.' : 'This browser does not support WebRTC.');
    },
    showLobby(show) {
        document.getElementById('online-title').textContent = show ? 'Private Room Lobby' : 'Online Private Room';
        document.getElementById('online-entry').hidden = show;
        document.getElementById('online-controls').hidden = !show;
        document.getElementById('online-back').textContent = show ? 'Leave Room' : 'Main Menu';
    },
    refreshRoom() {
        const byId = id => document.getElementById(id);
        const connected = this.channel?.readyState === 'open';
        const hasCode = /^[A-Z0-9]{6}$/.test(byId('online-code-in').value.trim());
        const supported = typeof RTCPeerConnection === 'function';
        byId('online-host').disabled = this.busy || connected || !supported;
        byId('online-join').disabled = this.busy || connected || !hasCode || !supported;
        byId('online-copy').disabled = !byId('online-code-out').value;
        byId('online-start').disabled = !connected || this.role !== 'host' || !this.guestFighter;
        byId('online-rules').hidden = this.role !== 'host';
        byId('online-start').hidden = this.role !== 'host';
        byId('online-player-count').textContent = this.joined ? '2 / 2' : '1 / 2';
        byId('online-host-name').textContent = this.role === 'host' ? 'Host (You)' : 'Host';
        byId('online-guest-name').textContent = this.role === 'guest' ? 'Guest (You)' : 'Guest';
        byId('online-host-state').textContent = this.role === 'host' || connected ? 'In room' : 'Connecting';
        byId('online-guest-state').textContent = connected ? 'Connected' : this.joined ? 'Joined · Connecting' : 'Waiting for a player';
        const key = byId('online-fighter').value;
        if (Roster.has(key) && byId('online-fighter-portrait').dataset.sprite !== Roster.spritePath(key)) {
            byId('online-fighter-portrait').dataset.sprite = Roster.spritePath(key);
        }
        const remote = this.role === 'host' ? this.guestFighter : this.hostFighter;
        byId('online-opponent').hidden = !remote;
        byId('online-opponent').textContent = remote ? 'Friend: ' + Roster.displayName(remote) : '';
    },
    async prepare(role) {
        this.close();
        if (typeof RTCPeerConnection !== 'function') throw new Error('WebRTC is unavailable.');
        this.role = role;
        this.busy = true;
        document.getElementById('online-code-out').value = '';
        const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        this.peer = peer;
        this.refreshRoom();
        peer.onconnectionstatechange = () => {
            if (peer !== this.peer) return;
            if (peer.connectionState === 'connected') this.status('Connected. Ready to play.');
            else if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) {
                this.remoteInput = {};
                this.status('Connection interrupted. Create a new room if it does not recover.');
                if (this.role === 'host' && this.game?.running) this.game.setPaused(true);
            }
            this.refreshRoom();
        };
        peer.ontrack = event => {
            if (peer !== this.peer) return;
            const video = document.getElementById('online-video');
            video.srcObject = event.streams[0] || new MediaStream([event.track]);
            video.hidden = !this.playing;
            video.play().catch(() => {});
        };
        peer.ondatachannel = event => { if (peer === this.peer) this.bindChannel(event.channel); };
        return peer;
    },
    bindChannel(channel) {
        this.channel = channel;
        channel.onopen = () => {
            if (channel !== this.channel) return;
            this.status('Connected! Choose a fighter.');
            this.send({ kind: 'fighter', key: document.getElementById('online-fighter').value });
            if (this.role === 'guest') {
                this.startGuestInput();
            }
            this.refreshRoom();
        };
        channel.onclose = () => {
            if (channel !== this.channel) return;
            this.remoteInput = {};
            this.playing = false;
            if (this.role === 'guest') {
                Input.preventGameKeys = false;
                Input.releaseAll();
                document.getElementById('online-controls').hidden = false;
                Sound.playMusic('menu');
            }
            if (this.role === 'host' && this.game?.running) this.game.setPaused(true);
            this.status('Room disconnected.');
            this.refreshRoom();
        };
        channel.onmessage = event => {
            if (channel !== this.channel) return;
            let message;
            try { message = JSON.parse(event.data); } catch { return; }
            if (!message || typeof message !== 'object') return;
            if (this.role === 'host' && message.kind === 'input') {
                this.remoteInput = Object.fromEntries(InputActions.map(action => [action, message.keys?.[action] === true]));
                this.remoteInputAt = performance.now();
            } else if (this.role === 'host' && message.kind === 'fighter' && Roster.has(message.key)) {
                this.guestFighter = message.key;
                this.status(`Friend selected ${Roster.displayName(message.key)}. Ready to fight.`);
                this.refreshRoom();
            } else if (this.role === 'guest' && message.kind === 'fighter' && Roster.has(message.key)) {
                this.hostFighter = message.key;
                this.refreshRoom();
            } else if (this.role === 'guest' && message.kind === 'status') {
                this.status(String(message.text).slice(0, 200));
                this.playing = !!message.playing;
                Input.preventGameKeys = this.playing;
                document.getElementById('online-controls').hidden = this.playing;
                document.getElementById('online-video').hidden = !this.playing;
                if (!this.playing) {
                    Input.releaseAll();
                    Sound.playMusic('menu');
                }
            } else if (this.role === 'guest' && message.kind === 'theme' && MapLayouts.some(map => map.name === message.map)) {
                Sound.playMusic(message.map);
            } else if (this.role === 'guest' && message.kind === 'sound' && Object.hasOwn(Sound.SFX, message.name)) {
                Sound.play(message.name);
            } else if (this.role === 'guest' && message.kind === 'result' && Roster.has(message.key)) {
                Progression.recordRound(message.winner === 'p2' ? 'p1' : message.winner === 'draw' ? 'draw' : 'p2', { p1: message.key }, { p1: message.stats }, false);
            }
        };
    },
    send(message) {
        if (this.channel?.readyState === 'open' && this.channel.bufferedAmount < 64 * 1024) this.channel.send(JSON.stringify(message));
    },
    async gather(peer) {
        if (peer.iceGatheringState === 'complete') return;
        await new Promise(resolve => {
            const finish = () => { clearTimeout(timer); peer.removeEventListener('icegatheringstatechange', changed); resolve(); };
            const changed = () => { if (peer.iceGatheringState === 'complete') finish(); };
            const timer = setTimeout(finish, 8000);
            peer.addEventListener('icegatheringstatechange', changed);
        });
    },
    async request(path, { method = 'GET', session = null, data, keepalive = false } = {}) {
        const headers = {};
        if (session) headers.Authorization = 'Bearer ' + session.token;
        if (data) headers['Content-Type'] = 'application/json';
        for (let attempt = 0; attempt < 3; attempt++) {
            const response = await fetch('/api/rooms' + path, {
                method, headers, body: data ? JSON.stringify(data) : undefined, keepalive,
                signal: keepalive ? undefined : AbortSignal.timeout(15000)
            });
            const result = await response.json().catch(() => null);
            if (result) {
                if (!response.ok) throw new Error(result.error || 'Room request failed.');
                return result;
            }
            // A hosting gateway can temporarily return a plain error page.
            if (keepalive || ![404, 502, 503, 504].includes(response.status) || attempt === 2) break;
            await new Promise(resolve => setTimeout(resolve, 300 * (attempt + 1)));
        }
        throw new Error('The room server could not be reached. Try again shortly.');
    },
    leaveRoom() {
        const session = this.session;
        this.session = null;
        clearTimeout(this.pollTimer);
        if (session) this.request('/' + session.code + '/leave', { method: 'POST', session, keepalive: true }).catch(() => {});
    },
    enterLobby(session, peer) {
        if (peer !== this.peer) {
            this.request('/' + session.code + '/leave', { method: 'POST', session }).catch(() => {});
            return false;
        }
        this.session = session;
        this.joined = this.role === 'guest';
        document.getElementById('online-code-out').value = session.code;
        this.showLobby(true);
        this.status(this.joined ? 'Joined! Connecting to host…' : 'Share this code with a friend.');
        this.refreshRoom();
        this.pollRoom(session, peer);
        return true;
    },
    async pollRoom(session, peer) {
        if (session !== this.session || peer !== this.peer) return;
        try {
            const state = await this.request('/' + session.code, { session });
            if (session !== this.session || peer !== this.peer) return;
            if (state.closed) {
                const game = this.game;
                if (game?.running) game.setPaused(true);
                this.close();
                this.showLobby(false);
                this.status('Room closed. Create or join a new room.');
                this.refreshRoom();
                return;
            }
            if (state.joined && !this.joined) {
                this.joined = true;
                this.status('Your friend joined! Connecting…');
                this.refreshRoom();
            }
            if (this.role === 'host' && state.answer && peer.signalingState === 'have-local-offer') {
                await peer.setRemoteDescription(state.answer);
            } else if (this.role === 'guest' && state.offer && !session.answerSent) {
                if (!peer.remoteDescription) await peer.setRemoteDescription(state.offer);
                if (!peer.localDescription) {
                    await peer.setLocalDescription(await peer.createAnswer());
                    await this.gather(peer);
                }
                if (session !== this.session || peer !== this.peer) return;
                await this.request('/' + session.code + '/answer', { method: 'POST', session, data: peer.localDescription });
                session.answerSent = true;
            }
        } catch (error) {
            if (session === this.session) this.status('Room connection issue: ' + error.message);
        } finally {
            if (session === this.session && peer === this.peer) this.pollTimer = setTimeout(() => this.pollRoom(session, peer), 800);
        }
    },
    async createRoom() {
        if (this.busy) return;
        let peer;
        try {
            peer = await this.prepare('host');
            const session = await this.request('', { method: 'POST' });
            if (!this.enterLobby(session, peer)) return;
            this.canvas = document.createElement('canvas');
            this.canvas.width = 1280;
            this.canvas.height = 800;
            this.stream = this.canvas.captureStream(30);
            for (const track of this.stream.getTracks()) peer.addTrack(track, this.stream);
            this.bindChannel(peer.createDataChannel('mana-brawl'));
            await peer.setLocalDescription(await peer.createOffer());
            await this.gather(peer);
            if (peer !== this.peer) return;
            await this.request('/' + session.code + '/offer', { method: 'POST', session, data: peer.localDescription });
        } catch (error) { if (this.peer === peer) { this.close(); this.status(error.message); } }
        finally { if (this.peer === peer) { this.busy = false; this.refreshRoom(); } }
    },
    async joinRoom() {
        if (this.busy) return;
        let peer;
        try {
            const code = document.getElementById('online-code-in').value.trim().toUpperCase();
            peer = await this.prepare('guest');
            const session = await this.request('/' + code + '/join', { method: 'POST' });
            this.enterLobby(session, peer);
        } catch (error) { if (this.peer === peer) { this.close(); this.status(error.message); } }
        finally { if (this.peer === peer) { this.busy = false; this.refreshRoom(); } }
    },
    startGuestInput() {
        clearInterval(this.inputTimer);
        this.inputTimer = setInterval(() => {
            if (!this.playing) return;
            Input.poll();
            this.send({ kind: 'input', keys: Input.getPlayerInput('p1') });
            Input.endFrame();
        }, 33);
    },
    startMatch() {
        if (this.role !== 'host' || this.channel?.readyState !== 'open' || !this.guestFighter) return;
        selectedMode = 'online';
        storyMode = trainingMode = p2IsNPC = randomClassMode = false;
        p1Selected = document.getElementById('online-fighter').value;
        p2Selected = this.guestFighter;
        selectedMap = document.getElementById('online-map').value || 'Central Arena';
        selectedModifier = 'None';
        matchState = buildNewMatchState();
        matchState.targetWins = 1;
        matchState.stocksPerRound = 1;
        matchState.gameSpeed = 'Normal';
        matchState.timeLimit = Number(document.getElementById('online-time').value);
        document.getElementById('online-screen').hidden = true;
        launchRound();
    },
    attachGame(game) {
        this.game = game;
        this.remoteInput = {};
        const localInput = game.getInputFor.bind(game);
        game.getInputFor = tag => tag === 'p2' ? (performance.now() - this.remoteInputAt < 500 ? this.remoteInput : {}) : localInput(tag);
        this.send({ kind: 'status', text: 'Fight! Use your Player 1 controls.', playing: true });
        this.send({ kind: 'theme', map: game.mapName });
        clearInterval(this.frameTimer);
        this.frameTimer = setInterval(() => this.drawStreamFrame(), 33);
        game.events.on('paused', () => this.send({ kind: 'status', text: 'Host paused.', playing: true }));
        game.events.on('resumed', () => this.send({ kind: 'status', text: 'Fight!', playing: true }));
        const sound = name => this.send({ kind: 'sound', name });
        game.events.on('damaged', ({ amount }) => sound(amount >= 18 ? 'heavy' : 'hit'));
        game.events.on('dodged', () => sound('dodge'));
        game.events.on('ultimate', ({ spent }) => sound(spent ? 'ultimate' : 'command'));
        game.events.on('pickup', () => sound('pickup'));
        game.events.on('countdown', ({ stage }) => sound(stage === 'round' ? 'round' : 'count'));
        game.events.on('fight', () => sound('fight'));
        game.events.on('ko', () => sound('ko'));
        game.events.on('roundOver', ({ winnerTag }) => {
            this.send({ kind: 'result', winner: winnerTag, key: game.matchState.currentClasses.p2, stats: game.roundStats.p2 });
            this.send({ kind: 'status', text: winnerTag === 'draw' ? 'Draw!' : winnerTag === 'p2' ? 'You win!' : 'Host wins!', playing: false });
            sound('victory');
        });
    },
    drawStreamFrame() {
        if (!this.game || !this.canvas) return;
        const ctx = this.canvas.getContext('2d');
        ctx.drawImage(this.game.ctx.canvas, 0, 0, 1280, 800);
        for (const [index, player] of [this.game.player1, this.game.player2].entries()) {
            const x = index ? 935 : 25;
            ctx.fillStyle = '#0f172ad9';
            ctx.fillRect(x, 18, 320, 95);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 18px sans-serif';
            ctx.fillText(Roster.displayName(player.getClassKey()), x + 12, 40);
            for (const [bar, color, pct] of [[0, '#ef4444', player.health / player.maxHealth], [1, '#38bdf8', player.mana / player.maxMana], [2, '#facc15', player.ultimateCharge / player.ultimateRequirement]]) {
                ctx.fillStyle = '#334155';
                ctx.fillRect(x + 12, 48 + bar * 18, 296, 11);
                ctx.fillStyle = color;
                ctx.fillRect(x + 12, 48 + bar * 18, 296 * Math.max(0, Math.min(1, pct)), 11);
            }
        }
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = 'bold 25px sans-serif';
        ctx.fillStyle = '#facc15';
        const remaining = Math.max(0, Math.ceil(this.game.timeLimit - this.game.roundTimer));
        ctx.fillText(this.game.timeLimit ? `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : 'Unlimited', 640, 42);
        ctx.restore();
    },
    returnToRoom() {
        if (currentGame) currentGame.destroy();
        currentGame = this.game = null;
        matchState = null;
        clearInterval(this.frameTimer);
        Menus.setGame(null);
        document.body.classList.remove('in-match');
        document.getElementById('game-container').style.display = 'none';
        document.getElementById('online-screen').hidden = false;
        this.send({ kind: 'status', text: 'Host is selecting the next fight.', playing: false });
    },
    close() {
        this.leaveRoom();
        this.joined = false;
        clearInterval(this.frameTimer);
        clearInterval(this.inputTimer);
        if (this.channel) { this.channel.onclose = null; this.channel.onmessage = null; this.channel.onopen = null; }
        if (this.peer) { this.peer.onconnectionstatechange = null; this.peer.close(); }
        if (this.stream) this.stream.getTracks().forEach(track => track.stop());
        this.peer = this.channel = this.stream = this.game = null;
        this.role = null;
        this.playing = false;
        this.busy = false;
        this.guestFighter = null;
        this.hostFighter = null;
        this.remoteInput = {};
        const video = document.getElementById('online-video');
        video.srcObject = null;
        video.hidden = true;
        this.showLobby(false);
        document.getElementById('online-start').disabled = true;
        this.refreshRoom();
    }
};
