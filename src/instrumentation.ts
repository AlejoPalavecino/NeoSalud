// Next lo llama una vez al iniciar el servidor. Con la configuración incompleta o insegura el proceso
// termina, así el despliegue falla y vuelve a la versión anterior en lugar de atender mal.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkEnvOrExit } = await import("@/server/startup");
  checkEnvOrExit();
}
