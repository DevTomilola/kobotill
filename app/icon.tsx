import { ImageResponse } from "next/og";

export const size = { width: 128, height: 128 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 128,
          height: 128,
          borderRadius: 64,
          background: "#9d3414",
          color: "#fffaf3",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 72,
          fontFamily: "Georgia, serif",
        }}
      >
        K
      </div>
    ),
    { ...size },
  );
}
