import { Link } from "react-router-dom";
import { Calendar, ArrowRight } from "lucide-react";
import Logo from "@/components/ui/Logo";

interface BlogPost {
  title: string;
  excerpt: string;
  date: string;
  slug: string;
}

const posts: BlogPost[] = [
  {
    title: "How to Build a Standout Coding Portfolio",
    excerpt: "Learn how CPFolio helps you showcase your competitive programming achievements in a single, recruiter-friendly page.",
    date: "2026-07-15",
    slug: "build-coding-portfolio",
  },
  {
    title: "Top 10 Tips to Improve Your Codeforces Rating",
    excerpt: "Practical strategies that helped our users climb from Pupil to Expert on Codeforces.",
    date: "2026-07-08",
    slug: "improve-codeforces-rating",
  },
  {
    title: "Why Competitive Programming Matters for Your Career",
    excerpt: "How consistent practice on platforms like LeetCode and CodeChef can open doors at top tech companies.",
    date: "2026-06-28",
    slug: "cp-career-benefits",
  },
];

export default function Blog() {
  return (
    <div className="min-h-screen bg-app-bg">
      <nav className="border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <Logo className="h-10 w-auto max-w-full" />
          <Link to="/" className="text-text-muted hover:text-body-text text-sm">Back to Home</Link>
        </div>
      </nav>
      <div className="max-w-4xl mx-auto px-4 py-20">
        <h1 className="text-4xl font-bold mb-4">CPFolio Blog</h1>
        <p className="text-text-muted mb-16 max-w-xl">Tips, guides, and insights for competitive programmers.</p>
        <div className="space-y-8">
          {posts.map((post) => (
            <article key={post.slug} className="bg-panel-bg border border-gray-800 rounded-2xl p-8 hover:border-gray-700 transition">
              <div className="flex items-center gap-2 text-xs text-text-muted mb-3">
                <Calendar className="w-3 h-3" />
                {post.date}
              </div>
              <h2 className="text-xl font-bold mb-2">{post.title}</h2>
              <p className="text-text-muted text-sm mb-4">{post.excerpt}</p>
              <button className="text-accent-cyan text-sm font-semibold flex items-center gap-1 hover:gap-2 transition-all">
                Read More <ArrowRight className="w-3 h-3" />
              </button>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
