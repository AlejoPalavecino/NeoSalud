// Usado por Docker y por el monitoreo para saber si la app responde. No expone datos.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" });
}
