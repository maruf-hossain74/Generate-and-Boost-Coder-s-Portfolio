import { useNavigate } from "react-router-dom";
import { useAuth } from "@/providers/AuthContext";
import { useTheme } from "@/providers/ThemeContext";

interface LogoProps {
  className?: string;
  showTagline?: boolean;
  tone?: "auto" | "light" | "dark";
  variant?: "full" | "mark";
}

export default function Logo({
  className = "h-10 w-auto",
  showTagline = true,
  tone = "auto",
  variant = "full",
}: LogoProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();

  const goHome = () => {
    if (user) {
      navigate("/dashboard");
    } else {
      window.location.href = "/";
    }
  };

  // Collapsed sidebar: hexagon mark only — no wordmark, never expands to text.
  if (variant === "mark") {
    return (
      <button onClick={goHome} className="shrink-0 cursor-pointer" aria-label="CPFolio home">
        <svg
          viewBox="0 0 100 100"
          className={`${className} max-w-full`}
          role="img"
          aria-label="CPFolio logo"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M50 6 L90 27 L90 73 L50 94 L10 73 L10 27 Z"
            stroke="#0284c7"
            strokeWidth="7"
            strokeLinejoin="round"
          />
          <path
            d="M40 38 L28 50 L40 62 M60 38 L72 50 L60 62"
            stroke="#0284c7"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    );
  }

  // Day/night: design shows #0f172a brand text on light; white on dark.
  // "C P " span stays design-blue #0284c7 in both themes (.brand span).
  const darkBg = tone === "dark" || (tone === "auto" && theme !== "light");
  const brandRest = darkBg ? "#ffffff" : "#0f172a";
  const taglineFill = darkBg ? "#94a3b8" : "#475569";

  // Exact ratios from Demo Design/logo.html at mark 64px = 100 units:
  //   gap 1.25rem=31.25 | brand 2.75rem=68.75, ls -0.02em=-1.375, weight 800
  //   tagline 0.78rem=19.5, weight 500, margin-top 0.25rem=6.25
  const brandBaseline = showTagline ? 60.1 : 75;

  return (
    <button
      onClick={() => {
        if (user) {
          navigate("/dashboard");
        } else {
          window.location.href = "/";
        }
      }}
      className="shrink-0 cursor-pointer"
      aria-label="CPFolio home"
    >
      <svg
        viewBox="0 0 530 100"
        className={`${className} max-w-full`}
        role="img"
        aria-label="CPFolio logo"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Hexagon mark (stroke #0284c7, width 7) */}
        <path
          d="M50 6 L90 27 L90 73 L50 94 L10 73 L10 27 Z"
          stroke="#0284c7"
          strokeWidth="7"
          strokeLinejoin="round"
        />
        {/* Code brackets <> (stroke #0284c7, width 7) */}
        <path
          d="M40 38 L28 50 L40 62 M60 38 L72 50 L60 62"
          stroke="#0284c7"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Brand: "C P " blue span + "F O L I O" dark (design .brand / .brand span) */}
        <text
          x="131.25"
          y={brandBaseline}
          fontFamily="Inter, system-ui, sans-serif"
          fontSize="68.75"
          fontWeight="800"
          letterSpacing="-1.375"
          xmlSpace="preserve"
        >
          <tspan fill="#0284c7">C P </tspan>
          <tspan fill={brandRest}>F O L I O</tspan>
        </text>

        {showTagline && (
          <text
            x="131.25"
            y="94.9"
            fill={taglineFill}
            fontFamily="Inter, system-ui, sans-serif"
            fontSize="19.5"
            fontWeight="500"
          >
            Your Competitive Programming Portfolio
          </text>
        )}
      </svg>
    </button>
  );
}
