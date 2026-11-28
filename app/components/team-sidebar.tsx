"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { hasMenu } from "../lib/access";
import { useSessionUser } from "./session-context";

type SidebarPage = "master" | "all-project";

export default function TeamSidebar({
  section = "cx",
  page = "master",
  open,
  onClose,
}: {
  section?: "cx" | "dev" | "customers" | "settings";
  page?: SidebarPage;
  open: boolean;
  onClose: () => void;
}) {
  // Show only the menus this user may open (proxy.ts enforces it); everything while the user is unknown.
  const user = useSessionUser();
  const can = (menu: Parameters<typeof hasMenu>[1]) => !user || hasMenu(user, menu);
  const showCx = can("cx");
  const showMaster = can("dev-master");
  const showAllProject = can("dev-all-project");
  const showCustomers = can("customer-file");

  return <>
    <aside className={`sidebar team-sidebar ${open ? "mobile-open" : ""}`} aria-label="Баг сонгох">
      <div className="brand"><span className="brand-logo-wrap"><img className="brand-logo" src="/cody-logo.svg" alt="Cody" width="151" height="59" /></span><button className="team-menu-close" aria-label="Цэс хаах" onClick={onClose}><X size={20} /></button></div>
      <nav className="nav-list" aria-label="Багууд">
        {(showCx || showMaster || showAllProject) && <span className="team-nav-label">БАГУУД</span>}
        {showCx && <section className={`sidebar-section ${section === "cx" ? "active" : ""}`} aria-label="CX хэлтэс">
          <Link href="/" className="sidebar-section-title sidebar-section-link" aria-current={section === "cx" ? "page" : undefined} onClick={onClose}>CX</Link>
        </section>}
        {(showMaster || showAllProject) && <section className={`sidebar-section ${section === "dev" ? "active" : ""}`} aria-labelledby="dev-section-title">
          <h2 className="sidebar-section-title" id="dev-section-title">Development</h2>
          <div className="sidebar-subnav">
            {showMaster && <Link href="/dev/master" className={`nav-item ${section === "dev" && page === "master" ? "active" : ""}`} aria-current={section === "dev" && page === "master" ? "page" : undefined} onClick={onClose}>Dev.Master</Link>}
            {showAllProject && <Link href="/dev/all-project" className={`nav-item ${section === "dev" && page === "all-project" ? "active" : ""}`} aria-current={section === "dev" && page === "all-project" ? "page" : undefined} onClick={onClose}>Dev.All project</Link>}
          </div>
        </section>}
        {showCustomers && <span className="team-nav-label sidebar-group-label">МЭДЭЭЛЭЛ</span>}
        {showCustomers && <section className={`sidebar-section ${section === "customers" ? "active" : ""}`} aria-label="Customer file">
          <Link href="/customer-file" className="sidebar-section-title sidebar-section-link" aria-current={section === "customers" ? "page" : undefined} onClick={onClose}>Customer file</Link>
        </section>}
        <section className={`sidebar-section sidebar-settings ${section === "settings" ? "active" : ""}`} aria-label="Settings">
          <Link href="/settings" className="sidebar-section-title sidebar-section-link" aria-current={section === "settings" ? "page" : undefined} onClick={onClose}>Settings</Link>
        </section>
      </nav>
      <div className="sidebar-footer">Cody · B2C · Ажлын тайлан</div>
    </aside>
    {open && <button className="menu-backdrop" onClick={onClose} aria-label="Цэс хаах" />}
  </>;
}

export function CxReportNav({ active }: { active: "overview" | "tasks" }) {
  return <nav className="team-report-nav" aria-label="CX team тайлан">
    <Link href="/" className={active === "overview" ? "active" : ""} aria-current={active === "overview" ? "page" : undefined}>Гүйцэтгэлийн тайлан</Link>
    <Link href="/clickup" className={active === "tasks" ? "active" : ""} aria-current={active === "tasks" ? "page" : undefined}>ClickUp таск</Link>
  </nav>;
}
