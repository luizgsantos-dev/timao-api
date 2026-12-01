"use strict";

const categorias = {
  masculino: {
    prefixo: "/v1",
    idolos: "idolos",
    sorteio: "aleatorio",
    titulo: "Ídolo da Fiel",
    botao: "Sortear outro ídolo",
    jogosVazios: "Nenhum jogo do masculino marcado no calendário por enquanto.",
    idoloVazio: "Nenhum ídolo cadastrado por enquanto.",
    erroIdolo: "Não deu para carregar o ídolo.",
  },
  feminino: {
    prefixo: "/v1/feminino",
    idolos: "idolas",
    sorteio: "aleatoria",
    titulo: "Ídola da Fiel",
    botao: "Sortear outra ídola",
    jogosVazios: "Nenhum jogo das Brabas marcado no calendário por enquanto.",
    idoloVazio: "Nenhuma ídola cadastrada por enquanto.",
    erroIdolo: "Não deu para carregar a ídola.",
  },
};

const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const jogos = document.querySelector("#jogos");
const estadoJogos = document.querySelector("#estado-jogos");
const idolo = document.querySelector("#idolo");
const tituloIdolo = document.querySelector("#titulo-idolo");
const sortear = document.querySelector("#sortear");
const botoesCategoria = document.querySelectorAll("[data-categoria]");
let categoria;
let requisicoes;
let idoloAtual;

function lerCategoria() {
  try {
    return localStorage.getItem("timao-categoria") === "feminino" ? "feminino" : "masculino";
  } catch {
    return "masculino";
  }
}

function elemento(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

class ErroAPI extends Error {
  constructor(status) {
    super(`A API respondeu ${status}.`);
    this.status = status;
  }
}

async function consultar(caminho, signal) {
  const resposta = await fetch(caminho, { signal, cache: "no-store" });
  if (!resposta.ok) throw new ErroAPI(resposta.status);
  return resposta.json();
}

function mostrarErro(bloco, titulo, erro, tentar) {
  let detalhe = erro.message;
  if (erro.status === 503) {
    detalhe = "A API respondeu 503: o banco ainda não está disponível.";
  } else if (erro instanceof TypeError) {
    detalhe = "Sem conexão com a API.";
  } else if (!(erro instanceof ErroAPI)) {
    detalhe = "A API enviou uma resposta inválida.";
  }

  const caixa = elemento("div", "erro");
  const mensagem = elemento("p");
  mensagem.append(elemento("strong", "", titulo), " ", detalhe);
  const botao = elemento("button", "botao", "Tentar de novo");
  botao.type = "button";
  botao.addEventListener("click", tentar);
  caixa.append(mensagem, botao);
  bloco.append(caixa);
}

function dataDoJogo(jogo) {
  const [, mes, dia] = jogo.data.split("-");
  return { dia, mes: meses[Number(mes) - 1] };
}

function confronto(jogo) {
  return jogo.mando === "casa"
    ? `Corinthians × ${jogo.adversario}`
    : `${jogo.adversario} × Corinthians`;
}

function feriado(jogo) {
  return elemento("span", "rotulo feriado", jogo.feriado ? `Feriado · ${jogo.feriado}` : "Feriado");
}

function cartaz(jogo) {
  const { dia, mes } = dataDoJogo(jogo);
  const bloco = elemento("div", "cartaz");
  const quando = elemento("div", "quando");
  const data = elemento("time", "", `${dia} ${mes}`);
  data.dateTime = jogo.data;
  quando.append(data, elemento("p", "", `${jogo.dia_semana} · ${jogo.horario || "Horário a definir"}`));

  const meta = elemento("div", "meta");
  const mando = jogo.mando === "casa" ? "Casa" : "Fora";
  meta.append(
    elemento("span", "", jogo.competicao),
    elemento("span", "", jogo.local ? `${mando} · ${jogo.local}` : mando),
  );
  if (jogo.cai_em_feriado) meta.append(feriado(jogo));
  bloco.append(quando, elemento("p", "confronto", confronto(jogo)), meta);
  return bloco;
}

function linhaJogo(jogo) {
  const { dia, mes } = dataDoJogo(jogo);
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

  try {
    localStorage.setItem("timao-categoria", categoria);
  } catch {
    // A troca continua funcionando quando o navegador bloqueia o armazenamento.
  }

  for (const botao of botoesCategoria) {
    botao.setAttribute("aria-pressed", botao.dataset.categoria === categoria);
  }
  const time = categorias[categoria];
  tituloIdolo.textContent = time.titulo;
  idoloAtual = undefined;
  idolo.replaceChildren();
  carregarJogos(time, requisicoes.signal);
  carregarIdolo(time, requisicoes.signal);
}

for (const botao of botoesCategoria) {
  botao.addEventListener("click", () => selecionarCategoria(botao.dataset.categoria));
}
sortear.addEventListener("click", () => carregarIdolo(categorias[categoria], requisicoes.signal));
selecionarCategoria(lerCategoria());
