import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import logoSrc from "../../resources/logos/CodefolioLogo.png";
import logoSrcLight from "../../resources/logos/logo-day.png";

export default function Logo({ className = "h-10 w-auto" }) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();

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
    >
      <img src={theme === "light" ? logoSrcLight : logoSrc} alt="CodeFolio" className={className} />
    </button>
  );
}
