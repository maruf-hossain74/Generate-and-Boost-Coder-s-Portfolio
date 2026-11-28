import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import Logo from "@/components/ui/Logo";

interface Plan {
  name: string;
  price: string;
  period: string;
  features: string[];
  cta: string;
  to: string;
  highlighted: boolean;
}

const plans: Plan[] = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    features: [
      "Connect up to 3 platforms",
      "Basic portfolio page",
      "Activity heatmap",
      "Community leaderboard",
    ],
    cta: "Get Started",
    to: "/signup",
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$9",
    period: "per month",
    features: [
      "Unlimited platform connections",
      "Custom portfolio theme",
      "PDF export",
      "Contest reminders via email",
      "Priority support",
    ],
    cta: "Coming Soon",
    to: "#",
    highlighted: true,
  },
  {
    name: "Enterprise",
    price: "$29",
    period: "per month",
    features: [
      "Everything in Pro",
      "Team leaderboards",
      "API access",
      "Custom domain",
      "Recruiter dashboard",
    ],
    cta: "Contact Us",
    to: "#",
    highlighted: false,
  },
];

export default function Pricing() {
  return (
    <div className="min-h-screen bg-app-bg">
      <nav className="border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <Logo className="h-10 w-auto max-w-full" />
          <Link to="/" className="text-text-muted hover:text-body-text text-sm">Back to Home</Link>
        </div>
      </nav>
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <h1 className="text-4xl font-bold mb-4">Simple, Transparent Pricing</h1>
        <p className="text-text-muted max-w-xl mx-auto mb-16">Start free, upgrade as you grow.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl p-8 border text-left ${
                plan.highlighted
                  ? "bg-sidebar-bg border-accent-cyan/30 shadow-lg shadow-accent-cyan/5"
                  : "bg-panel-bg border-gray-800"
              }`}
            >
              <h3 className="text-xl font-bold mb-2">{plan.name}</h3>
              <div className="mb-6">
                <span className="text-4xl font-bold">{plan.price}</span>
                <span className="text-text-muted text-sm"> / {plan.period}</span>
              </div>
              <ul className="space-y-3 mb-8">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-text-muted">
                    <Check className="w-4 h-4 text-accent-green mt-0.5 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                to={plan.to}
                className={`block text-center py-3 rounded-lg font-bold text-sm transition ${
                  plan.highlighted
                    ? "bg-accent-cyan text-body-text hover:bg-cyan-400"
                    : "bg-gray-800 text-text-muted hover:text-body-text"
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
