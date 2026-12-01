import {
  consultar, elemento, lerCategoria, mostrarCategoria, mostrarErro, observarCategoria, prefixos,
} from "./comum.js";

const escopos = {
  "": "Todos",
  mundial: "Mundial",
  continental: "Continental",
  nacional: "Nacional",
  interestadual: "Interestadual",
  estadual: "Estadual",
  internacional: "Internacional",
  amistoso: "Amistoso",
  outros: "Outros",
};
const tipos = { oficial: "Oficiais", outros: "Outros" };
const numero = new Intl.NumberFormat("pt-BR");
const url = new URL(location.href);
const categoriaURL = url.searchParams.get("categoria");
const escopoURL = url.searchParams.get("escopo");
const estado = {
  categoria: Object.hasOwn(prefixos, categoriaURL) ? categoriaURL : lerCategoria(),
  tipo: url.searchParams.get("tipo") === "outros" ? "outros" : "oficial",
  escopo: Object.hasOwn(escopos, escopoURL) ? escopoURL : "",
  slug: url.searchParams.get("slug") || "",
};

const hero = document.querySelector("#cartaz-titulos");
const dados = document.querySelector("#dados-titulos");
const anuncio = document.querySelector("#estado-titulos");
const voltar = document.querySelector("#voltar-titulos");

function endereco(alteracoes) {
  const { categoria, tipo, escopo, slug } = { ...estado, ...alteracoes };
  const query = new URLSearchParams({ categoria });
  if (tipo !== "oficial") query.set("tipo", tipo);
  if (escopo) query.set("escopo", escopo);
  if (slug) query.set("slug", slug);
  return `/app/titulos/?${query}`;
}

function link(rotulo, destino, classe = "") {
  const ancora = elemento("a", classe, rotulo);
  ancora.href = destino;
  return ancora;
}

function linkExterno(rotulo, destino) {
  return /^https?:\/\//i.test(destino) ? link(rotulo, destino) : null;
}

function montarAbas(bloco, campo, opcoes) {
  for (const [valor, rotulo] of Object.entries(opcoes)) {
    const aba = link(rotulo, endereco({ [campo]: valor }));
    if (estado[campo] === valor) aba.setAttribute("aria-current", "true");
    bloco.append(aba);
  }
  bloco.hidden = false;
}

function cartaz(total, oficial, competicao, escopo) {
  const bloco = elemento("div", "cartaz cartaz-titulos");
  const destaque = elemento("p", "total-titulos");
  const singular = total === 1;
  const rotulo = oficial
    ? (singular ? "Título oficial" : "Títulos oficiais")
    : (singular ? "Outro título" : "Outros títulos");
  destaque.append(elemento("span", "numero-titulos", numero.format(total)), " ", elemento("span", "", rotulo));
  bloco.append(destaque);
  if (competicao) {
    bloco.append(elemento("p", "confronto", competicao), elemento("p", "meta", escopos[escopo] || escopo));
  }
  hero.replaceChildren(bloco);
}

function competicao(titulo) {
  const item = elemento("li");
  const entrada = link("", endereco({ slug: titulo.slug }), "linha-titulo");
  entrada.append(
    elemento("span", "quantidade-titulos", numero.format(titulo.quantidade)),
    elemento("span", "nome-competicao", titulo.competicao),
    elemento("span", "anos-titulos", titulo.anos.join(" · ")),
  );
  item.append(entrada);
  return item;
}

function mostrarLista({ total, titulos }) {
  if (!titulos.length) {
    dados.append(elemento("p", "vazio", "Nenhum título com esses filtros."));
    if (estado.escopo) dados.append(link("Ver todos os escopos", endereco({ escopo: "" }), "botao-texto"));
    anuncio.textContent = "Nenhum título com esses filtros.";
    return;
  }
  cartaz(total, estado.tipo === "oficial");

  const grupos = new Map();
  for (const titulo of titulos) {
    if (!grupos.has(titulo.escopo)) grupos.set(titulo.escopo, []);
    grupos.get(titulo.escopo).push(titulo);
  }
  for (const [escopo, lista] of grupos) {
    const secao = elemento("section", "grupo-titulos");
    const itens = elemento("ol");
    itens.setAttribute("role", "list");
    itens.append(...lista.map(competicao));
    secao.append(elemento("h2", "", escopos[escopo] || escopo), itens);
    dados.append(secao);
  }
  anuncio.textContent = total === 1 ? "1 título encontrado." : `${numero.format(total)} títulos encontrados.`;
}

function edicao({ ano, wikipedia_en: wikipedia, nota }) {
  const linha = elemento("li", "linha-edicao");
  linha.append(elemento("span", "quantidade-titulos", ano));
  const artigo = linkExterno("Artigo", wikipedia);
  if (artigo) {
    artigo.setAttribute("aria-label", `Artigo da edição de ${ano} (em inglês)`);
    linha.append(artigo);
  }
  if (nota) {
    const texto = elemento("p", "nota-titulo");
    texto.append(elemento("strong", "", "Nota da fonte (em inglês)"), " ", nota);
    linha.append(texto);
  }
  return linha;
}

function mostrarDetalhe(titulo) {
  cartaz(titulo.quantidade, titulo.oficial, titulo.competicao, titulo.escopo);
  const lista = elemento("ol");
  lista.setAttribute("role", "list");
  lista.append(...(titulo.edicoes ?? []).map(edicao));
  dados.append(elemento("h2", "", "Edições"), lista);

  const fonte = titulo.fonte;
  if (fonte?.nome) {
    const credito = elemento("p", "credito-titulo", "Fonte: ");
    credito.append(linkExterno(fonte.nome, fonte.url) ?? fonte.nome);
    if (fonte.licenca) credito.append(` (${fonte.licenca})`);
    dados.append(credito);
  }
  anuncio.textContent = titulo.competicao;
}

async function carregarTitulos() {
  dados.setAttribute("aria-busy", "true");
  anuncio.textContent = "Carregando títulos";
  const esqueleto = elemento("div");
  esqueleto.setAttribute("aria-hidden", "true");
  esqueleto.append(elemento("div", "esqueleto"), elemento("div", "esqueleto"));
  dados.replaceChildren(esqueleto);

  const base = `${prefixos[estado.categoria]}/titulos`;
  try {
    const query = new URLSearchParams({ tipo: estado.tipo });
    if (estado.escopo) query.set("escopo", estado.escopo);
    // Segmentos de ponto são normalizados pelo navegador antes do envio.
    const slug = estado.slug === "." || estado.slug === ".." ? "%20" : encodeURIComponent(estado.slug);
    const resposta = await consultar(estado.slug ? `${base}/${slug}` : `${base}?${query}`);
    dados.replaceChildren();
    if (estado.slug) mostrarDetalhe(resposta);
    else mostrarLista(resposta);
  } catch (erro) {
    dados.replaceChildren();
    if (estado.slug && erro.status === 404) {
      const mensagem = "Esta competição não está no acervo desta categoria.";
      dados.append(elemento("p", "vazio", mensagem));
      anuncio.textContent = mensagem;
    } else {
      mostrarErro(dados, "Não deu para carregar os títulos.", erro, carregarTitulos);
      anuncio.textContent = dados.querySelector(".erro p").textContent;
    }
  } finally {
    dados.setAttribute("aria-busy", "false");
  }
}

history.replaceState(null, "", endereco({}));
mostrarCategoria(estado.categoria);
observarCategoria((categoria) => {
  mostrarCategoria(categoria);
  location.assign(endereco({ categoria, slug: "" }));
});
addEventListener("pageshow", (evento) => {
  if (evento.persisted) mostrarCategoria(estado.categoria);
});
if (estado.slug) {
  voltar.append(link("Voltar aos títulos", endereco({ slug: "" }), "botao-texto"));
  voltar.hidden = false;
} else {
  montarAbas(document.querySelector("#tipos-titulos"), "tipo", tipos);
  montarAbas(document.querySelector("#escopos-titulos"), "escopo", escopos);
}
carregarTitulos();
