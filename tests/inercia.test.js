// Numa pagina sem video, o script nao pode tocar em NADA.
//
// Substituir JSON.parse, fetch, XMLHttpRequest.prototype.open,
// Response.prototype.json ou DOMParser.prototype.parseFromString e visivel a
// olho nu para qualquer pagina: basta Function.prototype.toString. Ha
// componentes de terceiros que inspecionam o ambiente onde correm e, achando-o
// alterado, deixam simplesmente de funcionar. Como o script corre em TODOS os
// frames, isso acontecia dentro deles — onde nunca houve video nenhum para
// melhorar. Custo todo, proveito nenhum.
//
// Estes hooks passam a esperar por um sinal de que ha mesmo video no
// documento. Sem sinal, nenhuma API nativa e tocada.

const { SRC, bloco, montar, grupo, ok } = require("./harness");

const CODIGO = bloco("\tconst PLAYER_SRC", "\tfunction aoHaverVideo(");

class HTMLMediaElementFake {}

// ambiente com os ganchos que o sinal usa, todos disparaveis a mao
function palco(opcoes) {
	const o = opcoes || {};
	const subsDom = [], subsReady = [], listeners = [];
	return {
		correu: [],
		janela: {
			addEventListener(t, fn, cap) { listeners.push({ t, fn, cap }); }
		},
		doc: {
			querySelector: () => (o.temVideo ? { tagName: "VIDEO" } : null),
			querySelectorAll: () => (o.scripts || [])
		},
		onDomChange: (fn) => subsDom.push(fn),
		onReady: (fn) => subsReady.push(fn),
		// disparos
		_ready() { subsReady.splice(0).forEach((f) => f()); },
		_inserir(nos) { subsDom.forEach((f) => f([{ addedNodes: nos }])); },
		_loadstart(alvo) {
			listeners.filter((l) => l.t === "loadstart").forEach((l) => l.fn({ target: alvo }));
		}
	};
}

function montarSinal(p) {
	return montar(CODIGO, {
		window: p.janela,
		document: p.doc,
		onDomChange: p.onDomChange,
		onReady: p.onReady,
		HTMLMediaElement: HTMLMediaElementFake
	}, "{ aoHaverVideo, sinalDeVideo, pareceScriptDePlayer }");
}

// no de mentira no formato que o observador ve
function no(tag, attrs) {
	const a = attrs || {};
	return {
		nodeType: 1,
		tagName: tag.toUpperCase(),
		getAttribute: (k) => (k in a ? a[k] : null),
		matches: (sel) => /video|audio|jwplayer/i.test(sel) && /^(VIDEO|AUDIO)$/.test(tag.toUpperCase()),
		querySelector: () => null
	};
}

grupo("Sem sinal nenhum, nada e instalado");
{
	const p = palco();
	const api = montarSinal(p);
	let instalou = false;
	api.aoHaverVideo(() => { instalou = true; });
	p._ready();
	p._inserir([no("div"), no("span"), no("script", { src: "https://cdn/analytics.min.js" })]);
	ok(instalou === false, "pagina sem video: os hooks nao chegam a ser instalados");
}

grupo("Sinais que tem de acordar os hooks");
{
	const casos = [
		["<video> ja presente ao carregar", (p, api) => p._ready(), { temVideo: true }],
		["<video> inserido depois", (p) => p._inserir([no("video")])],
		["<audio> inserido depois", (p) => p._inserir([no("audio")])],
		["loadstart num elemento de media", (p) => p._loadstart(new HTMLMediaElementFake())],
		["<script> do hls.js inserido", (p) => p._inserir([no("script", { src: "https://x/lib/hls/hls-v1.5.14.min.js?c=1" })])],
		["<script> de um leitor proprio", (p) => p._inserir([no("script", { src: "https://cdn/es6player/desktop-player.min.js" })])],
		["<script> de leitor ja no HTML", (p, api) => p._ready(), { scripts: [no("script", { src: "https://vjs.zencdn.net/8/video.min.js" })] }]
	];
	for (const [nome, disparar, opcoes] of casos) {
		const p = palco(opcoes);
		const api = montarSinal(p);
		let instalou = false;
		api.aoHaverVideo(() => { instalou = true; });
		disparar(p, api);
		ok(instalou === true, nome);
	}
}

grupo("Coisas que NAO podem ser confundidas com video");
{
	const inocentes = [
		["widget de verificacao", "https://challenges.cloudflare.com/turnstile/v0/api.js"],
		["plataforma de desafio", "https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/x.js"],
		["recaptcha", "https://www.google.com/recaptcha/api.js"],
		["formularios", "https://js.hsforms.net/forms/embed/7697697.js"],
		["jquery", "https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js"],
		["react", "https://unpkg.com/react@18/umd/react.production.min.js"],
		["analitica", "https://cdn.segment.com/analytics.js/v1/abc/analytics.min.js"],
		["hotjar", "https://static.hotjar.com/c/hotjar-123.js"]
	];
	for (const [nome, src] of inocentes) {
		const p = palco();
		const api = montarSinal(p);
		let instalou = false;
		api.aoHaverVideo(() => { instalou = true; });
		p._inserir([no("script", { src: src })]);
		p._ready();
		ok(instalou === false, nome);
	}
}

grupo("O sinal so dispara uma vez");
{
	const p = palco();
	const api = montarSinal(p);
	let vezes = 0;
	api.aoHaverVideo(() => { vezes++; });
	p._inserir([no("video")]);
	p._inserir([no("video")]);
	p._loadstart(new HTMLMediaElementFake());
	ok(vezes === 1, "varios sinais seguidos instalam os hooks uma unica vez");

	let tardio = 0;
	api.aoHaverVideo(() => { tardio++; });
	ok(tardio === 1, "quem subscreve depois do sinal corre de imediato");
}

grupo("O ficheiro publicado adia mesmo os hooks que mexem em APIs nativas");
{
	// a verificacao que mais importa: nenhum destes pode ser chamado a cabeca
	for (const h of ["mpdRewriteHook", "m3u8RewriteHook", "qualityListHook", "vimeoManifestHook"]) {
		const reDireta = new RegExp("^\\t" + h + "\\(\\);", "m");
		ok(!reDireta.test(SRC), h + "() nao e chamado directamente no arranque");
		ok(SRC.indexOf(h) !== -1, h + " continua a existir");
	}
	ok(/aoHaverVideo\(/.test(SRC), "o arranque passa pelo sinal de video");
}
