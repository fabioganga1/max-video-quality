// O menu do Tampermonkey so pode ser registado no frame de topo.
//
// O script corre em todos os frames. Se cada iframe registasse o menu, uma
// pagina com cinco iframes de anuncios mostrava seis vezes "Desativar neste
// site" — e a entrada vinda de um iframe desativava o dominio DESSE iframe
// (um servidor de anuncios), nao o site que o utilizador esta a ver.

const { funcao, montar, grupo, ok } = require("./harness");

function menu(emTopo) {
	const registados = [];
	const W = {};
	W.top = emTopo ? W : {};
	montar(funcao("registarMenu"), {
		W: W,
		GM_registerMenuCommand: (nome) => { registados.push(nome); },
		GM_setValue: () => {},
		settings: { debug: false },
		location: { reload() {}, hostname: "exemplo.com" },
		estaDesativado: () => false,
		desativarSite: () => true,
		reativarSite: () => true
	}, "{ registarMenu }").registarMenu();
	return registados;
}

// E tem de ser UM comando so. O Tampermonkey 5.5.1, quando refaz o menu do
// botao direito do zero, cria a entrada do script uma vez por cada comando:
// com dois comandos, a segunda falha com "Cannot create item with duplicate
// id <uuid do script>" e o erro fica em chrome://extensions. Com um, nunca.

grupo("Menu do gestor");
{
	const topo = menu(true);
	ok(topo.length === 1, "no frame de topo regista um unico comando (" + topo.length + ")");
	ok(topo[0] === "⛔ Desativar neste site", "e esse comando e o de desativar o site");
	ok(menu(false).length === 0, "dentro de um iframe nao regista nada");
}

grupo("Janela de topo de outra origem");
{
	// dentro de um iframe de anuncio, W.top e uma janela de outra origem;
	// comparar com ela e permitido, mas por via das duvidas nada pode rebentar
	const registados = [];
	const W = {};
	Object.defineProperty(W, "top", { get() { throw new Error("SecurityError"); } });
	let rebentou = false;
	try {
		montar(funcao("registarMenu"), {
			W: W, GM_registerMenuCommand: (n) => registados.push(n), GM_setValue: () => {},
			settings: { debug: false }, location: { reload() {} },
			estaDesativado: () => false, desativarSite: () => true, reativarSite: () => true
		}, "{ registarMenu }").registarMenu();
	} catch (e) { rebentou = true; }
	ok(!rebentou, "nao rebenta se nem sequer der para perguntar quem e o topo");
	ok(registados.length === 0, "e na duvida nao regista nada");
}
