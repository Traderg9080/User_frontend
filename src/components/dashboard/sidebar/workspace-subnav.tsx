"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, LockKeyhole } from "lucide-react";
import { sidebarCategories, workspaceNav, type SidebarCategory } from "./workspace-sidebar";
import "./workspace-subnav.css";

type Props = {
  category: SidebarCategory;
  activeTab: string;
  onSelect: (label: string) => void;
  onCategoryChange: (category: SidebarCategory) => void;
  isLocked?: (label: string) => boolean;
  onLockedSelect?: (label: string) => void;
};

/**
 * Page links for the selected sidebar category, shown in a rounded bar directly under the top navigation.
 * Markets has two collapsed groups (Discovery and Intelligence) to keep the navigation compact.
 */
export function WorkspaceSubnav({ category, activeTab, onSelect, onCategoryChange, isLocked, onLockedSelect }: Props) {
  const current = sidebarCategories.find((c) => c.id === category) ?? sidebarCategories[0];
  const CategoryIcon = current.icon;
  const scroller = useRef<HTMLDivElement | null>(null);
  const dropdownRoot = useRef<HTMLDivElement | null>(null);
  const activeLabel = activeTab === "Help" ? "Help & resources" : activeTab;
  const [edge, setEdge] = useState({ left: false, right: false });
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const hasGroupDropdowns = current.id === "markets" && current.groups.length > 1;

  const measure = () => {
    const el = scroller.current;
    if (!el) {
      setEdge({ left: false, right: false });
      return;
    }
    setEdge({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  };
  const nudge = (dir: 1 | -1) => scroller.current?.scrollBy({ left: dir * 260, behavior: "smooth" });

  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [category]);

  // Close the menu on an outside click or Escape. The menu remains collapsed by default.
  useEffect(() => {
    if (!openGroup) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!dropdownRoot.current?.contains(event.target as Node)) setOpenGroup(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenGroup(null);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openGroup]);

  useEffect(() => {
    setOpenGroup(null);
  }, [activeLabel, category]);

  // Keep the active page visible in the horizontally scrolling non-Markets categories.
  useEffect(() => {
    const node = scroller.current?.querySelector<HTMLElement>("button.is-active");
    node?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [activeLabel, category]);

  const getGroupLabel = (group: string) => {
    if (group === "DISCOVERY") return "Discovery";
    if (group === "MARKET INTELLIGENCE") return "Intelligence";
    return group.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  };
  const getGroupMenuId = (group: string) => `subnav-menu-${group.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  return (
    <nav className="workspace-subnav" aria-label={`${current.label} pages`}>
      <div className="workspace-subnav-capsule">
        <span className="subnav-category" title={current.description}>
          <CategoryIcon size={15} aria-hidden="true" />
          <span>{current.label}</span>
          <b>{workspaceNav.filter((i) => current.groups.includes(i.group)).length}</b>
        </span>
        <label className="subnav-category-select">
          <span className="sr-only">Menu category</span>
          <select
            value={category}
            onChange={(e) => {
              setOpenGroup(null);
              onCategoryChange(e.target.value as SidebarCategory);
            }}
          >
            {sidebarCategories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <span className="subnav-divider" aria-hidden="true" />

        {hasGroupDropdowns ? (
          <div className="subnav-group-switchers" ref={dropdownRoot}>
            {[...current.groups].reverse().map((group) => {
              const items = workspaceNav.filter((item) => item.group === group);
              const label = getGroupLabel(group);
              const isOpen = openGroup === group;
              const groupHasActivePage = items.some((item) => item.label === activeLabel);
              const menuId = getGroupMenuId(group);
              return (
                <div className="subnav-group-dropdown" key={group}>
                  <button
                    type="button"
                    className={`subnav-group-trigger${groupHasActivePage ? " has-active-page" : ""}${isOpen ? " is-open" : ""}`}
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    aria-controls={menuId}
                    onClick={() => setOpenGroup((previous) => previous === group ? null : group)}
                  >
                    <span>{label}</span>
                    <span className="subnav-group-count">{items.length}</span>
                    <ChevronDown size={14} aria-hidden="true" className={isOpen ? "is-rotated" : ""} />
                  </button>
                  {isOpen && (
                    <div className="subnav-group-menu" id={menuId} role="menu" aria-label={`${label} pages`}>
                      <div className="subnav-group-menu-heading">{label}</div>
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = activeLabel === item.label;
                        const locked = isLocked?.(item.label) ?? false;
                        return (
                          <button
                            key={item.label}
                            type="button"
                            role="menuitem"
                            className={`${active ? "is-active" : ""}${locked ? " is-locked" : ""}`}
                            aria-current={active ? "page" : undefined}
                            aria-disabled={locked || undefined}
                            title={locked ? `${item.label} is not included in your current package` : item.label}
                            onClick={() => {
                              setOpenGroup(null);
                              if (locked) onLockedSelect?.(item.label);
                              else onSelect(item.label);
                            }}
                          >
                            <Icon size={15} aria-hidden="true" />
                            <span>{item.label}</span>
                            {locked && <LockKeyhole size={12} aria-label="Locked" />}
                            {active && <span className="subnav-menu-current" aria-label="Current page" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {edge.left && <button type="button" className="subnav-arrow" aria-label="Scroll pages left" onClick={() => nudge(-1)}><ChevronLeft size={15} /></button>}
            <div
              className={`subnav-scroll ${edge.right ? "has-more-right" : ""} ${edge.left ? "has-more-left" : ""}`}
              ref={scroller}
              role="list"
              onScroll={measure}
              onWheel={(e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && scroller.current) {
                  scroller.current.scrollLeft += e.deltaY;
                }
              }}
            >
              {current.groups.map((group) => (
                <div className="subnav-group" role="presentation" key={group}>
                  {workspaceNav.filter((item) => item.group === group).map((item) => {
                    const Icon = item.icon;
                    const active = activeLabel === item.label;
                    const locked = isLocked?.(item.label) ?? false;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        role="listitem"
                        className={`${active ? "is-active" : ""}${locked ? " is-locked" : ""}`}
                        aria-current={active ? "page" : undefined}
                        aria-disabled={locked || undefined}
                        title={locked ? `${item.label} is not included in your current package` : item.label}
                        onClick={() => locked ? onLockedSelect?.(item.label) : onSelect(item.label)}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{item.label}</span>
                        {locked && <LockKeyhole size={12} aria-label="Locked" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            {edge.right && <button type="button" className="subnav-arrow" aria-label="Scroll pages right" onClick={() => nudge(1)}><ChevronRight size={15} /></button>}
          </>
        )}
      </div>
    </nav>
  );
}
