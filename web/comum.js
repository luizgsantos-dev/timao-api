export const prefixos = { masculino: "/v1", feminino: "/v1/feminino" };

const botoesCategoria = document.querySelectorAll("[data-categoria]");
const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mandos = { casa: "Casa", fora: "Fora", neutro: "Campo neutro" };

export function lerCategoria() {
  try {
    return localStorage.getItem("timao-categoria") === "feminino" ? "feminino" : "masculino";
  } catch {
    return "masculino";
  }
}

export function mostrarCategoria(categoria) {
  try {
    localStorage.setItem("timao-categoria", categoria);
  } catch {
    // A troca continua funcionando quando o navegador bloqueia o armazenamento.
  }

  for (const botao of botoesCategoria) {
    botao.setAttribute("aria-pressed", botao.dataset.categoria === categoria);
  }
}

export function observarCategoria(trocar) {
  for (const botao of botoesCategoria) {
    botao.addEventListener("click", () => {
      if (botao.getAttribute("aria-pressed") !== "true") trocar(botao.dataset.categoria);
    });
  }
}

export function elemento(tag, classe, texto) {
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

export async function consultar(caminho, signal) {
  const resposta = await fetch(caminho, { signal, cache: "no-store" });
  if (!resposta.ok) throw new ErroAPI(resposta.status);
  return resposta.json();
}

export function mostrarErro(bloco, titulo, erro, tentar) {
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

export function partesData(data) {
  const [ano, mes, dia] = data.split("-");
  return { ano, dia, mes: meses[Number(mes) - 1] };
}

export function confronto(jogo) {
  return jogo.mando === "fora"
    ? `${jogo.adversario} × Corinthians`
    : `Corinthians × ${jogo.adversario}`;
}

export function criarCartaz(jogo, detalhe, competicao, local, placar = "") {
  const { dia, mes } = partesData(jogo.data);
  const bloco = elemento("div", "cartaz");
  const quando = elemento("div", "quando");
  const data = elemento("time", "", `${dia} ${mes}`);
  data.dateTime = jogo.data;
  quando.append(data, elemento("p", "", detalhe));
  if (placar) {
    quando.classList.add("quando-com-placar");
    quando.append(elemento("span", "placar-cartaz", placar));
  }

  const meta = elemento("div", "meta");
  const mando = mandos[jogo.mando];
  if (competicao) meta.append(elemento("span", "", competicao));
  meta.append(elemento("span", "", [mando, local].filter(Boolean).join(" · ")));
  bloco.append(quando, elemento("p", "confronto", confronto(jogo)), meta);
  return bloco;
}
