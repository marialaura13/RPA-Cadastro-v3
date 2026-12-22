import nodemailer from "nodemailer";

export function validarConfiguracao() {
  for (const chave of [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USUARIO",
    "SMTP_SENHA",
    "EMAIL_DESTINO",
  ])
    if (!process.env[chave]?.trim())
      throw new Error("Preencha " + chave + " no .env.");
  const porta = Number(process.env.SMTP_PORT);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535)
    throw new Error("SMTP_PORT deve ser uma porta válida.");
}

export async function enviarEmail(status: string, resumo: string) {
  validarConfiguracao();
  const porta = Number(process.env.SMTP_PORT);
  const transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: porta,
    secure: porta === 465,
    requireTLS: true,
    auth: { user: process.env.SMTP_USUARIO, pass: process.env.SMTP_SENHA },
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 30000,
  });
  try {
    const resultado = await transporte.sendMail({
      from: process.env.SMTP_USUARIO,
      to: process.env.EMAIL_DESTINO,
      subject: "RPA Cadastro - " + status,
      text: resumo,
    });
    if (resultado.rejected.length || !resultado.accepted.length)
      throw new Error("Destinatário não aceito pelo SMTP.");
  } finally {
    transporte.close();
  }
}
