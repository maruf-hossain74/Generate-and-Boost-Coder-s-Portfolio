import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";

export default function ProtectedLayout() {
  return (
    <div className="h-dvh bg-app-bg flex overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <Navbar />
        <main className="flex-1 p-6 lg:p-10 overflow-y-auto min-h-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
