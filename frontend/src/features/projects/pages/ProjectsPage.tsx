/**
 * Projects — GitHub project showcase.
 * Placeholder only; the page will be designed in a later pass.
 */
export default function ProjectsPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-body-text">Projects</h1>
      <p className="mt-1 text-sm text-text-muted">
        GitHub projects will be showcased here.
      </p>

      <div className="mt-8 flex h-64 items-center justify-center rounded-2xl border border-gray-800 bg-panel-bg">
        <p className="text-sm text-text-muted">No projects yet.</p>
      </div>
    </div>
  );
}
