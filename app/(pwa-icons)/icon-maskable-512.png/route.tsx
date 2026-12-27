import { ImageResponse } from "next/og";

export const runtime = "edge";

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 512,
          height: 512,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #6366f1, #38bdf8)",
        }}
      >
        <span style={{ fontSize: "280px", fontWeight: 900, color: "white", fontFamily: "system-ui" }}>
          O
        </span>
      </div>
    ),
    { width: 512, height: 512 },
  );
}
