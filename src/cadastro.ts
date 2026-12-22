import { type Page } from "playwright";
import { campos, type Campo } from "./planilha.js";
import { log } from "./log.js";

export function controle(pagina: Page, nome: RegExp) {
  return pagina
    .getByRole("button", { name: nome })
    .or(pagina.getByRole("link", { name: nome }))
    .first();
}

export async function consultarCadastrados(pagina: Page) {
  const consulta = await pagina.context().newPage();
  try {
    await consulta.goto(
      "https://desafio-rpa-946177071851.us-central1.run.app/challenger/view-data",
    );
    if (!(await consulta.locator("#employeesTable").count())) {
      const texto = await consulta.locator("body").innerText();
      if (/Nenhum funcionário cadastrado/i.test(texto))
        return new Set<string>();
      throw new Error(
        "Não foi possível consultar os funcionários cadastrados.",
      );
    }
    const emails = new Set<string>();
    while (true) {
      const celulas = await consulta
        .locator("#employeesTable tbody td:nth-child(2)")
        .allTextContents();
      for (const texto of celulas) {
        const email = texto.match(
          /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
        )?.[0];
        if (email) emails.add(email.toLowerCase());
      }
      const proximo = consulta.locator("#employeesTable_next");
      if (
        !(await proximo.count()) ||
        /disabled/.test((await proximo.getAttribute("class")) ?? "")
      )
        break;
      const primeiraLinha = await consulta
        .locator("#employeesTable tbody tr")
        .first()
        .innerText();
      await proximo.getByRole("link").click();
      await consulta.waitForFunction(
        (anterior) =>
          (
            document.querySelector("#employeesTable tbody tr") as HTMLElement
          )?.innerText?.trim() !== anterior,
        primeiraLinha.trim(),
      );
    }
    return emails;
  } finally {
    await consulta.close();
  }
}

function formulario(pagina: Page) {
  return pagina.frameLocator("iframe#registerIframe");
}

function campo(pagina: Page, nome: Campo) {
  const texto =
    nome === "Email" ? "e-?mail" : nome === "Endereço" ? "endere[cç]o" : nome;
  return formulario(pagina).getByRole("textbox", {
    name: new RegExp("^\\W*" + texto + "[ *:]*$", "i"),
  });
}

async function preencher(pagina: Page, dados: Record<Campo, string>) {
  // A posição e os identificadores mudam; os rótulos identificam os campos.
  for (const nome of campos) await campo(pagina, nome).fill(dados[nome]);
  for (const nome of campos)
    if ((await campo(pagina, nome).inputValue()) !== dados[nome])
      throw new Error("Valor alterado no campo " + nome);
}

async function recarregar(pagina: Page, numero: number) {
  try {
    await pagina.reload();
    await campo(pagina, "Nome").waitFor();
    log("Linha " + numero + ": página recarregada na mesma sessão.");
    return true;
  } catch {
    log("Linha " + numero + ": falha ao recarregar a página.");
    return false;
  }
}

export async function cadastrarFuncionario(
  pagina: Page,
  funcionario: { numero: number; dados: Record<Campo, string> },
) {
  const { numero, dados } = funcionario;
  if (campos.some((nome) => !dados[nome].trim())) {
    log("Linha " + numero + ": erro, registro com campo obrigatório vazio.");
    return false;
  }
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    let enviado = false;
    let resposta = "";
    try {
      // Limpa mensagens anteriores e permite que o formulário altere sua ordem.
      if (!(await recarregar(pagina, numero))) continue;
      await preencher(pagina, dados);
      const botao = formulario(pagina).getByRole("button", {
        name: /^\W*cadastrar funcion[aá]rio$/i,
      });
      enviado = true;
      await botao.click();
      const aviso = formulario(pagina)
        .locator(
          '.alert, [role="alert"], .toast, .text-danger, .invalid-feedback',
        )
        .filter({ visible: true })
        .filter({
          hasText:
            /cadastrado com sucesso|duplicad|já cadastrad|já existe|erro|falha|inválid|obrigatóri/i,
        })
        .first();
      await aviso.waitFor({ timeout: 15000 });
      resposta = (await aviso.innerText()).trim();
      if (
        /cadastrado com sucesso/i.test(resposta) &&
        !/erro|falha/i.test(resposta)
      ) {
        log(
          "Linha " +
            numero +
            ": cadastro confirmado na tentativa " +
            tentativa +
            ".",
        );
        return true;
      }
      log(
        "Linha " +
          numero +
          ": cadastro recusado na tentativa " +
          tentativa +
          ".",
      );
      if (/duplicad|já cadastrad|já existe/i.test(resposta)) {
        await recarregar(pagina, numero);
        return false;
      }
    } catch {
      log(
        "Linha " +
          numero +
          ": " +
          (enviado
            ? "envio sem confirmação. Confira o cadastro antes de reenviar."
            : "falha no preenchimento, tentativa " + tentativa + "."),
      );
      if (enviado) {
        // Confere a gravação antes de tentar novamente após um erro do site.
        const cadastrados = await consultarCadastrados(pagina);
        if (cadastrados.has(dados.Email.trim().toLowerCase())) {
          log("Linha " + numero + ": cadastro confirmado na lista do site.");
          return true;
        }
        log("Linha " + numero + ": não gravado; nova tentativa permitida.");
      }
    }
  }
  await recarregar(pagina, numero);
  log("Linha " + numero + ": erro após três tentativas.");
  return false;
}
