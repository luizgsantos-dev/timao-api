import {
  confronto, consultar, criarCartaz, elemento, lerCategoria, mostrarCategoria,
  mostrarErro, observarCategoria, partesData, prefixos,
} from "./comum.js";

const formulario = document.querySelector("#filtros-partidas");
const seletorTemporada = formulario.elements.temporada;
const filtros = ["temporada", "competicao", "adversario", "mando", "resultado"];
const blocoFiltros = document.querySelector(".filtros-partidas");
const tituloFiltros = document.querySelector("#titulo-filtros");
const erroTemporadas = document.querySelector("#erro-temporadas");
const blocoCartaz = document.querySelector("#ultima-partida");
const dados = document.querySelector("#dados-partidas");
const estadoPartidas = document.querySelector("#estado-partidas");
const formatoNumero = new Intl.NumberFormat("pt-BR");
const dataBrasilia = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});
const limitePadrao = 50;
const limiteMaximo = 200;
const semPartidas = "Nenhuma partida com esses filtros.";
const temporadasPorCategoria = new Map();
const resultados = { vitoria: ["V", "Vitória"], empate: ["E", "Empate"], derrota: ["D", "Derrota"] };
const telaEstreita = matchMedia("(max-width: 720px)");
let estado;
let requisicao;
let esperaFiltro;

function inteiro(valor, padrao, maximo) {
  if (!/^\d+$/.test(valor ?? "")) return padrao;
  const numero = Number(valor);
  return numero >= 1 && numero <= maximo ? numero : padrao;
}

function lerURL() {
  const query = new URLSearchParams(location.search);
  const categoria = query.get("categoria");
  const valores = Object.fromEntries(filtros.map((nome) => [nome, query.get(nome)?.trim() ?? ""]));
  valores.temporada = String(inteiro(valores.temporada, "", Number.MAX_SAFE_INTEGER));
  for (const nome of ["mando", "resultado"]) {
    if (!Array.from(formulario.elements[nome].options).some((opcao) => opcao.value === valores[nome])) {
      valores[nome] = "";
    }
  }
  return {
    categoria: Object.hasOwn(prefixos, categoria) ? categoria : lerCategoria(),
    valores,
    pagina: inteiro(query.get("pagina"), 1, Math.floor(Number.MAX_SAFE_INTEGER / limiteMaximo)),
    limite: inteiro(query.get("limite"), limitePadrao, limiteMaximo),
  };
}

function parametros({ valores, pagina, limite }) {
  const query = new URLSearchParams(Object.entries(valores).filter(([, valor]) => valor));
  if (pagina > 1) query.set("pagina", pagina);
  if (limite !== limitePadrao) query.set("limite", limite);
  return query;
}

function endereco(opcoes) {
  const query = parametros(opcoes);
  query.set("categoria", opcoes.categoria);
  return `${location.pathname}?${query}`;
}

function navegar(opcoes, substituir = false, campoEmEdicao = null) {
  const url = endereco(opcoes);
  if (url !== location.pathname + location.search) {
    if (substituir) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
  }
  estado = opcoes;
  mostrarCategoria(estado.categoria);
  preencherFiltros(campoEmEdicao);
  carregarPartidas();
}

function preencherTemporadas(categoria, selecionada) {
  const temporadas = temporadasPorCategoria.get(categoria) ?? [];
  const anos = temporadas.map(({ temporada }) => String(temporada)).sort((a, b) => Number(b) - Number(a));
  if (selecionada && !anos.includes(selecionada)) anos.unshift(selecionada);
  seletorTemporada.replaceChildren(new Option("Todas", ""), ...anos.map((ano) => new Option(ano, ano)));
  seletorTemporada.value = selecionada;
}

function preencherFiltros(campoEmEdicao) {
  preencherTemporadas(estado.categoria, estado.valores.temporada);
  for (const nome of filtros) {
    const campo = formulario.elements[nome];
    if (campo !== campoEmEdicao) campo.value = estado.valores[nome];
  }
  const quantidade = Object.values(estado.valores).filter(Boolean).length;
  tituloFiltros.textContent = quantidade ? `Filtros (${quantidade})` : "Filtros";
}

function valoresDoFormulario() {
  return Object.fromEntries(filtros.map((nome) => [nome, formulario.elements[nome].value.trim()]));
}

function aplicarFiltros(campoEmEdicao = null) {
  clearTimeout(esperaFiltro);
  const valores = valoresDoFormulario();
  if (filtros.some((nome) => valores[nome] !== estado.valores[nome])) {
    navegar({ ...estado, valores, pagina: 1 }, false, campoEmEdicao);
  }
}

function limparFiltros() {
  clearTimeout(esperaFiltro);
  const valores = Object.fromEntries(filtros.map((nome) => [nome, ""]));
  navegar({ ...estado, valores, pagina: 1, limite: limitePadrao });
}

function placar(partida) {
  if (!partida.placar) return "";
  const { corinthians, adversario } = partida.placar;
  return partida.mando === "fora" ? `${adversario} × ${corinthians}` : `${corinthians} × ${adversario}`;
}

function resumoPartidas(resumo) {
  const faixa = elemento("dl", "resumo-partidas");
  faixa.setAttribute("aria-label", "Resumo do filtro");
  const formatar = (numero) => formatoNumero.format(numero);
  const numeros = [
    ["Vitórias", formatar(resumo.vitorias)],
    ["Empates", formatar(resumo.empates)],
    ["Derrotas", formatar(resumo.derrotas)],
  ];
  for (const [rotulo, valor] of numeros) {
    const item = elemento("div");
    item.append(elemento("dt", "rotulo", rotulo), elemento("dd", "", valor));
    faixa.append(item);
  }
  const gols = elemento("div", "gols-resumo");
  const placarTotal = elemento("dd");
  placarTotal.append(`${formatar(resumo.gols_pro)}–`, elemento("wbr"), formatar(resumo.gols_contra));
  gols.append(elemento("dt", "rotulo", "Gols pró–contra"), placarTotal);
  faixa.append(gols);
  return faixa;
}

function celula(classe, texto) {
  const td = elemento("td", classe, texto);
  td.setAttribute("role", "cell");
  return td;
}

function semValor(rotulo) {
  const texto = elemento("span", "", "—");
  texto.setAttribute("aria-hidden", "true");
  return [texto, elemento("span", "so-leitor", rotulo)];
}

function linhaPartida(partida) {
  const linha = elemento("tr");
  linha.setAttribute("role", "row");
  const { dia, mes, ano } = partesData(partida.data);
  const data = elemento("time", "", `${dia} ${mes} ${ano}`);
  data.dateTime = partida.data;
  const diaPartida = celula("data-partida");
  diaPartida.append(data);

  const competicao = celula("competicao-partida", partida.competicao || "—");
  if (partida.fase) competicao.append(elemento("span", "fase", partida.fase));
  const gols = celula("col-placar placar", placar(partida));
  if (!partida.placar) gols.append(...semValor("Sem placar"));

  const resultado = celula("col-resultado");
  const tipo = resultados[partida.resultado];
  if (tipo) {
    const letra = elemento("span", `resultado resultado-${partida.resultado}`, tipo[0]);
    letra.setAttribute("aria-hidden", "true");
    resultado.append(letra, elemento("span", "so-leitor", tipo[1]));
  } else {
    resultado.append(...semValor("Sem resultado"));
  }
  linha.append(diaPartida, competicao, celula("confronto-partida", confronto(partida)), gols, resultado);
  return linha;
}

function tabelaPartidas(partidas) {
  const tabela = elemento("table", "tabela-partidas");
  tabela.setAttribute("role", "table");
  const cabecalho = tabela.createTHead();
  cabecalho.setAttribute("role", "rowgroup");
  const rotulos = cabecalho.insertRow();
  rotulos.setAttribute("role", "row");
  for (const [rotulo, classe] of [
    ["Data", ""], ["Competição", ""], ["Confronto", ""], ["Placar", "col-placar"], ["Resultado", "col-resultado"],
  ]) {
    const coluna = elemento("th", classe, rotulo);
    coluna.scope = "col";
    coluna.setAttribute("role", "columnheader");
    rotulos.append(coluna);
  }
  const corpo = tabela.createTBody();
  corpo.setAttribute("role", "rowgroup");
  corpo.append(...partidas.map(linhaPartida));
  return tabela;
}

function controlePagina(rotulo, destino, habilitado) {
  if (!habilitado) {
    const botao = elemento("button", "botao", rotulo);
    botao.type = "button";
    botao.disabled = true;
    return botao;
  }

  const link = elemento("a", "botao", rotulo);
  link.href = endereco({ ...estado, pagina: destino });
  link.addEventListener("click", (evento) => {
    if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    clearTimeout(esperaFiltro);
    const valores = valoresDoFormulario();
    const pagina = filtros.some((nome) => valores[nome] !== estado.valores[nome]) ? 1 : destino;
    navegar({ ...estado, valores, pagina });
  });
  return link;
}

function paginacao({ pagina, limite, total, partidas }) {
  const inicio = (pagina - 1) * limite + 1;
  const fim = inicio + partidas.length - 1;
  const formatar = (numero) => formatoNumero.format(numero);
  const faixa = `${formatar(inicio)}–${formatar(fim)} de ${formatar(total)}`;
  const nav = elemento("nav", "paginacao");
  nav.setAttribute("aria-label", "Paginação das partidas");
  nav.append(
    controlePagina("Anteriores", pagina - 1, pagina > 1),
    elemento("p", "faixa-pagina", faixa),
    controlePagina("Próximas", pagina + 1, fim < total),
  );
  return nav;
}

function creditos(partidas) {
  const fontes = new Map();
  for (const { fonte } of partidas) {
    if (fonte?.nome) fontes.set(fonte.url || fonte.nome, fonte);
  }
  if (fontes.size === 0) return;

  const lista = elemento("ul");
  for (const fonte of fontes.values()) {
    const item = elemento("li");
    if (/^https?:\/\//i.test(fonte.url)) {
      const link = elemento("a", "", fonte.nome);
      link.href = fonte.url;
      item.append(link);
    } else {
      item.append(fonte.nome);
    }
    if (fonte.licenca) item.append(` (${fonte.licenca})`);
    lista.append(item);
  }
  const detalhes = elemento("details", "fontes-partidas");
  detalhes.append(elemento("summary", "", "Fontes desta página"), lista);
  dados.append(detalhes);
}

function exibirPartidas(resposta, ultima) {
  const { partidas, resumo, total } = resposta;
  dados.replaceChildren(resumoPartidas(resumo));
  if (!total) {
    const limpar = elemento("button", "botao-texto", "Limpar filtros");
    limpar.type = "button";
    limpar.addEventListener("click", () => {
      document.querySelector("#limpar-filtros").focus();
      limparFiltros();
    });
    dados.append(elemento("p", "vazio", semPartidas), limpar);
    return;
  }
  if (ultima) {
    const { ano } = partesData(ultima.data);
    const competicao = [ultima.competicao, ultima.fase].filter(Boolean).join(" · ");
    blocoCartaz.replaceChildren(criarCartaz(ultima, ano, competicao, ultima.estadio || ultima.cidade, placar(ultima)));
  }
  dados.append(tabelaPartidas(partidas), paginacao(resposta));
  creditos(ultima ? [ultima, ...partidas] : partidas);
}

async function carregarTemporadas(categoria, signal) {
  if (temporadasPorCategoria.has(categoria)) return;
  try {
    const { temporadas } = await consultar(`${prefixos[categoria]}/temporadas`, signal);
    if (signal.aborted) return;
    temporadasPorCategoria.set(categoria, temporadas);
    preencherTemporadas(categoria, seletorTemporada.value);
  } catch (erro) {
    return erro;
  }
}

async function ultimaDisputada(caminho, consulta, signal) {
  const query = parametros({ ...consulta, pagina: 1, limite: 1 });
  query.set("ate", dataBrasilia.format(new Date()));
  const primeira = await consultar(caminho + query, signal);
  if (!primeira.total || primeira.partidas[0]?.placar) return primeira.partidas[0];

  // Um jogo de hoje ou um registro histórico pode ainda estar sem placar.
  // Mantém os mesmos filtros e avança até encontrar o primeiro com placar.
  query.set("limite", limitePadrao);
  for (let pagina = 1; (pagina - 1) * limitePadrao < primeira.total; pagina++) {
    query.set("pagina", pagina);
    const { partidas } = await consultar(caminho + query, signal);
    const disputada = partidas.find((partida) => partida.placar);
    if (disputada || partidas.length < limitePadrao) return disputada;
  }
}

async function carregarPartidas() {
  requisicao?.abort();
  requisicao = new AbortController();
  const { signal } = requisicao;
  const consulta = estado;
  const caminho = `${prefixos[consulta.categoria]}/partidas?`;
  blocoCartaz.replaceChildren();
  erroTemporadas.replaceChildren();
  dados.setAttribute("aria-busy", "true");
  estadoPartidas.textContent = "Carregando partidas";
  const esqueleto = elemento("div");
  esqueleto.setAttribute("aria-hidden", "true");
  esqueleto.append(elemento("div", "esqueleto"), elemento("div", "esqueleto"));
  dados.replaceChildren(esqueleto);
  const temporadas = carregarTemporadas(consulta.categoria, signal);

  try {
    const [resposta, ultima] = await Promise.all([
      consultar(caminho + parametros(consulta), signal),
      ultimaDisputada(caminho, consulta, signal),
    ]);
    if (signal.aborted) return;
    const ultimaPagina = Math.max(1, Math.ceil(resposta.total / resposta.limite));
    if (consulta.pagina > ultimaPagina) {
      navegar({ ...consulta, pagina: ultimaPagina }, true);
      return;
    }
    exibirPartidas(resposta, ultima);
    const faixa = dados.querySelector(".faixa-pagina");
    estadoPartidas.textContent = faixa ? `Partidas: ${faixa.textContent}.` : semPartidas;
    temporadas.then((erro) => {
      if (erro && !signal.aborted) {
        mostrarErro(erroTemporadas, "Não deu para carregar as temporadas.", erro, carregarPartidas);
      }
    });
  } catch (erro) {
    if (signal.aborted) return;
    dados.replaceChildren();
    mostrarErro(dados, "Não deu para carregar as partidas.", erro, carregarPartidas);
    estadoPartidas.textContent = dados.querySelector(".erro p").textContent;
  } finally {
    if (!signal.aborted) {
      dados.setAttribute("aria-busy", "false");
    }
  }
}

function ajustarFiltros() {
  blocoFiltros.open = !telaEstreita.matches;
}

formulario.addEventListener("submit", (evento) => {
  evento.preventDefault();
  aplicarFiltros();
});
formulario.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" && evento.target.type === "search" && !evento.isComposing) {
    evento.preventDefault();
    aplicarFiltros();
  }
});
formulario.addEventListener("change", () => aplicarFiltros());
formulario.addEventListener("input", (evento) => {
  if (evento.target.type !== "search" || evento.isComposing) return;
  clearTimeout(esperaFiltro);
  esperaFiltro = setTimeout(() => aplicarFiltros(evento.target), 300);
});
document.querySelector("#limpar-filtros").addEventListener("click", limparFiltros);
observarCategoria((categoria) => {
  clearTimeout(esperaFiltro);
  navegar({ ...estado, categoria, valores: valoresDoFormulario(), pagina: 1 });
});
addEventListener("popstate", () => {
  clearTimeout(esperaFiltro);
  navegar(lerURL(), true);
});
addEventListener("pageshow", (evento) => {
  if (evento.persisted) mostrarCategoria(estado.categoria);
});
telaEstreita.addEventListener("change", ajustarFiltros);
ajustarFiltros();
navegar(lerURL(), true);
