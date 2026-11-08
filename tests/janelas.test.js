// Iframes de outra origem nao podem rebentar com o script.
//
// Os iframes aparecem em Object.keys(window) como "0", "1"... e vem sempre
// PRIMEIRO, antes de qualquer outra chave. Numa janela de outra origem quase
// tudo o que se le lanca SecurityError — so .window, .self e .postMessage se
// deixam ler. Bastava um iframe de anuncio para o varrimento de globais
// rebentar na primeira chave, em todas as passagens: o erro aparecia na
// consola ("Failed to read a named property 'nodeType' from 'Window'") e a
// subida de qualidade pelas listas nunca chegava a acontecer.

const { bloco, funcao, montar, grupo, ok } = require("./harness");

const CODIGO = bloco("\tconst QL_FLAG", "\tfunction qlScan(") + funcao("qualityListHook");

// Janela de outra origem, com as mesmas regras do browser
function janelaDeOutraOrigem() {
	const recusa = (k) => {
		const e = new Error("Failed to read a named property '" + String(k) +
			"' from 'Window': Blocked a frame from accessing a cross-origin frame.");
		e.name = "SecurityError";
		throw e;
	};
	let eu;
	eu = new Proxy({}, {
		get(_t, k) {
			if (k === "window" || k === "self") { return eu; }
			if (k === "postMessage") { return function () {}; }
			return recusa(k);
		},
		ownKeys() { return []; },
		has() { return false; }
	});
	return eu;
}

function lista() {
	return [
		{ height: 1080, defaultQuality: false, format: "hls", videoUrl: "/1080/master.m3u8?" },
		{ height: 240, defaultQuality: false, format: "hls", videoUrl: "/240/master.m3u8?" },
		{ height: 720, defaultQuality: true, format: "hls", videoUrl: "/720/master.m3u8?" }
	];
}

function palco(W) {
	const ready = [], loads = [];
	montar(CODIGO, {
		settings: { qualityList: true, debug: false },
		debugLog: () => {}, acao: () => {},
		W: W,
		JSON: { parse: JSON.parse }, // o hook troca o parse deste, nao o do Node
		document: {
			addEventListener(t, fn) { if (t === "load") { loads.push(fn); } },
			removeEventListener() {}
		},
		onDomChange: () => {},
		onReady: (fn) => ready.push(fn),
		setTimeout: () => 0
	}, "{ qualityListHook }").qualityListHook();
	return {
		varrer() {
			const fn = ready[0];
			try { fn(); return null; } catch (e) { return e; }
		}
	};
}

grupo("Um iframe de outra origem antes da lista");
{
	const W = { "0": janelaDeOutraOrigem(), flashvars_1: { mediaDefinitions: lista() } };
	ok(Object.keys(W)[0] === "0", "o indice do iframe vem primeiro, como no browser");
	const erro = palco(W).varrer();
	ok(erro === null, "o varrimento nao rebenta" + (erro ? " (" + erro.name + ": " + erro.message.slice(0, 60) + "…)" : ""));
	const marcada = W.flashvars_1.mediaDefinitions.find((d) => d.defaultQuality === true);
	ok(marcada.height === 1080, "e chega a lista: a predefinida passa a 1080p (estava " + marcada.height + "p)");
}

grupo("Varios iframes, todos de outra origem");
{
	const W = { "0": janelaDeOutraOrigem(), "1": janelaDeOutraOrigem(), "2": janelaDeOutraOrigem(),
		flashvars_1: { mediaDefinitions: lista() } };
	ok(palco(W).varrer() === null, "tres iframes de anuncios nao o fazem rebentar");
	ok(W.flashvars_1.mediaDefinitions.find((d) => d.defaultQuality).height === 1080, "e a lista e corrigida na mesma");
}

grupo("Uma janela de outra origem guardada num global do proprio site");
{
	// window.opener, ou um site que guarda iframe.contentWindow numa variavel
	const W = { aJanelaDoPopup: janelaDeOutraOrigem(), flashvars_1: { mediaDefinitions: lista() } };
	ok(palco(W).varrer() === null, "nao rebenta com uma janela fora do indice");
	ok(W.flashvars_1.mediaDefinitions.find((d) => d.defaultQuality).height === 1080, "e a lista e corrigida");
}

grupo("Um global cujo getter rebenta");
{
	const W = { flashvars_1: { mediaDefinitions: lista() } };
	Object.defineProperty(W, "armadilha", { enumerable: true, get() { throw new Error("boom"); } });
	ok(palco(W).varrer() === null, "um getter do site que lanca nao para o varrimento");
}
