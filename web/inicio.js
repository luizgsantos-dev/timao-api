import {
  confronto, consultar, criarCartaz, elemento, lerCategoria, mostrarCategoria,
  mostrarErro, observarCategoria, partesData, prefixos,
} from "./comum.js";

const categorias = {
  masculino: {
    prefixo: prefixos.masculino,
    idolos: "idolos",
    sorteio: "aleatorio",
    titulo: "Ídolo da Fiel",
    botao: "Sortear outro ídolo",
    jogosVazios: "Nenhum jogo do masculino marcado no calendário por enquanto.",
    idoloVazio: "Nenhum ídolo cadastrado por enquanto.",
    erroIdolo: "Não deu para carregar o ídolo.",
  },
  feminino: {
    prefixo: prefixos.feminino,
    idolos: "idolas",
    sorteio: "aleatoria",
    titulo: "Ídola da Fiel",
    botao: "Sortear outra ídola",
    jogosVazios: "Nenhum jogo das Brabas marcado no calendário por enquanto.",
    idoloVazio: "Nenhuma ídola cadastrada por enquanto.",
    erroIdolo: "Não deu para carregar a ídola.",
  },
};

const jogos = document.querySelector("#jogos");
const estadoJogos = document.querySelector("#estado-jogos");
const idolo = document.querySelector("#idolo");
const tituloIdolo = document.querySelector("#titulo-idolo");
const sortear = document.querySelector("#sortear");
let categoria;
let requisicoes;
let idoloAtual;

function feriado(jogo) {
  return elemento("span", "rotulo feriado", jogo.feriado ? `Feriado · ${jogo.feriado}` : "Feriado");
}

function cartaz(jogo) {
  const detalhe = `${jogo.dia_semana} · ${jogo.horario || "Horário a definir"}`;
  const bloco = criarCartaz(jogo, detalhe, jogo.competicao, jogo.local);
  if (jogo.cai_em_feriado) bloco.querySelector(".meta").append(feriado(jogo));
  return bloco;
}

function linhaJogo(jogo) {
  const { dia, mes } = partesData(jogo.data);
  const linha = elemento("li", "linha");
  const data = elemento("time", "dia", dia);
  data.dateTime = jogo.data;
  data.append(
    elemento("span", "rotulo", jogo.dia_semana.slice(0, 3)),
    elemento("span", "rotulo", mes),
  );

  const detalhes = elemento("div");
  detalhes.append(
    elemento("p", "confronto", confronto(jogo)),
    elemento("p", "competicao", jogo.competicao),
    elemento("p", "rotulo mando-celular", jogo.mando),
  );
  if (jogo.cai_em_feriado) detalhes.append(feriado(jogo));
  const hora = jogo.horario
    ? elemento("span", "hora", jogo.horario)
    : elemento("span", "hora hora-a-definir", "A definir");
  linha.append(data, detalhes, elemento("span", "rotulo mando-desktop", jogo.mando), hora);
  return linha;
}

async function carregarJogos(time, signal) {
  jogos.setAttribute("aria-busy", "true");
  estadoJogos.textContent = "Carregando jogos";
  const esqueleto = elemento("div");
  esqueleto.setAttribute("aria-hidden", "true");
  esqueleto.append(elemento("div", "esqueleto"), elemento("div", "esqueleto"));
  jogos.replaceChildren(esqueleto);

  try {
    const resposta = await consultar(`${time.prefixo}/jogos/proximos?limite=5`, signal);
    if (signal.aborted) return;
    const [primeiro, ...restantes] = resposta.jogos;
    if (!primeiro) {
      jogos.replaceChildren(elemento("p", "vazio", time.jogosVazios));
    } else {
      jogos.replaceChildren(cartaz(primeiro));
      if (restantes.length) {
        const lista = elemento("ol");
        lista.append(...restantes.map(linhaJogo));
        jogos.append(lista);
      }
    }
    if (resposta.aviso) jogos.append(elemento("p", "aviso", resposta.aviso));
  } catch (erro) {
    if (signal.aborted) return;
    jogos.replaceChildren();
    mostrarErro(jogos, "Não deu para carregar os jogos.", erro, () => carregarJogos(time, signal));
  } finally {
    if (!signal.aborted) {
      jogos.setAttribute("aria-busy", "false");
      estadoJogos.textContent = "";
    }
  }
}

async function buscarIdolo(time, anterior, signal) {
  const base = `${time.prefixo}/${time.idolos}`;
  const sorteado = await consultar(`${base}/${time.sorteio}`, signal);
  if (sorteado.slug !== anterior?.slug) return sorteado;

  // O sorteio da API pode repetir o atual. Se isso acontecer, sorteia entre os demais.
  const lista = await consultar(base, signal);
  const outros = lista[time.idolos].filter((pessoa) => pessoa.slug !== anterior.slug);
  return outros.length ? outros[Math.floor(Math.random() * outros.length)] : sorteado;
}

function mostrarIdolo(pessoa, transicao) {
  const perfil = elemento("div");
  perfil.append(elemento("p", "apelido", pessoa.apelido || pessoa.nome));
  if (pessoa.apelido) perfil.append(elemento("p", "nome", pessoa.nome));
  if (pessoa.posicao) perfil.append(elemento("p", "rotulo posicao", pessoa.posicao));
  if (pessoa.destaque) perfil.append(elemento("p", "destaque", pessoa.destaque));
  idolo.replaceChildren(perfil);
  if (transicao && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    perfil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
  }
}

async function carregarIdolo(time, signal) {
  const anterior = idoloAtual;
  idolo.querySelector(".erro")?.remove();
  idolo.setAttribute("aria-busy", "true");
  sortear.disabled = true;
  sortear.hidden = false;
  sortear.textContent = "Sorteando…";

  try {
    const pessoa = await buscarIdolo(time, anterior, signal);
    if (signal.aborted) return;
    idoloAtual = pessoa;
    mostrarIdolo(pessoa, Boolean(anterior && anterior.slug !== pessoa.slug));
  } catch (erro) {
    if (signal.aborted) return;
    sortear.hidden = true;
    if (erro.status === 404 && !anterior) {
      idolo.replaceChildren(elemento("p", "vazio", time.idoloVazio));
    } else {
      mostrarErro(idolo, time.erroIdolo, erro, () => carregarIdolo(time, signal));
    }
  } finally {
    if (!signal.aborted) {
      idolo.setAttribute("aria-busy", "false");
      sortear.disabled = false;
      sortear.textContent = time.botao;
    }
  }
}

function selecionarCategoria(novaCategoria) {
  if (categoria === novaCategoria) return;
  requisicoes?.abort();
  requisicoes = new AbortController();
  categoria = novaCategoria;

  mostrarCategoria(categoria);
  const time = categorias[categoria];
  tituloIdolo.textContent = time.titulo;
  idoloAtual = undefined;
  idolo.replaceChildren();
  carregarJogos(time, requisicoes.signal);
  carregarIdolo(time, requisicoes.signal);
}

observarCategoria(selecionarCategoria);
sortear.addEventListener("click", () => carregarIdolo(categorias[categoria], requisicoes.signal));
selecionarCategoria(lerCategoria());
addEventListener("pageshow", (evento) => {
  if (evento.persisted) selecionarCategoria(lerCategoria());
});
