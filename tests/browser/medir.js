// Mede a superficie de adulteracao de APIs nativas — exactamente o que um
// componente de terceiros inspeciona para decidir se o ambiente e de confianca.
(function () {
	const nativo = (f) => {
		try { return /\{\s*\[native code\]\s*\}/.test(Function.prototype.toString.call(f)); }
		catch (e) { return false; }
	};
	const alvos = [
		["JSON.parse", JSON.parse],
		["fetch", window.fetch],
		["XMLHttpRequest.prototype.open", XMLHttpRequest.prototype.open],
		["Response.prototype.json", Response.prototype.json],
		["DOMParser.prototype.parseFromString", DOMParser.prototype.parseFromString]
	];
	const medir = () => alvos.map(([nome, f]) => ({ nome, intacto: nativo(f) }))
		.filter((r) => !r.intacto).map((r) => r.nome);
	window.__medir = medir;
	window.__medicao = { frame: (window.top === window) ? "topo" : "iframe", adulterados: medir() };
	try { if (window.top !== window) { parent.postMessage({ maxqDiag: window.__medicao }, "*"); } } catch (e) {}
})();
