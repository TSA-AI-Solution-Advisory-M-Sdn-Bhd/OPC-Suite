import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "OPC Suite — AI-Powered ERP & CRM Platform with 28+ Modules";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          background: "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)",
          fontFamily: "system-ui, -apple-system, sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Background decoration */}
        <div
          style={{
            position: "absolute",
            top: "-100px",
            right: "-100px",
            width: "500px",
            height: "500px",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(99,102,241,0.15) 0%, transparent 70%)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-80px",
            left: "-80px",
            width: "400px",
            height: "400px",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(56,189,248,0.1) 0%, transparent 70%)",
            display: "flex",
          }}
        />

        {/* Logo area */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            marginBottom: "24px",
          }}
        >
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              background: "linear-gradient(135deg, #6366f1, #38bdf8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
              color: "white",
              fontWeight: 900,
            }}
          >
            O
          </div>
          <span
            style={{
              fontSize: "32px",
              fontWeight: 800,
              color: "white",
              letterSpacing: "-0.5px",
            }}
          >
            OPC Suite
          </span>
        </div>

        {/* Title */}
        <div
          style={{
            fontSize: "52px",
            fontWeight: 900,
            color: "white",
            textAlign: "center",
            lineHeight: 1.15,
            maxWidth: "900px",
            letterSpacing: "-1px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <span>AI-Powered ERP & CRM</span>
          <span
            style={{
              background: "linear-gradient(90deg, #818cf8, #38bdf8, #34d399)",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            for Global Business
          </span>
        </div>

        {/* Subtitle */}
        <p
          style={{
            fontSize: "20px",
            color: "#94a3b8",
            textAlign: "center",
            maxWidth: "700px",
            marginTop: "20px",
            lineHeight: 1.5,
          }}
        >
          28+ Modules • BYOK AI (13 providers) • MCP Server • OCR
        </p>

        {/* Feature pills */}
        <div
          style={{
            display: "flex",
            gap: "12px",
            marginTop: "28px",
            flexWrap: "wrap",
            justifyContent: "center",
            maxWidth: "800px",
          }}
        >
          {["CRM", "Inventory", "Accounting", "Sales", "HR", "Projects", "AI Assistant", "Tax"].map(
            (label) => (
              <div
                key={label}
                style={{
                  padding: "8px 20px",
                  borderRadius: "100px",
                  border: "1px solid rgba(99,102,241,0.3)",
                  background: "rgba(99,102,241,0.1)",
                  color: "#a5b4fc",
                  fontSize: "15px",
                  fontWeight: 600,
                  display: "flex",
                }}
              >
                {label}
              </div>
            ),
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            position: "absolute",
            bottom: "24px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            color: "#475569",
            fontSize: "14px",
          }}
        >
          <span>Open source</span>
          <span>•</span>
          <span>Self-hosted</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
