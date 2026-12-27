import { ImageResponse } from "next/og";

export const runtime = "edge";

function IconSvg({ size, maskable = false }: { size: number; maskable?: boolean }) {
  const padding = maskable ? Math.round(size * 0.1) : 0;
  const innerSize = size - padding * 2;
  const radius = maskable ? 0 : Math.round(size * 0.19);
  const fontSize = Math.round(innerSize * 0.55);

  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: maskable ? "#6366f1" : "transparent",
      }}
    >
      <div
        style={{
          width: innerSize,
          height: innerSize,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #6366f1, #38bdf8)",
          borderRadius: `${radius}px`,
        }}
      >
        <span
          style={{
            fontSize: `${fontSize}px`,
            fontWeight: 900,
            color: "white",
            fontFamily: "system-ui, -apple-system, sans-serif",
          }}
        >
          O
        </span>
      </div>
    </div>
  );
}

export async function GET() {
  return new ImageResponse(<IconSvg size={192} />, { width: 192, height: 192 });
}
