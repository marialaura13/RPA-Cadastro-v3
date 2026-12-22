import "dotenv/config";
import { readdirSync } from "node:fs";
import { chromium, type Browser, type Page } from "playwright";
import { lerPlanilha } from "./planilha.js";
import {
  controle,
  cadastrarFuncionario,
  consultarCadastrados,
} from "./cadastro.js";
import { log, pastaExecucao } from "./log.js";

async function executar() {
  const inicio = Date.now();
  let navegador: Browser | undefined;
  let pagina: Page | undefined;
  let conectado = false;
  let total = 0;
  let processados = 0;
  let sucessos = 0;
  let existentes = 0;
  let falha = false;

  try {
    if (!process.env.RPA_USUARIO || !process.env.RPA_SENHA)
      throw new Error("Preencha RPA_USUARIO e RPA_SENHA no .env.");

    navegador = await chromium.launch({ headless: false });
    const contexto = await navegador.newContext();
    pagina = await contexto.newPage();
    pagina.setDefaultTimeout(20000);
    log("Iniciando login.");
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      await pagina.goto(
        "https://desafio-rpa-946177071851.us-central1.run.app/auth/login",
      );
      await pagina
        .locator("input[type=text], input:not([type]), input[type=email]")
        .first()
        .fill(process.env.RPA_USUARIO);
      await pagina.locator("input[type=password]").fill(process.env.RPA_SENHA);
      await controle(pagina, /^\W*entrar$/i).click({ noWaitAfter: true });
      const baixar = controle(pagina, /baixar planilha/i);
      try {
        await baixar.waitFor({ timeout: 20000 });
        conectado = true;
        break;
      } catch {
        const texto = await pagina.locator("body").innerText();
        if (/usu[aá]rio ou senha incorretos/i.test(texto))
          throw new Error("Login recusado: usuário ou senha incorretos.");
        log("Login não concluído na tentativa " + tentativa + ".");
      }
    }
    if (!conectado)
      throw new Error(
        "Não foi possível concluir o login após três tentativas.",
      );
    log("Login concluído.");
    let arquivo = readdirSync(".").find((nome) =>
      /^employees.*\.xlsx$/i.test(nome),
    );
    if (arquivo) {
      log("Usando a planilha Employees disponível na pasta do projeto.");
    } else {
      const baixar = controle(pagina, /baixar planilha/i);
      const [download] = await Promise.all([
        pagina.waitForEvent("download", { timeout: 30000 }),
        baixar.click(),
      ]);
      arquivo = pastaExecucao + "/funcionarios.xlsx";
      await download.saveAs(arquivo);
    }
    const funcionarios = await lerPlanilha(arquivo);
    total = funcionarios.length;
    log("Registros encontrados: " + total);
    const cadastrados = await consultarCadastrados(pagina);
    await controle(pagina, /^\W*cadastrar$/i).click();

    for (const funcionario of funcionarios) {
      const email = funcionario.dados.Email.trim().toLowerCase();
      if (cadastrados.has(email)) {
        existentes++;
        log(
          "Linha " +
            funcionario.numero +
            ": já consta na sessão; não reenviado.",
        );
      } else if (await cadastrarFuncionario(pagina, funcionario)) {
        sucessos++;
        cadastrados.add(email);
      }
      processados++;
    }
    const gravados = await consultarCadastrados(pagina);
    if (
      funcionarios.some(
        (f) => !gravados.has(f.dados.Email.trim().toLowerCase()),
      )
    )
      throw new Error(
        "Conferência final: existem funcionários ausentes na lista do site.",
      );
    log(
      "Conferência final: todos os " + total + " funcionários constam no site.",
    );
    await pagina.goto(
      "https://desafio-rpa-946177071851.us-central1.run.app/challenger/view-data",
    );
    await pagina.locator("#employeesTable").waitFor();
    await pagina.screenshot({
      path: pastaExecucao + "/cadastros-confirmados.png",
      fullPage: true,
    });
  } catch (erro) {
    falha = true;
    log(
      "Falha na execução: " +
        (erro instanceof Error
          ? erro.message.split("\n")[0]
          : "erro desconhecido"),
    );
  } finally {
    const duracao = ((Date.now() - inicio) / 1000).toFixed(1);
    const status = falha
      ? "Interrompida"
      : sucessos + existentes === total
        ? "Concluída"
        : "Concluída com erros";
    const resumo = [
      "Status: " + status,
      "Total de registros: " + total,
      "Processados: " + processados,
      "Sucessos: " + sucessos,
      "Já existentes: " + existentes,
      "Erros: " + (processados - sucessos - existentes),
      "Não processados: " + (total - processados),
      "Duração do processamento: " + duracao + " segundos",
    ].join("\n");
    log(resumo);
    try {
      if (conectado && pagina) {
        await controle(pagina, /^\W*sair$/i).click();
        await controle(pagina, /^\W*entrar$/i).waitFor();
        log("Logout concluído.");
      }
    } catch {
      falha = true;
      log("Não foi possível confirmar o logout.");
    } finally {
      if (navegador)
        await navegador.close().catch(() => {
          falha = true;
          log("Falha ao fechar o navegador.");
        });
    }
    log(
      "Execução encerrada. Duração total: " +
        ((Date.now() - inicio) / 1000).toFixed(1) +
        " segundos.",
    );
    if (falha || sucessos + existentes !== total) process.exitCode = 1;
  }
}

await executar();
