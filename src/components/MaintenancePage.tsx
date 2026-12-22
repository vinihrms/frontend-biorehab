import { Server, ShieldCheck, Wrench } from "lucide-react";
import { Brand, UnioesteLogo } from "./ui";

export function MaintenancePage() {
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
        background:
          "radial-gradient(circle at top right, rgba(18, 43, 120, 0.08), transparent 45%), radial-gradient(circle at bottom left, rgba(30, 96, 40, 0.08), transparent 45%), #f4f7fb",
      }}
    >
      <section
        role="status"
        aria-live="polite"
        style={{
          width: "100%",
          maxWidth: "560px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "18px",
          boxShadow: "0 16px 40px rgba(10, 27, 82, 0.08)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "6px",
            background: "linear-gradient(90deg, #122b78 0%, #173fa8 55%, #1e6028 100%)",
          }}
        />

        <div style={{ padding: "36px 32px 28px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "28px",
            }}
          >
            <Brand showSubtitle />
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 12px",
              borderRadius: "999px",
              background: "#ecf1fb",
              color: "#122b78",
              fontSize: "0.8125rem",
              fontWeight: 600,
              marginBottom: "16px",
            }}
          >
            <Wrench size={15} aria-hidden="true" />
            <span>Manutenção programada</span>
          </div>

          <h1
            style={{
              margin: "0 0 12px",
              fontSize: "1.75rem",
              lineHeight: 1.2,
              fontWeight: 700,
              color: "#0a1b52",
            }}
          >
            Sistema temporariamente em manutenção
          </h1>

          <p
            style={{
              margin: "0 0 24px",
              fontSize: "0.975rem",
              lineHeight: 1.6,
              color: "#475569",
            }}
          >
            A plataforma <strong>RehabDATA</strong> está passando por uma migração
            de infraestrutura para os servidores institucionais da{" "}
            <strong>Unioeste</strong>. Durante esse período, o acesso ao sistema
            e aos formulários ficará temporariamente indisponível.
          </p>

          <div
            style={{
              display: "grid",
              gap: "12px",
              padding: "16px",
              borderRadius: "12px",
              background: "#f8fafd",
              border: "1px solid #e2e8f0",
              marginBottom: "24px",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
              <ShieldCheck
                size={18}
                aria-hidden="true"
                style={{ color: "#1e6028", flexShrink: 0, marginTop: "2px" }}
              />
              <span style={{ fontSize: "0.875rem", lineHeight: 1.5, color: "#1f2d42" }}>
                <strong>Dados preservados:</strong> todos os estudos, registros e
                coletas estão salvos com segurança e serão restaurados integralmente.
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
              <Server
                size={18}
                aria-hidden="true"
                style={{ color: "#122b78", flexShrink: 0, marginTop: "2px" }}
              />
              <span style={{ fontSize: "0.875rem", lineHeight: 1.5, color: "#1f2d42" }}>
                <strong>Previsão de retorno:</strong> assim que a migração para a
                infraestrutura institucional for concluída, o sistema voltará ao ar
                automaticamente.
              </span>
            </div>
          </div>

          <div
            style={{
              paddingTop: "20px",
              borderTop: "1px solid #e2e8f0",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <UnioesteLogo
              variant="responsive"
              className="auth-unioeste-logo"
            />
            <span style={{ fontSize: "0.8rem", color: "#64748b" }}>
              BioRehab Lab · Unioeste
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
