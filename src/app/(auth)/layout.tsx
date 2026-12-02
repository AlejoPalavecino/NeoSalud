import { BrandMark } from "@/components/ui/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-start justify-center px-4 py-12 sm:items-center">
      <div className="w-full max-w-md">
        <header className="mb-6 flex items-center gap-3">
          <BrandMark size={40} />
          <div>
            <p className="font-display text-xl font-semibold text-navy">NeoSalud · Neonatología</p>
            <p className="text-sm text-muted">Acceso para el equipo del servicio</p>
          </div>
        </header>
        <section className="panel p-6 sm:p-8">{children}</section>
      </div>
    </main>
  );
}
