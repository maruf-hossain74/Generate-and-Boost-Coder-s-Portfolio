import { BadgeCheck, ExternalLink } from "lucide-react";
import type { PlatformCertification } from "@/lib/api/types";

interface CertificationsSectionProps {
  certifications: PlatformCertification[];
}

function tierLabel(tier?: string): string {
  if (!tier) return "";
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

/**
 * Verified platform certificates (currently HackerRank skill certificates).
 * Renders nothing when the user has none, so the portfolio stays unchanged.
 */
export function CertificationsSection({ certifications }: CertificationsSectionProps) {
  if (certifications.length === 0) return null;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-text-primary">
          Certifications
        </h2>
        <p className="text-[13px] text-text-muted">
          verified certificates · {certifications.length}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {certifications.map((cert) => {
          const meta = [cert.issuer || "Certificate", tierLabel(cert.tier)]
            .filter(Boolean)
            .join(" · ");
          return (
            <a
              key={cert.id}
              href={cert.url}
              target="_blank"
              rel="noreferrer noopener"
              className="group overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent-cyan/70"
            >
              <div className="aspect-[1.91/1] bg-white">
                {cert.imageUrl ? (
                  <img
                    src={cert.imageUrl}
                    alt={`${cert.name} certificate`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-card-bg text-text-muted">
                    <BadgeCheck size={28} />
                  </div>
                )}
              </div>
              <div className="flex items-start gap-2 p-3.5">
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-[13.5px] font-semibold text-text-primary"
                    title={cert.name}
                  >
                    {cert.name}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-text-muted">
                    {cert.verified && (
                      <BadgeCheck size={12} className="shrink-0 text-emerald-400" />
                    )}
                    <span className="truncate">
                      {meta}
                      {cert.verified ? " · Verified" : ""}
                    </span>
                  </p>
                </div>
                <ExternalLink
                  size={13}
                  className="mt-0.5 shrink-0 text-text-muted transition-colors group-hover:text-accent-cyan"
                />
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}
